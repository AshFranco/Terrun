using System.Net;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Terrun.Api.Modules.Progression.Contracts;
using Terrun.Domain.Errors;
using Terrun.Domain.Progression;
using Terrun.Infrastructure.Persistence;

namespace Terrun.Api.Modules.Progression.Services;

// LLD §3.3 (M8, D-77): admins manage the global challenges and the medals. Nothing a runner already has is taken away:
// a challenge with participants or a medal someone earned is deactivated instead of deleted, and a challenge that
// started keeps its metric, goal and start, so the progress already counted stays right
public sealed class AdminCatalogService(TerrunDbContext db, TimeProvider clock)
{
    public async Task<IReadOnlyList<AdminChallengeResponse>> ListChallengesAsync(CancellationToken cancellationToken) =>
        await ChallengeQuery(Challenges().OrderByDescending(c => c.EndsAt)).ToListAsync(cancellationToken);

    public async Task<AdminChallengeResponse> ChallengeAsync(Guid id, CancellationToken cancellationToken) =>
        await ChallengeQuery(Challenges().Where(c => c.Id == id)).SingleOrDefaultAsync(cancellationToken)
        ?? throw new NotFoundException("The challenge does not exist.");

    public async Task<AdminChallengeResponse> CreateChallengeAsync(Guid adminId, AdminChallengeRequest request, IPAddress? ip, CancellationToken cancellationToken)
    {
        EnsureNotOver(request.EndsAt!.Value);
        var challenge = new Challenge
        {
            Id = Guid.CreateVersion7(),
            Title = request.Title!.Trim(),
            Description = request.Description!.Trim(),
            Metric = request.Metric!.Value,
            Goal = request.Goal!.Value,
            StartsAt = request.StartsAt!.Value.ToUniversalTime(),
            EndsAt = request.EndsAt.Value.ToUniversalTime(),
            Xp = request.Xp!.Value,
            RecurrenceDays = request.RecurrenceDays,
            CreatedBy = adminId,
            IsActive = true,
        };
        db.Challenges.Add(challenge);
        db.RecordCatalogChange(AuditTrail.ChallengeCreated, "challenge", challenge.Id, adminId, ip);
        await db.SaveChangesAsync(cancellationToken);
        return await ChallengeAsync(challenge.Id, cancellationToken);
    }

    public async Task<AdminChallengeResponse> UpdateChallengeAsync(Guid adminId, Guid id, AdminChallengeRequest request, IPAddress? ip, CancellationToken cancellationToken)
    {
        var challenge = await db.Challenges.SingleOrDefaultAsync(c => c.Id == id && c.ClubId == null, cancellationToken)
            ?? throw new NotFoundException("The challenge does not exist.");
        var now = clock.GetUtcNow();
        if (!challenge.IsActive || challenge.EndsAt <= now)
        {
            throw new BusinessRuleException(ErrorCodes.BusinessRuleViolation, "The challenge is finished or cancelled; create a new one.");
        }

        var startsAt = request.StartsAt!.Value.ToUniversalTime();
        if (challenge.StartsAt <= now
            && (request.Metric != challenge.Metric || request.Goal != challenge.Goal || startsAt != challenge.StartsAt))
        {
            throw new BusinessRuleException(
                ErrorCodes.BusinessRuleViolation, "The challenge already started: its metric, goal and start cannot change.");
        }

        EnsureNotOver(request.EndsAt!.Value);
        challenge.Title = request.Title!.Trim();
        challenge.Description = request.Description!.Trim();
        challenge.Metric = request.Metric!.Value;
        challenge.Goal = request.Goal!.Value;
        challenge.StartsAt = startsAt;
        challenge.EndsAt = request.EndsAt.Value.ToUniversalTime();
        challenge.Xp = request.Xp!.Value;
        challenge.RecurrenceDays = request.RecurrenceDays;
        db.RecordCatalogChange(AuditTrail.ChallengeUpdated, "challenge", id, adminId, ip);
        await db.SaveChangesAsync(cancellationToken);
        return await ChallengeAsync(id, cancellationToken);
    }

    // Without participants the row goes away; with them it is cancelled: it stops counting progress, leaves the lists of
    // active and upcoming challenges and is not renewed
    public async Task DeleteChallengeAsync(Guid adminId, Guid id, IPAddress? ip, CancellationToken cancellationToken)
    {
        var challenge = await db.Challenges.SingleOrDefaultAsync(c => c.Id == id && c.ClubId == null, cancellationToken)
            ?? throw new NotFoundException("The challenge does not exist.");
        if (await db.ChallengeParticipants.AnyAsync(p => p.ChallengeId == id, cancellationToken))
        {
            challenge.IsActive = false;
        }
        else
        {
            db.Challenges.Remove(challenge);
        }

        db.RecordCatalogChange(AuditTrail.ChallengeDeleted, "challenge", id, adminId, ip);
        await db.SaveChangesAsync(cancellationToken);
    }

    public async Task<IReadOnlyList<AdminAchievementResponse>> ListAchievementsAsync(CancellationToken cancellationToken) =>
        [.. (await AchievementQuery(db.Achievements.AsNoTracking().OrderBy(a => a.SortOrder).ThenBy(a => a.Code)).ToListAsync(cancellationToken)).Select(ToResponse)];

