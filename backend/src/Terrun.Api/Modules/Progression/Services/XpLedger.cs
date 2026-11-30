using Microsoft.EntityFrameworkCore;
using Terrun.Domain.Progression;
using Terrun.Engine.Progression;
using Terrun.Infrastructure.Persistence;

namespace Terrun.Api.Modules.Progression.Services;

// LLD §4.4 and §4.5 (CTZ-51, D-44): pays and takes back XP. Every movement is an xp_transaction with a reference that is
// unique per runner and reason (activity:<id>, conquest:<id>, ownership:<event>, steal:<event>, revert:<transaction>),
// so a retry, a reprocess or the daily reconciliation never pays twice. total_xp and level change in the same transaction
public sealed class XpLedger(TerrunDbContext db, ProgressionSettings settings)
{
    public const string ActivityPrefix = "activity:";
    public const string ConquestPrefix = "conquest:";
    public const string OwnershipPrefix = "ownership:";
    public const string StealPrefix = "steal:";
    public const string RevertPrefix = "revert:";
    public const string AchievementPrefix = "achievement:";
    public const string ChallengePrefix = "challenge:";

    public async Task<bool> GrantAsync(Guid userId, XpReason reason, int amount, string reference, Guid? activityId, CancellationToken cancellationToken)
    {
        if (amount == 0)
        {
            return false;
        }

        var inserted = await db.Database.SqlQuery<int>(
            $"""
            INSERT INTO xp_transaction (user_id, reason, amount, activity_id, reference)
            VALUES ({userId}, {reason}, {amount}, {activityId}, {reference})
            ON CONFLICT (user_id, reason, reference) DO NOTHING
            RETURNING amount AS "Value"
            """)
            .ToListAsync(cancellationToken);
        if (inserted.Count == 0)
        {
            return false;
        }

        await AddToTotalAsync(userId, amount, cancellationToken);
        return true;
    }

    // LLD §4.5 (MT-13): deleting an activity takes back its distance XP and the XP of the conquests it loses. Ownership
    // and steals are events that happened, so their XP stays (D-44). Called before the activity row is deleted
    public async Task RevertActivityAsync(Guid userId, Guid activityId, IReadOnlyList<Guid> lostConquestIds, CancellationToken cancellationToken)
    {
        var references = lostConquestIds.Select(id => ConquestPrefix + id).Append(ActivityPrefix + activityId).ToList();
        var grants = await db.XpTransactions.AsNoTracking()
            .Where(t => t.UserId == userId && t.Amount > 0 && references.Contains(t.Reference)
                && (t.Reason == XpReason.Distance || t.Reason == XpReason.Conquest))
            .Select(t => new { t.Id, t.Amount })
            .ToListAsync(cancellationToken);
        foreach (var grant in grants)
        {
            await GrantAsync(userId, XpReason.Adjustment, -grant.Amount, RevertPrefix + grant.Id, activityId: null, cancellationToken);
        }
    }

    public async Task<int> EarnedByActivityAsync(Guid activityId, CancellationToken cancellationToken) =>
        await db.XpTransactions.Where(t => t.ActivityId == activityId).SumAsync(t => t.Amount, cancellationToken);

