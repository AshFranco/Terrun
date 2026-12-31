using System.Net;
using System.Security.Cryptography;
using System.Text;
using Microsoft.EntityFrameworkCore;
using Terrun.Api.Modules.Clubs.Services;
using Terrun.Api.Modules.Identity.Contracts;
using Terrun.Api.Modules.Identity.Validators;
using Terrun.Api.Modules.Profiles.Photos;
using Terrun.Api.Modules.Territory.Services;
using Terrun.Domain.Errors;
using Terrun.Domain.Identity;
using Terrun.Infrastructure.Persistence;
using Terrun.Infrastructure.Security;

namespace Terrun.Api.Modules.Identity.Services;

// LLD §4.5 (#219, D-73): deleting an account takes two steps. The request blocks it at once (status deleted, sessions and
// devices revoked, older access tokens rejected); AccountDeletionJob then purges its data within the hour, recalculates
// the territory it held and anonymizes the app_user row. What stays: the consents (date, version and IP of the legal
// acceptance) and the audit log, as the Privacy Policy v1.0 §6.3 says
public sealed partial class AccountDeletionService(
    TerrunDbContext db,
    TerritoryLedger territory,
    ClubService clubs,
    IPasswordHasher passwordHasher,
    IPhotoStorage photos,
    TimeProvider clock,
    ILogger<AccountDeletionService> logger)
{
    // An anonymized account keeps its row (the audit log points to it) under an address that can never receive mail
    public const string AnonymousEmailDomain = "@deleted.invalid";

    public async Task<AccountDeletionResponse> RequestAsync(Guid requestedBy, string email, IPAddress? ip, CancellationToken cancellationToken)
    {
        var normalized = email.Trim();
        var user = await db.Users.SingleOrDefaultAsync(u => u.Email == normalized, cancellationToken)
            ?? throw new NotFoundException("No account uses that email.");
        await RequestAsync(user, requestedBy, ip, cancellationToken);
        return new AccountDeletionResponse(user.Id, user.DeletedAt!.Value);
    }

    // DELETE /me (CTZ-76): the same steps, asked by the runner, who types their handle and their password if they have one
    public async Task<AccountDeletionResponse> RequestOwnAsync(Guid userId, DeleteMyAccountRequest request, IPAddress? ip, CancellationToken cancellationToken)
    {
        var user = await db.Users.SingleAsync(u => u.Id == userId, cancellationToken);
        var handle = await db.Profiles.AsNoTracking().Where(p => p.UserId == userId).Select(p => p.Handle).SingleAsync(cancellationToken);
        if (AuthRules.NormalizeHandle(request.Handle) != handle)
        {
            throw new FieldValidationException("handle", "The handle is not the one of this account.");
        }

        if (user.PasswordHash is { } hash && (string.IsNullOrEmpty(request.Password) || !passwordHasher.Verify(hash, request.Password)))
        {
            throw new FieldValidationException("password", "The password is wrong.");
        }

        await RequestAsync(user, userId, ip, cancellationToken);
        return new AccountDeletionResponse(user.Id, user.DeletedAt!.Value);
    }

    // Asking twice changes nothing
    private async Task RequestAsync(AppUser user, Guid requestedBy, IPAddress? ip, CancellationToken cancellationToken)
    {
        if (user.Status == UserStatus.Deleted)
        {
            return;
        }

        // Stored as PostgreSQL keeps it (microseconds), so asking again answers the same requestedAt (updated_at is set
        // by TimestampsInterceptor)
        user.Status = UserStatus.Deleted;
        var now = clock.GetUtcNow();
        user.DeletedAt = now.AddTicks(-(now.Ticks % TimeSpan.TicksPerMicrosecond));
        user.SecurityVersion += 1;

        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        await db.RefreshTokens.Where(t => t.UserId == user.Id).ExecuteDeleteAsync(cancellationToken);
        await db.PushDevices.Where(d => d.UserId == user.Id).ExecuteDeleteAsync(cancellationToken);
        db.RecordAccountDeletion(AuditTrail.AccountDeletionRequested, user.Id, requestedBy, ip);
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
    }

    // The accounts deleted and not purged yet, oldest first
    public Task<List<Guid>> PendingAsync(CancellationToken cancellationToken) =>
        db.Users.AsNoTracking()
            .Where(u => u.Status == UserStatus.Deleted && !u.Email.EndsWith(AnonymousEmailDomain))
            .OrderBy(u => u.DeletedAt)
            .Select(u => u.Id)
            .ToListAsync(cancellationToken);

    // Safe to repeat: a purge that fails half way rolls back and runs again in the next hour
    public async Task PurgeAsync(Guid userId, CancellationToken cancellationToken)
    {
        db.ChangeTracker.Clear();
        var user = await db.Users.SingleAsync(u => u.Id == userId, cancellationToken);
        if (user.Status != UserStatus.Deleted || user.Email.EndsWith(AnonymousEmailDomain, StringComparison.Ordinal))
        {
            return;
        }

        // The file goes first: if the bucket fails, nothing is purged and the job tries again with the key still known
        var photoKey = await db.Profiles.AsNoTracking().Where(p => p.UserId == userId).Select(p => p.PhotoUrl).SingleOrDefaultAsync(cancellationToken);
        if (photoKey is not null)
        {
            await photos.DeleteAsync(photoKey, cancellationToken);
        }

        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);

        // Territory first (it locks the runner and the zones in the same order as the processor), then the rest
        await territory.RemoveRunnerAsync(userId, cancellationToken);
        await db.ZoneEvents.Where(e => e.UserId == userId).ExecuteDeleteAsync(cancellationToken);
        await db.ZoneEvents.Where(e => e.PreviousOwnerId == userId)
            .ExecuteUpdateAsync(set => set.SetProperty(e => e.PreviousOwnerId, (Guid?)null), cancellationToken);

        await clubs.RemoveDeletedRunnerAsync(userId, cancellationToken);

        // Its points, splits, reviews and visits go with each activity (cascade)
        await db.Activities.Where(a => a.UserId == userId).ExecuteDeleteAsync(cancellationToken);
        await db.PersonalRecords.Where(r => r.UserId == userId).ExecuteDeleteAsync(cancellationToken);
        await db.Shoes.Where(s => s.UserId == userId).ExecuteDeleteAsync(cancellationToken);
        await db.PrivacyZones.Where(z => z.UserId == userId).ExecuteDeleteAsync(cancellationToken);
        await db.Follows.Where(f => f.FollowerId == userId || f.FolloweeId == userId).ExecuteDeleteAsync(cancellationToken);
        await db.UserBlocks.Where(b => b.BlockerId == userId || b.BlockedId == userId).ExecuteDeleteAsync(cancellationToken);
        await db.Kudos.Where(k => k.UserId == userId).ExecuteDeleteAsync(cancellationToken);
        await db.Reports.Where(r => r.ReporterId == userId).ExecuteDeleteAsync(cancellationToken);
        await db.Comments.Where(c => c.UserId == userId).ExecuteDeleteAsync(cancellationToken);
        await db.XpTransactions.Where(x => x.UserId == userId).ExecuteDeleteAsync(cancellationToken);
        await db.LeaderboardSnapshots.Where(l => l.UserId == userId).ExecuteDeleteAsync(cancellationToken);
        await db.UserAchievements.Where(a => a.UserId == userId).ExecuteDeleteAsync(cancellationToken);
        await db.ChallengeParticipants.Where(p => p.UserId == userId).ExecuteDeleteAsync(cancellationToken);
        await db.Notifications.Where(n => n.UserId == userId).ExecuteDeleteAsync(cancellationToken);
        await db.PushDevices.Where(d => d.UserId == userId).ExecuteDeleteAsync(cancellationToken);
        await db.RefreshTokens.Where(t => t.UserId == userId).ExecuteDeleteAsync(cancellationToken);
        await db.VerificationTokens.Where(t => t.UserId == userId).ExecuteDeleteAsync(cancellationToken);
        await db.ExternalLogins.Where(l => l.UserId == userId).ExecuteDeleteAsync(cancellationToken);
        await db.UserPreferences.Where(p => p.UserId == userId).ExecuteDeleteAsync(cancellationToken);
        await db.UserStats.Where(s => s.UserId == userId).ExecuteDeleteAsync(cancellationToken);
        await db.Profiles.Where(p => p.UserId == userId).ExecuteDeleteAsync(cancellationToken);

        // What others made keeps existing without its author
        await db.ActivityReviews.Where(r => r.ReviewerId == userId)
            .ExecuteUpdateAsync(set => set.SetProperty(r => r.ReviewerId, (Guid?)null), cancellationToken);
        await db.Reports.Where(r => r.ResolvedBy == userId)
            .ExecuteUpdateAsync(set => set.SetProperty(r => r.ResolvedBy, (Guid?)null), cancellationToken);
        await db.Challenges.Where(c => c.CreatedBy == userId)
            .ExecuteUpdateAsync(set => set.SetProperty(c => c.CreatedBy, (Guid?)null), cancellationToken);
        await db.SystemSettings.Where(s => s.UpdatedBy == userId)
            .ExecuteUpdateAsync(set => set.SetProperty(s => s.UpdatedBy, (Guid?)null), cancellationToken);

        user.Email = AnonymousEmail(user.Id, user.Email);
        user.PasswordHash = null;
        user.IsEmailVerified = false;
        user.LastLoginAt = null;
        user.SecurityVersion += 1;
        db.RecordAccountDeletion(AuditTrail.AccountPurged, user.Id, requestedBy: null, ip: null);
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        LogPurged(logger, userId);
    }

    // LLD §4.5: the email becomes a hash. The id goes in too, so the same address deleted twice (after signing up again)
    // never collides with the unique index
    public static string AnonymousEmail(Guid userId, string email)
    {
        var bytes = SHA256.HashData(Encoding.UTF8.GetBytes($"{userId:N}:{email.ToLowerInvariant()}"));
        return $"{Convert.ToHexStringLower(bytes)}{AnonymousEmailDomain}";
    }

    [LoggerMessage(Level = LogLevel.Information, Message = "Account {UserId} purged and anonymized")]
    private static partial void LogPurged(ILogger logger, Guid userId);
}