    public async Task<AdminAchievementResponse> AchievementAsync(Guid id, CancellationToken cancellationToken) =>
        ToResponse(await AchievementQuery(db.Achievements.AsNoTracking().Where(a => a.Id == id)).SingleOrDefaultAsync(cancellationToken)
            ?? throw new NotFoundException("The medal does not exist."));

    public async Task<AdminAchievementResponse> CreateAchievementAsync(Guid adminId, AdminAchievementRequest request, IPAddress? ip, CancellationToken cancellationToken)
    {
        if (await db.Achievements.AnyAsync(a => a.Code == request.Code, cancellationToken))
        {
            throw new FieldValidationException("code", "Another medal already uses this code.");
        }

        var achievement = new Achievement
        {
            Id = Guid.CreateVersion7(),
            Code = request.Code!,
            Name = request.Name!.Trim(),
            Description = request.Description!.Trim(),
            Icon = request.Icon!,
            Category = request.Category!.Value,
            Rule = RuleJson(request.Rule!),
            Xp = request.Xp!.Value,
            SortOrder = request.SortOrder!.Value,
            IsActive = true,
        };
        db.Achievements.Add(achievement);
        db.RecordCatalogChange(AuditTrail.AchievementCreated, "achievement", achievement.Id, adminId, ip);
        await db.SaveChangesAsync(cancellationToken);
        return await AchievementAsync(achievement.Id, cancellationToken);
    }

    // The code identifies the medal for the app and the feed, so it does not change. A new rule applies from the next
    // check on; whoever already earned the medal keeps it
    public async Task<AdminAchievementResponse> UpdateAchievementAsync(Guid adminId, Guid id, AdminAchievementRequest request, IPAddress? ip, CancellationToken cancellationToken)
    {
        var achievement = await db.Achievements.SingleOrDefaultAsync(a => a.Id == id, cancellationToken)
            ?? throw new NotFoundException("The medal does not exist.");
        if (request.Code != achievement.Code)
        {
            throw new FieldValidationException("code", "The code of a medal cannot change.");
        }

        achievement.Name = request.Name!.Trim();
        achievement.Description = request.Description!.Trim();
        achievement.Icon = request.Icon!;
        achievement.Category = request.Category!.Value;
        achievement.Rule = RuleJson(request.Rule!);
        achievement.Xp = request.Xp!.Value;
        achievement.SortOrder = request.SortOrder!.Value;
        achievement.IsActive = true;
        db.RecordCatalogChange(AuditTrail.AchievementUpdated, "achievement", id, adminId, ip);
        await db.SaveChangesAsync(cancellationToken);
        return await AchievementAsync(id, cancellationToken);
    }

    // Earned by someone: deactivated (no longer unlocks nor shows in the catalog); never earned: deleted
    public async Task DeleteAchievementAsync(Guid adminId, Guid id, IPAddress? ip, CancellationToken cancellationToken)
    {
        var achievement = await db.Achievements.SingleOrDefaultAsync(a => a.Id == id, cancellationToken)
            ?? throw new NotFoundException("The medal does not exist.");
        if (await db.UserAchievements.AnyAsync(u => u.AchievementId == id, cancellationToken))
        {
            achievement.IsActive = false;
        }
        else
        {
            db.Achievements.Remove(achievement);
        }

        db.RecordCatalogChange(AuditTrail.AchievementDeleted, "achievement", id, adminId, ip);
        await db.SaveChangesAsync(cancellationToken);
    }

    private void EnsureNotOver(DateTimeOffset endsAt)
    {
        if (endsAt <= clock.GetUtcNow())
        {
            throw new FieldValidationException("endsAt", "The challenge would already be over.");
        }
    }

    private IQueryable<Challenge> Challenges() => db.Challenges.AsNoTracking().Where(c => c.ClubId == null);

    private IQueryable<AdminChallengeResponse> ChallengeQuery(IQueryable<Challenge> challenges) =>
        challenges
            .Select(c => new AdminChallengeResponse(
                c.Id, c.Title, c.Description, c.Metric, c.Goal, c.StartsAt, c.EndsAt, c.Xp, c.RecurrenceDays, c.IsActive,
                db.ChallengeParticipants.Count(p => p.ChallengeId == c.Id), c.CreatedBy));

    private IQueryable<AchievementRow> AchievementQuery(IQueryable<Achievement> achievements) =>
        achievements.Select(a => new AchievementRow(a, db.UserAchievements.Count(u => u.AchievementId == a.Id)));

    private static AdminAchievementResponse ToResponse(AchievementRow row)
    {
        var a = row.Achievement;
        using var rule = JsonDocument.Parse(a.Rule);
        var body = new AchievementRuleBody(rule.RootElement.GetProperty("metric").GetString(), rule.RootElement.GetProperty("threshold").GetDouble());
        return new AdminAchievementResponse(a.Id, a.Code, a.Name, a.Description, a.Icon, a.Category, body, a.Xp, a.SortOrder, a.IsActive, row.Earned);
    }

    private static string RuleJson(AchievementRuleBody rule) =>
        JsonSerializer.Serialize(new { metric = rule.Metric, threshold = rule.Threshold });

    private sealed record AchievementRow(Achievement Achievement, int Earned);
}