    // CTZ-51 and D-44: pays what is missing (the conquests, dominions, steals and distances from before CTZ-51, or any
    // grant a failure skipped) and fixes the levels after a change of xp.level_curve. Safe to repeat
    public async Task<int> ReconcileAsync(CancellationToken cancellationToken)
    {
        var rules = await settings.XpRulesAsync(cancellationToken);
        var distances = await db.Database.SqlQuery<GrantRow>(
            $"""
            INSERT INTO xp_transaction (user_id, reason, amount, activity_id, reference)
            SELECT a.user_id, 'distance'::xp_reason, floor(a.distance_m * {rules.PerKm} / 1000)::int, a.id, {ActivityPrefix} || a.id
            FROM activity a
            WHERE a.status = 'processed' AND floor(a.distance_m * {rules.PerKm} / 1000) > 0
            ON CONFLICT (user_id, reason, reference) DO NOTHING
            RETURNING user_id, amount
            """).ToListAsync(cancellationToken);
        var conquests = await db.Database.SqlQuery<GrantRow>(
            $"""
            INSERT INTO xp_transaction (user_id, reason, amount, activity_id, reference)
            SELECT c.user_id, 'conquest'::xp_reason, {rules.Conquest}, c.activity_id, {ConquestPrefix} || c.id
            FROM conquest c
            ON CONFLICT (user_id, reason, reference) DO NOTHING
            RETURNING user_id, amount
            """).ToListAsync(cancellationToken);
        var events = await db.Database.SqlQuery<GrantRow>(
            $"""
            INSERT INTO xp_transaction (user_id, reason, amount, activity_id, reference)
            SELECT e.user_id,
                   CASE e.type WHEN 'stolen' THEN 'steal'::xp_reason ELSE 'ownership'::xp_reason END,
                   CASE e.type WHEN 'stolen' THEN {rules.Steal} ELSE {rules.Ownership} END,
                   e.activity_id,
                   CASE e.type WHEN 'stolen' THEN {StealPrefix} ELSE {OwnershipPrefix} END || e.id
            FROM zone_event e
            WHERE e.user_id IS NOT NULL AND e.type IN ('ownership_gained', 'stolen')
            ON CONFLICT (user_id, reason, reference) DO NOTHING
            RETURNING user_id, amount
            """).ToListAsync(cancellationToken);

        // CTZ-70: medals and completed challenges already recorded whose XP is missing
        var medals = await db.Database.SqlQuery<GrantRow>(
            $"""
            INSERT INTO xp_transaction (user_id, reason, amount, activity_id, reference)
            SELECT u.user_id, 'achievement'::xp_reason, a.xp, u.activity_id, {AchievementPrefix} || a.id
            FROM user_achievement u JOIN achievement a ON a.id = u.achievement_id
            WHERE a.xp > 0
            ON CONFLICT (user_id, reason, reference) DO NOTHING
            RETURNING user_id, amount
            """).ToListAsync(cancellationToken);
        var challenges = await db.Database.SqlQuery<GrantRow>(
            $"""
            INSERT INTO xp_transaction (user_id, reason, amount, activity_id, reference)
            SELECT p.user_id, 'challenge'::xp_reason, c.xp, NULL, {ChallengePrefix} || c.id
            FROM challenge_participant p JOIN challenge c ON c.id = p.challenge_id
            WHERE p.completed_at IS NOT NULL AND c.xp > 0
            ON CONFLICT (user_id, reason, reference) DO NOTHING
            RETURNING user_id, amount
            """).ToListAsync(cancellationToken);

        foreach (var runner in distances.Concat(conquests).Concat(events).Concat(medals).Concat(challenges).GroupBy(g => g.UserId))
        {
            await AddToTotalAsync(runner.Key, runner.Sum(g => g.Amount), cancellationToken);
        }

        await FixLevelsAsync(cancellationToken);
        return distances.Count + conquests.Count + events.Count + medals.Count + challenges.Count;
    }

    private async Task AddToTotalAsync(Guid userId, int amount, CancellationToken cancellationToken)
    {
        var totals = await db.Database.SqlQuery<int>(
            $"UPDATE user_stats SET total_xp = total_xp + {amount} WHERE user_id = {userId} RETURNING total_xp AS \"Value\"")
            .ToListAsync(cancellationToken);
        if (totals.Count == 0)
        {
            return;
        }

        var level = (short)(await settings.LevelCurveAsync(cancellationToken)).LevelFor(totals[0]);
        await db.UserStats.Where(s => s.UserId == userId).ExecuteUpdateAsync(set => set.SetProperty(s => s.Level, level), cancellationToken);
    }

    private async Task FixLevelsAsync(CancellationToken cancellationToken)
    {
        var curve = await settings.LevelCurveAsync(cancellationToken);
        var stats = await db.UserStats.AsNoTracking().Select(s => new { s.UserId, s.TotalXp, s.Level }).ToListAsync(cancellationToken);
        foreach (var runner in stats.Where(s => s.Level != curve.LevelFor(s.TotalXp)))
        {
            var level = (short)curve.LevelFor(runner.TotalXp);
            await db.UserStats.Where(s => s.UserId == runner.UserId).ExecuteUpdateAsync(set => set.SetProperty(s => s.Level, level), cancellationToken);
        }
    }

    private sealed record GrantRow(Guid UserId, int Amount);
}
