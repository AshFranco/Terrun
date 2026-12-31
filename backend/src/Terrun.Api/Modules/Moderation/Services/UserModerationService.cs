using System.Net;
using Microsoft.EntityFrameworkCore;
using Terrun.Api.Modules.Moderation.Contracts;
using Terrun.Domain.Errors;
using Terrun.Domain.Identity;
using Terrun.Infrastructure.Persistence;

namespace Terrun.Api.Modules.Moderation.Services;

// LLD §3.2 (M12, CTZ-77) and §7.1: suspending and changing the role. Both raise security_version, which cuts the access
// tokens already issued. Nobody changes their own account here, and a moderator only suspends runners
public sealed class UserModerationService(TerrunDbContext db, TimeProvider clock)
{
    public async Task<AdminUserResponse> SetSuspendedAsync(Guid staffId, Guid userId, SuspendUserRequest request, IPAddress? ip, CancellationToken cancellationToken)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        await ApplySuspensionAsync(staffId, userId, request.IsSuspended!.Value, request.Note, ip, cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return await LoadAsync(userId, cancellationToken);
    }

    // Inside the caller's transaction (a resolved report suspends too). Repeating it changes nothing
    public async Task ApplySuspensionAsync(Guid staffId, Guid userId, bool isSuspended, string? note, IPAddress? ip, CancellationToken cancellationToken)
    {
        var user = await LockAsync(staffId, userId, cancellationToken);
        var staffRole = await db.Users.AsNoTracking().Where(u => u.Id == staffId).Select(u => u.Role).SingleAsync(cancellationToken);
        if (user.Role != UserRole.Runner && staffRole != UserRole.Admin)
        {
            throw new ForbiddenException(ErrorCodes.Forbidden, "Only an admin can suspend someone of the staff.");
        }

        var status = isSuspended ? UserStatus.Suspended : UserStatus.Active;
        if (user.Status == status)
        {
            return;
        }

        user.Status = status;
        await CutSessionsAsync(user, cancellationToken);
        db.RecordUserModeration(
            isSuspended ? AuditTrail.UserSuspended : AuditTrail.UserReactivated, staffId, userId, new { note = string.IsNullOrWhiteSpace(note) ? null : note.Trim() }, ip);
        await db.SaveChangesAsync(cancellationToken);
    }

    public async Task<AdminUserResponse> ChangeRoleAsync(Guid adminId, Guid userId, UserRole role, IPAddress? ip, CancellationToken cancellationToken)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        var user = await LockAsync(adminId, userId, cancellationToken);
        if (user.Role != role)
        {
            var previous = user.Role;
            user.Role = role;
            await CutSessionsAsync(user, cancellationToken);
            db.RecordUserModeration(
                AuditTrail.RoleChanged, adminId, userId,
                new { previous = previous.ToString().ToLowerInvariant(), role = role.ToString().ToLowerInvariant() }, ip);
            await db.SaveChangesAsync(cancellationToken);
        }

        await transaction.CommitAsync(cancellationToken);
        return await LoadAsync(userId, cancellationToken);
    }

    public async Task<IReadOnlyList<AuditLogResponse>> AuditLogAsync(AuditLogQuery query, CancellationToken cancellationToken)
    {
        var rows = db.AuditLogs.AsNoTracking();
        if (query.UserId is { } userId)
        {
            rows = rows.Where(a => a.UserId == userId);
        }

        if (!string.IsNullOrWhiteSpace(query.Action))
        {
            rows = rows.Where(a => a.Action == query.Action);
        }

        // PostgreSQL only takes UTC in timestamptz
        if (query.From?.ToUniversalTime() is { } from)
        {
            rows = rows.Where(a => a.OccurredAt >= from);
        }

        if (query.To?.ToUniversalTime() is { } to)
        {
            rows = rows.Where(a => a.OccurredAt < to);
        }

        if (query.BeforeId is { } beforeId)
        {
            rows = rows.Where(a => a.Id < beforeId);
        }

        var page = await rows.OrderByDescending(a => a.Id).Take(query.Limit).ToListAsync(cancellationToken);
        return [.. page.Select(a => new AuditLogResponse(a.Id, a.UserId, a.Action, a.Entity, a.EntityId, a.Data, a.Ip?.ToString(), a.OccurredAt))];
    }

    private async Task<AppUser> LockAsync(Guid staffId, Guid userId, CancellationToken cancellationToken)
    {
        if (staffId == userId)
        {
            throw new BusinessRuleException(ErrorCodes.BusinessRuleViolation, "You cannot change your own account here.");
        }

        var user = await db.Users.FromSql($"SELECT * FROM app_user WHERE id = {userId} FOR UPDATE").SingleOrDefaultAsync(cancellationToken);
        return user is null || user.Status == UserStatus.Deleted ? throw new NotFoundException("The user does not exist.") : user;
    }

    private async Task CutSessionsAsync(AppUser user, CancellationToken cancellationToken)
    {
        user.SecurityVersion += 1;
        var now = clock.GetUtcNow();
        await db.RefreshTokens.Where(t => t.UserId == user.Id && t.RevokedAt == null)
            .ExecuteUpdateAsync(set => set.SetProperty(t => t.RevokedAt, now), cancellationToken);
    }

    private Task<AdminUserResponse> LoadAsync(Guid userId, CancellationToken cancellationToken) =>
        db.Users.AsNoTracking().Where(u => u.Id == userId)
            .Join(db.Profiles, u => u.Id, p => p.UserId, (u, p) => new AdminUserResponse(u.Id, p.Handle, u.Role, u.Status))
            .SingleAsync(cancellationToken);
}
