using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using Microsoft.EntityFrameworkCore;
using NetTopologySuite.Geometries;
using Terrun.Api.Modules.Clubs.Contracts;
using Terrun.Api.Modules.Clubs.Validators;
using Terrun.Api.Modules.Territory.Contracts;
using Terrun.Domain.Clubs;
using Terrun.Domain.Errors;
using Terrun.Domain.Identity;
using Terrun.Domain.Leaderboards;
using Terrun.Engine.Territory;
using Terrun.Infrastructure.Persistence;

namespace Terrun.Api.Modules.Clubs.Services;

// LLD §2.3 & §3.2 (M7, CTZ-69, RF-29): club creation, invite-code join, membership management and active owned zones
public sealed class ClubService(TerrunDbContext db, TimeProvider clock)
{
    private const int _searchLimit = 50;
    private const int _inviteCodeLength = 8;
    private const string _inviteCodeAlphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

    public async Task<IReadOnlyList<ClubSummaryResponse>> SearchAsync(Guid viewerId, ClubSearchQuery query, CancellationToken cancellationToken)
    {
        var clubsQuery = db.Clubs.AsNoTracking();
        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            var term = $"%{EscapeLikePattern(query.Search.Trim())}%";
            clubsQuery = clubsQuery.Where(c => EF.Functions.ILike(c.Name, term, "\\") || EF.Functions.ILike(c.Slug, term, "\\"));
        }

        if (!string.IsNullOrWhiteSpace(query.City))
        {
            var city = $"%{EscapeLikePattern(query.City.Trim())}%";
            clubsQuery = clubsQuery.Where(c => c.City != null && EF.Functions.ILike(c.City, city, "\\"));
        }

        var clubs = await clubsQuery
            .OrderByDescending(c => c.MemberCount)
            .ThenBy(c => c.Name)
            .Take(_searchLimit)
            .ToListAsync(cancellationToken);

