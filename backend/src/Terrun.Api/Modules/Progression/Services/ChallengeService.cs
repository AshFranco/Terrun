using Microsoft.EntityFrameworkCore;
using Terrun.Api.Modules.Notifications.Services;
using Terrun.Api.Modules.Progression.Contracts;
using Terrun.Domain.Errors;
using Terrun.Domain.Progression;
using Terrun.Infrastructure.Persistence;

namespace Terrun.Api.Modules.Progression.Services;

// LLD §3.2 (M8, RF-26, CTZ-70, D-47): the global challenges (club challenges arrive with CTZ-69), enrollment, standings
// and the hourly closing, which opens the next edition of the recurring ones
public sealed class ChallengeService(
    TerrunDbContext db,
    NotificationWriter notifications,
    TimeProvider clock)
{
    private const int _standingsSize = 50;

    public async Task<IReadOnlyList<ChallengeResponse>> ListAsync(Guid userId, ChallengeStatus status, CancellationToken cancellationToken)
    {
        var now = clock.GetUtcNow();
        var challenges = db.Challenges.AsNoTracking().Where(c => c.ClubId == null);
        challenges = status switch
        {
            ChallengeStatus.Active => challenges.Where(c => c.IsActive && c.StartsAt <= now && c.EndsAt > now),
            ChallengeStatus.Upcoming => challenges.Where(c => c.IsActive && c.StartsAt > now),
            _ => challenges.Where(c => c.EndsAt <= now),
        };
        var ordered = status == ChallengeStatus.Finished ? challenges.OrderByDescending(c => c.EndsAt) : challenges.OrderBy(c => c.EndsAt);
        var page = await ordered.Take(50).ToListAsync(cancellationToken);
        return await ToResponsesAsync(userId, page, cancellationToken);
    }

    public async Task<ChallengeResponse> DetailAsync(Guid userId, Guid challengeId, CancellationToken cancellationToken)
    {
        var challenge = await FindAsync(challengeId, cancellationToken);
        return (await ToResponsesAsync(userId, [challenge], cancellationToken))[0];
    }

    // An active or upcoming challenge; joining again is harmless. Only activities after joining count
    public async Task<ChallengeResponse> EnrollAsync(Guid userId, Guid challengeId, CancellationToken cancellationToken)
    {
        var challenge = await FindAsync(challengeId, cancellationToken);
        var now = clock.GetUtcNow();
        if (!challenge.IsActive || challenge.EndsAt <= now)
        {
            throw new BusinessRuleException(ErrorCodes.BusinessRuleViolation, "The challenge has already finished.");
        }

        await db.Database.ExecuteSqlAsync(
            $"""
            INSERT INTO challenge_participant (challenge_id, user_id, progress, joined_at)
            VALUES ({challengeId}, {userId}, 0, {now})
            ON CONFLICT (challenge_id, user_id) DO NOTHING
            """,
            cancellationToken);
        return await DetailAsync(userId, challengeId, cancellationToken);
    }

    // Leaving is allowed until the challenge is completed (its XP was already paid)
    public async Task LeaveAsync(Guid userId, Guid challengeId, CancellationToken cancellationToken)
    {
        await FindAsync(challengeId, cancellationToken);
        var completed = await db.ChallengeParticipants
            .AnyAsync(p => p.ChallengeId == challengeId && p.UserId == userId && p.CompletedAt != null, cancellationToken);
        if (completed)
        {
            throw new BusinessRuleException(ErrorCodes.BusinessRuleViolation, "A completed challenge cannot be left.");
        }

        await db.ChallengeParticipants.Where(p => p.ChallengeId == challengeId && p.UserId == userId).ExecuteDeleteAsync(cancellationToken);
    }

    // P-26: completed first (earliest first), then by progress. Runners with a private profile are listed only to themselves
    public async Task<IReadOnlyList<ChallengeStanding>> StandingsAsync(Guid userId, Guid challengeId, CancellationToken cancellationToken)
    {
        await FindAsync(challengeId, cancellationToken);
        var rows = await (
            from p in db.ChallengeParticipants.AsNoTracking()
            join profile in db.Profiles.AsNoTracking() on p.UserId equals profile.UserId
            where p.ChallengeId == challengeId && (!profile.IsPrivate || p.UserId == userId)
            orderby p.CompletedAt == null, p.CompletedAt, p.Progress descending, p.JoinedAt
            select new { p.UserId, profile.Handle, p.Progress, p.CompletedAt })
            .Take(_standingsSize)
            .ToListAsync(cancellationToken);
        return [.. rows.Select((r, i) => new ChallengeStanding(i + 1, r.UserId, r.Handle, r.Progress, r.CompletedAt))];
    }

    // ChallengeCloseJob (LLD §6, D-47): closes the challenges whose window ended. A recurring one opens its next edition,
    // from the end of the last one (skipping the editions that would already be over) and tells its participants
    public async Task<int> CloseAndRenewAsync(CancellationToken cancellationToken)
    {
        var now = clock.GetUtcNow();
        var ended = await db.Challenges.Where(c => c.IsActive && c.EndsAt <= now).ToListAsync(cancellationToken);
        foreach (var challenge in ended)
        {
            challenge.IsActive = false;
            if (challenge.RecurrenceDays is not { } days)
            {
                continue;
            }

            var startsAt = challenge.EndsAt;
            while (startsAt.AddDays(days) <= now)
            {
                startsAt = startsAt.AddDays(days);
            }

            var next = new Challenge
            {
                Id = Guid.CreateVersion7(),
                Title = challenge.Title,
                Description = challenge.Description,
                Metric = challenge.Metric,
                Goal = challenge.Goal,
                StartsAt = startsAt,
                EndsAt = startsAt.AddDays(days),
                Xp = challenge.Xp,
                ClubId = challenge.ClubId,
                CreatedBy = challenge.CreatedBy,
                RecurrenceDays = days,
                IsActive = true,
            };
            db.Challenges.Add(next);
            var participants = await db.ChallengeParticipants.AsNoTracking()
                .Where(p => p.ChallengeId == challenge.Id).Select(p => p.UserId).ToListAsync(cancellationToken);
            await notifications.ChallengeNewAsync(participants, next.Id, next.Title, cancellationToken);
        }

        await db.SaveChangesAsync(cancellationToken);
        return ended.Count;
    }

    private async Task<Challenge> FindAsync(Guid challengeId, CancellationToken cancellationToken) =>
        await db.Challenges.AsNoTracking().SingleOrDefaultAsync(c => c.Id == challengeId && c.ClubId == null, cancellationToken)
            ?? throw new NotFoundException("The challenge does not exist.");

    private async Task<IReadOnlyList<ChallengeResponse>> ToResponsesAsync(Guid userId, IReadOnlyList<Challenge> challenges, CancellationToken cancellationToken)
    {
        var ids = challenges.Select(c => c.Id).ToList();
        var counts = await db.ChallengeParticipants.AsNoTracking().Where(p => ids.Contains(p.ChallengeId))
            .GroupBy(p => p.ChallengeId).Select(g => new { g.Key, Count = g.Count() })
            .ToDictionaryAsync(g => g.Key, g => g.Count, cancellationToken);
        var mine = await db.ChallengeParticipants.AsNoTracking().Where(p => ids.Contains(p.ChallengeId) && p.UserId == userId)
            .ToDictionaryAsync(p => p.ChallengeId, cancellationToken);
        var now = clock.GetUtcNow();
        return [.. challenges.Select(c => new ChallengeResponse(
            c.Id, c.Title, c.Description, c.Metric, c.Goal, c.StartsAt, c.EndsAt, c.Xp,
            c.EndsAt <= now || !c.IsActive ? ChallengeStatus.Finished : c.StartsAt > now ? ChallengeStatus.Upcoming : ChallengeStatus.Active,
            counts.GetValueOrDefault(c.Id),
            mine.TryGetValue(c.Id, out var p) ? new MyChallengeProgress(p.Progress, p.JoinedAt, p.CompletedAt) : null))];
    }
}