        return await ToSummariesAsync(viewerId, clubs, cancellationToken);
    }

    public async Task<IReadOnlyList<ClubSummaryResponse>> MineAsync(Guid userId, CancellationToken cancellationToken)
    {
        var clubs = await (
            from member in db.ClubMembers.AsNoTracking()
            where member.UserId == userId
            join club in db.Clubs.AsNoTracking() on member.ClubId equals club.Id
            orderby member.JoinedAt descending
            select club)
            .ToListAsync(cancellationToken);

        return await ToSummariesAsync(userId, clubs, cancellationToken);
    }

    public async Task<ClubDetailResponse> CreateAsync(Guid creatorId, CreateClubRequest request, CancellationToken cancellationToken)
    {
        var name = request.Name.Trim();
        var club = new Club
        {
            Id = Guid.CreateVersion7(),
            Name = name,
            Slug = await GenerateUniqueSlugAsync(name, cancellationToken),
            InviteCode = await GenerateUniqueInviteCodeAsync(cancellationToken),
            Description = ClubRules.NormalizeOptionalText(request.Description),
            City = ClubRules.NormalizeOptionalText(request.City),
            Privacy = request.Privacy,
            CreatorId = creatorId,
            MemberCount = 1,
        };

        var admin = new ClubMember
        {
            ClubId = club.Id,
            UserId = creatorId,
            Role = ClubRole.Admin,
            Status = ClubMemberStatus.Active,
            JoinedAt = clock.GetUtcNow(),
        };

        db.Clubs.Add(club);
        db.ClubMembers.Add(admin);
        await db.SaveChangesAsync(cancellationToken);

        return await GetDetailAsync(creatorId, club.Id, cancellationToken);
    }

    public async Task<ClubDetailResponse> GetDetailAsync(Guid viewerId, Guid clubId, CancellationToken cancellationToken)
    {
        var club = await db.Clubs.AsNoTracking().SingleOrDefaultAsync(c => c.Id == clubId, cancellationToken)
            ?? throw ClubNotFound();

        var membership = await db.ClubMembers.AsNoTracking()
            .SingleOrDefaultAsync(m => m.ClubId == clubId && m.UserId == viewerId, cancellationToken);
        var ownedZones = await CountOwnedZonesAsync(clubId, cancellationToken);

        // Invite code is exposed only to active members
        var inviteCode = membership?.Status == ClubMemberStatus.Active ? club.InviteCode : null;

        return new ClubDetailResponse(
            club.Id,
            club.Name,
            club.Slug,
            inviteCode,
            club.Description,
            club.City,
            club.Privacy,
            club.MemberCount,
            ownedZones,
            membership?.Role,
            membership?.Status,
            club.CreatedAt);
    }

    public async Task<ClubDetailResponse> UpdateAsync(Guid actorId, Guid clubId, UpdateClubRequest request, CancellationToken cancellationToken)
    {
        await RequireActiveAdminAsync(clubId, actorId, cancellationToken);
        var club = await db.Clubs.SingleOrDefaultAsync(c => c.Id == clubId, cancellationToken)
            ?? throw ClubNotFound();

        if (request.Has(nameof(UpdateClubRequest.Name)))
        {
            club.Name = request.Name!.Trim();
        }

        if (request.Has(nameof(UpdateClubRequest.Description)))
        {
            club.Description = ClubRules.NormalizeOptionalText(request.Description);
        }

        if (request.Has(nameof(UpdateClubRequest.City)))
        {
            club.City = ClubRules.NormalizeOptionalText(request.City);
        }

        if (request.Has(nameof(UpdateClubRequest.Privacy)))
        {
            club.Privacy = request.Privacy!.Value;
        }

        club.UpdatedAt = clock.GetUtcNow();
        await db.SaveChangesAsync(cancellationToken);
        return await GetDetailAsync(actorId, clubId, cancellationToken);
    }

    public async Task DeleteAsync(Guid actorId, Guid clubId, CancellationToken cancellationToken)
    {
        await RequireActiveAdminAsync(clubId, actorId, cancellationToken);
        var club = await db.Clubs.SingleOrDefaultAsync(c => c.Id == clubId, cancellationToken)
            ?? throw ClubNotFound();

        db.Clubs.Remove(club);
        await db.SaveChangesAsync(cancellationToken);

        // Its saved rankings go with it (leaderboard_snapshot.scope_ref has no foreign key)
        await db.LeaderboardSnapshots
            .Where(s => s.Scope == LeaderboardScope.Club && s.ScopeRef == clubId)
            .ExecuteDeleteAsync(cancellationToken);
    }

    // CTZ-69 / CTZ-71: joining with the club's invite code grants direct active membership
    public async Task<ClubDetailResponse> JoinByCodeAsync(Guid userId, string code, CancellationToken cancellationToken)
    {
        var normalized = ClubRules.NormalizeCode(code);
        var clubId = await db.Clubs.AsNoTracking()
            .Where(c => c.InviteCode == normalized)
            .Select(c => (Guid?)c.Id)
            .SingleOrDefaultAsync(cancellationToken)
            ?? throw ClubNotFound();

        await JoinCoreAsync(clubId, userId, bypassApproval: true, cancellationToken);
        return await GetDetailAsync(userId, clubId, cancellationToken);
    }

    public async Task<ClubDetailResponse> JoinAsync(Guid userId, Guid clubId, CancellationToken cancellationToken)
    {
        await JoinCoreAsync(clubId, userId, bypassApproval: false, cancellationToken);
        return await GetDetailAsync(userId, clubId, cancellationToken);
    }

    // LLD §2.3 (CTZ-69): the last active admin cannot leave the club
    public async Task LeaveAsync(Guid userId, Guid clubId, CancellationToken cancellationToken)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        var club = await LockClubAsync(clubId, cancellationToken);
        var membership = await db.ClubMembers.SingleOrDefaultAsync(m => m.ClubId == clubId && m.UserId == userId, cancellationToken)
            ?? throw new NotFoundException("You are not a member of this club.");

        if (membership.Role == ClubRole.Admin && membership.Status == ClubMemberStatus.Active)
        {
            await EnsureAnotherActiveAdminExistsAsync(clubId, userId, cancellationToken);
        }

        db.ClubMembers.Remove(membership);
        if (membership.Status == ClubMemberStatus.Active)
        {
            club.MemberCount = Math.Max(0, club.MemberCount - 1);
        }

        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
    }

    public async Task<IReadOnlyList<ClubMemberResponse>> ListMembersAsync(Guid viewerId, Guid clubId, CancellationToken cancellationToken)
    {
        if (!await db.Clubs.AsNoTracking().AnyAsync(c => c.Id == clubId, cancellationToken))
        {
            throw ClubNotFound();
        }

        var isAdmin = await db.ClubMembers.AsNoTracking().AnyAsync(
            m => m.ClubId == clubId && m.UserId == viewerId && m.Role == ClubRole.Admin && m.Status == ClubMemberStatus.Active,
            cancellationToken);

        var members = await (
            from member in db.ClubMembers.AsNoTracking()
            where member.ClubId == clubId && (isAdmin || member.Status == ClubMemberStatus.Active)
            join profile in db.Profiles.AsNoTracking() on member.UserId equals profile.UserId
            orderby member.Status, member.Role, member.JoinedAt
            select new
            {
                member.UserId,
                profile.Handle,
                profile.DisplayName,
                member.Role,
                member.Status,
                member.JoinedAt,
            })
            .ToListAsync(cancellationToken);

        var userIds = members.Select(m => m.UserId).ToList();
        var ownedByUser = await db.ZoneOwnerships.AsNoTracking()
            .Where(z => z.OwnerId != null && userIds.Contains(z.OwnerId.Value))
            .GroupBy(z => z.OwnerId!.Value)
            .Select(g => new { UserId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.UserId, x => x.Count, cancellationToken);

        return [.. members.Select(m => new ClubMemberResponse(
            m.UserId,
            m.Handle,
            m.DisplayName,
            m.Role,
            m.Status,
            ownedByUser.GetValueOrDefault(m.UserId),
            m.JoinedAt))];
    }

    public async Task<ClubMemberResponse> UpdateMemberAsync(
        Guid actorId,
        Guid clubId,
        Guid targetUserId,
        UpdateClubMemberRequest request,
        CancellationToken cancellationToken)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        var club = await LockClubAsync(clubId, cancellationToken);
        await RequireActiveAdminAsync(clubId, actorId, cancellationToken);

        var member = await db.ClubMembers.SingleOrDefaultAsync(m => m.ClubId == clubId && m.UserId == targetUserId, cancellationToken)
            ?? throw new NotFoundException("The club member does not exist.");

        if (request.Has(nameof(UpdateClubMemberRequest.Status)) && request.Status == ClubMemberStatus.Active && member.Status == ClubMemberStatus.Pending)
        {
            member.Status = ClubMemberStatus.Active;
            club.MemberCount++;
        }

        if (request.Has(nameof(UpdateClubMemberRequest.Role)))
        {
            var nextRole = request.Role!.Value;
            if (nextRole == ClubRole.Admin && member.Status != ClubMemberStatus.Active)
            {
                throw new FieldValidationException("role", "A pending join request cannot be assigned the administrator role.");
            }

            if (member.Role == ClubRole.Admin && member.Status == ClubMemberStatus.Active && nextRole != ClubRole.Admin)
            {
                await EnsureAnotherActiveAdminExistsAsync(clubId, targetUserId, cancellationToken);
            }

            member.Role = nextRole;
        }

        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        var profile = await db.Profiles.AsNoTracking().SingleAsync(p => p.UserId == targetUserId, cancellationToken);
        var ownedZones = await db.ZoneOwnerships.AsNoTracking().CountAsync(z => z.OwnerId == targetUserId, cancellationToken);

        return new ClubMemberResponse(
            member.UserId,
            profile.Handle,
            profile.DisplayName,
            member.Role,
            member.Status,
            ownedZones,
            member.JoinedAt);
    }

    public async Task RemoveMemberAsync(Guid actorId, Guid clubId, Guid targetUserId, CancellationToken cancellationToken)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        var club = await LockClubAsync(clubId, cancellationToken);
        await RequireActiveAdminAsync(clubId, actorId, cancellationToken);

        var member = await db.ClubMembers.SingleOrDefaultAsync(m => m.ClubId == clubId && m.UserId == targetUserId, cancellationToken)
            ?? throw new NotFoundException("The club member does not exist.");

        if (member.Role == ClubRole.Admin && member.Status == ClubMemberStatus.Active)
        {
            await EnsureAnotherActiveAdminExistsAsync(clubId, targetUserId, cancellationToken);
        }

        db.ClubMembers.Remove(member);
        if (member.Status == ClubMemberStatus.Active)
        {
            club.MemberCount = Math.Max(0, club.MemberCount - 1);
        }

        // Rotate the invite code so an expelled runner cannot rejoin immediately with the code they previously saw
        club.InviteCode = await GenerateUniqueInviteCodeAsync(cancellationToken, excludingCode: club.InviteCode);
        club.UpdatedAt = clock.GetUtcNow();

        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
    }

    // LLD §4.5: a deleted account leaves its clubs, inside the transaction of the purge. If it was the only admin, the
    // member who has been there the longest takes over, active accounts before suspended or deleted ones; a club without
    // members goes away
    public async Task RemoveDeletedRunnerAsync(Guid userId, CancellationToken cancellationToken)
    {
        var clubIds = await db.ClubMembers.AsNoTracking().Where(m => m.UserId == userId).Select(m => m.ClubId).Order().ToListAsync(cancellationToken);
        foreach (var clubId in clubIds)
        {
            var club = await LockClubAsync(clubId, cancellationToken);
            await db.ClubMembers.Where(m => m.ClubId == clubId && m.UserId == userId).ExecuteDeleteAsync(cancellationToken);
            var active = await db.ClubMembers
                .Where(m => m.ClubId == clubId && m.Status == ClubMemberStatus.Active)
                .OrderBy(m => m.JoinedAt).ThenBy(m => m.UserId)
                .ToListAsync(cancellationToken);
            if (active.Count == 0)
            {
                db.Clubs.Remove(club);
                await db.LeaderboardSnapshots
                    .Where(s => s.Scope == LeaderboardScope.Club && s.ScopeRef == clubId)
                    .ExecuteDeleteAsync(cancellationToken);
                continue;
            }

            club.MemberCount = active.Count;
            if (active.All(m => m.Role != ClubRole.Admin))
            {
                var memberIds = active.Select(m => m.UserId).ToList();
                var activeAccounts = await db.Users.AsNoTracking()
                    .Where(u => memberIds.Contains(u.Id) && u.Status == UserStatus.Active)
                    .Select(u => u.Id)
                    .ToListAsync(cancellationToken);
                (active.FirstOrDefault(m => activeAccounts.Contains(m.UserId)) ?? active[0]).Role = ClubRole.Admin;
            }
        }

        await db.SaveChangesAsync(cancellationToken);
    }

    // CTZ-69 / CTZ-71 (P-21): distinct zones currently owned by active members of the club
    public async Task<ClubTerritoryResponse> TerritoryAsync(Guid clubId, CancellationToken cancellationToken)
    {
        if (!await db.Clubs.AsNoTracking().AnyAsync(c => c.Id == clubId, cancellationToken))
        {
            throw ClubNotFound();
        }

        var rows = await (
            from member in db.ClubMembers.AsNoTracking()
            where member.ClubId == clubId && member.Status == ClubMemberStatus.Active
            join ownership in db.ZoneOwnerships.AsNoTracking() on member.UserId equals ownership.OwnerId
            join zone in db.Zones.AsNoTracking() on ownership.ZoneH3 equals zone.H3
            join profile in db.Profiles.AsNoTracking() on member.UserId equals profile.UserId
            orderby ownership.OwnerPoints descending, zone.H3
            select new
            {
                zone.H3,
                zone.Polygon,
                OwnerId = member.UserId,
                profile.Handle,
                ownership.OwnerPoints,
            })
            .ToListAsync(cancellationToken);

        var features = rows.Select(r => new ClubZoneFeature(
            ClubZoneFeature.FeatureType,
            ToGeometry(r.Polygon),
            new ClubZoneProperties(H3Grid.ToHex(r.H3), new ZoneRunnerResponse(r.OwnerId, r.Handle, r.OwnerPoints))))
            .ToList();

        return new ClubTerritoryResponse(
            ClubTerritoryResponse.FeatureCollectionType,
            clubId,
            features.Count,
            features);
    }

    private async Task JoinCoreAsync(Guid clubId, Guid userId, bool bypassApproval, CancellationToken cancellationToken)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        var locked = await LockClubAsync(clubId, cancellationToken);
        var existing = await db.ClubMembers.SingleOrDefaultAsync(m => m.ClubId == locked.Id && m.UserId == userId, cancellationToken);
        var targetStatus = bypassApproval || locked.Privacy == ClubPrivacy.Open
            ? ClubMemberStatus.Active
            : ClubMemberStatus.Pending;

        if (existing is null)
        {
            db.ClubMembers.Add(new ClubMember
            {
                ClubId = locked.Id,
                UserId = userId,
                Role = ClubRole.Member,
                Status = targetStatus,
                JoinedAt = clock.GetUtcNow(),
            });

            if (targetStatus == ClubMemberStatus.Active)
            {
                locked.MemberCount++;
            }
        }
        else if (existing.Status == ClubMemberStatus.Pending && targetStatus == ClubMemberStatus.Active)
        {
            existing.Status = ClubMemberStatus.Active;
            locked.MemberCount++;
        }

        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
    }

    private async Task<IReadOnlyList<ClubSummaryResponse>> ToSummariesAsync(
        Guid viewerId,
        IReadOnlyList<Club> clubs,
        CancellationToken cancellationToken)
    {
        if (clubs.Count == 0)
        {
            return [];
        }

        var clubIds = clubs.Select(c => c.Id).ToList();
        var memberships = await db.ClubMembers.AsNoTracking()
            .Where(m => m.UserId == viewerId && clubIds.Contains(m.ClubId))
            .ToDictionaryAsync(m => m.ClubId, cancellationToken);

        var ownedCounts = await (
            from member in db.ClubMembers.AsNoTracking()
            where clubIds.Contains(member.ClubId) && member.Status == ClubMemberStatus.Active
            join ownership in db.ZoneOwnerships.AsNoTracking() on member.UserId equals ownership.OwnerId
            group ownership.ZoneH3 by member.ClubId into clubZones
            select new { ClubId = clubZones.Key, Count = clubZones.Count() })
            .ToDictionaryAsync(x => x.ClubId, x => x.Count, cancellationToken);

        return [.. clubs.Select(c =>
        {
            memberships.TryGetValue(c.Id, out var mine);
            return new ClubSummaryResponse(
                c.Id,
                c.Name,
                c.Slug,
                c.Description,
                c.City,
                c.Privacy,
                c.MemberCount,
                ownedCounts.GetValueOrDefault(c.Id),
                mine?.Role,
                mine?.Status);
        })];
    }

    private Task<int> CountOwnedZonesAsync(Guid clubId, CancellationToken cancellationToken) => (
        from member in db.ClubMembers.AsNoTracking()
        where member.ClubId == clubId && member.Status == ClubMemberStatus.Active
        join ownership in db.ZoneOwnerships.AsNoTracking() on member.UserId equals ownership.OwnerId
        select ownership.ZoneH3)
        .CountAsync(cancellationToken);

    private async Task<Club> LockClubAsync(Guid clubId, CancellationToken cancellationToken) =>
        await db.Clubs.FromSqlInterpolated($"SELECT * FROM club WHERE id = {clubId} FOR UPDATE").SingleOrDefaultAsync(cancellationToken)
            ?? throw ClubNotFound();

    private async Task RequireActiveAdminAsync(Guid clubId, Guid userId, CancellationToken cancellationToken)
    {
        if (!await db.Clubs.AsNoTracking().AnyAsync(c => c.Id == clubId, cancellationToken))
        {
            throw ClubNotFound();
        }

        var isAdmin = await db.ClubMembers.AsNoTracking().AnyAsync(
            m => m.ClubId == clubId && m.UserId == userId && m.Role == ClubRole.Admin && m.Status == ClubMemberStatus.Active,
            cancellationToken);
        if (!isAdmin)
        {
            throw new ForbiddenException(ErrorCodes.Forbidden, "Only an active club administrator can perform this action.");
        }
    }

    private async Task EnsureAnotherActiveAdminExistsAsync(Guid clubId, Guid excludingUserId, CancellationToken cancellationToken)
    {
        var hasAnotherAdmin = await db.ClubMembers.AnyAsync(
            m => m.ClubId == clubId
                && m.UserId != excludingUserId
                && m.Role == ClubRole.Admin
                && m.Status == ClubMemberStatus.Active,
            cancellationToken);
        if (!hasAnotherAdmin)
        {
            throw new BusinessRuleException(
                ErrorCodes.BusinessRuleViolation,
                "A club must always keep at least one active administrator.");
        }
    }

    private async Task<string> GenerateUniqueSlugAsync(string name, CancellationToken cancellationToken)
    {
        var baseSlug = Slugify(name);
        if (!await db.Clubs.AsNoTracking().AnyAsync(c => c.Slug == baseSlug, cancellationToken))
        {
            return baseSlug;
        }

        for (var attempt = 0; attempt < 10; attempt++)
        {
            var suffix = RandomNumberGenerator.GetHexString(6, lowercase: true);
            var candidate = $"{baseSlug}-{suffix}";
            if (!await db.Clubs.AsNoTracking().AnyAsync(c => c.Slug == candidate, cancellationToken))
            {
                return candidate;
            }
        }

        return $"{baseSlug}-{Guid.CreateVersion7():N}"[..Math.Min(80, baseSlug.Length + 33)];
    }

    private async Task<string> GenerateUniqueInviteCodeAsync(CancellationToken cancellationToken, string? excludingCode = null)
    {
        for (var attempt = 0; attempt < 10; attempt++)
        {
            var candidate = RandomNumberGenerator.GetString(_inviteCodeAlphabet, _inviteCodeLength);
            if (excludingCode is not null && string.Equals(candidate, excludingCode, StringComparison.OrdinalIgnoreCase))
            {
                continue;
            }

            if (!await db.Clubs.AsNoTracking().AnyAsync(c => c.InviteCode == candidate, cancellationToken))
            {
                return candidate;
            }
        }

        throw new InvalidOperationException("Could not generate a unique club invite code.");
    }

    private static string EscapeLikePattern(string value) =>
        value.Replace("\\", "\\\\", StringComparison.Ordinal)
            .Replace("%", "\\%", StringComparison.Ordinal)
            .Replace("_", "\\_", StringComparison.Ordinal);

    private static string Slugify(string value)
    {
        var normalized = value.Normalize(NormalizationForm.FormD);
        var sb = new StringBuilder(value.Length);
        var previousDash = false;

        foreach (var ch in normalized)
        {
            if (CharUnicodeInfo.GetUnicodeCategory(ch) == UnicodeCategory.NonSpacingMark)
            {
                continue;
            }

            if (char.IsAsciiLetterOrDigit(ch))
            {
                sb.Append(char.ToLowerInvariant(ch));
                previousDash = false;
            }
            else if (!previousDash && sb.Length > 0)
            {
                sb.Append('-');
                previousDash = true;
            }
        }

        var slug = sb.ToString().Trim('-');
        if (slug.Length == 0)
        {
            return $"club-{RandomNumberGenerator.GetHexString(6, lowercase: true)}";
        }

        return slug.Length > 60 ? slug[..60].TrimEnd('-') : slug;
    }

    private static ZoneGeometry ToGeometry(Polygon polygon) =>
        new(ZoneGeometry.PolygonType, [[.. polygon.ExteriorRing.Coordinates.Select(c => new[] { c.X, c.Y })]]);

    private static NotFoundException ClubNotFound() => new("The club does not exist.");
}
