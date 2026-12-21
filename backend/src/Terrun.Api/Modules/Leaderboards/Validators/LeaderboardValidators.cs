using FluentValidation;
using Terrun.Api.Modules.Leaderboards.Contracts;
using Terrun.Api.Modules.Leaderboards.Services;
using Terrun.Domain.Leaderboards;

namespace Terrun.Api.Modules.Leaderboards.Validators;

internal static class LeaderboardRules
{
    public static IRuleBuilderOptions<T, string> OneOf<T, TValue>(this IRuleBuilder<T, string> rule, IReadOnlyDictionary<string, TValue> values) =>
        rule.Must(values.ContainsKey).WithMessage($"{{PropertyName}} must be one of {string.Join(", ", values.Keys)}.");

    // global has no ref; neighborhood and club need the id of theirs
    public static bool ScopeFits(string scope, Guid? reference) =>
        scope == "global" ? reference is null : reference is not null;

    public const string RefMessage = "ref is the neighborhood of scope=neighborhood or the club of scope=club, and only goes with them.";

    public static bool MetricFits(string scope, string metric) =>
        scope != "neighborhood"
        || (LeaderboardValues.Metrics.TryGetValue(metric, out var value) && LeaderboardValues.NeighborhoodMetrics.Contains(value));
}

internal sealed class LeaderboardQueryValidator : AbstractValidator<LeaderboardQuery>
{
    public LeaderboardQueryValidator()
    {
        RuleFor(q => q.Metric).OneOf(LeaderboardValues.Metrics)
            .Must((q, metric) => LeaderboardRules.MetricFits(q.Scope, metric))
            .WithMessage("A neighborhood ranks only zones_owned and zones_conquered.");
        RuleFor(q => q.Period).OneOf(LeaderboardValues.Ranges);
        RuleFor(q => q.Scope).OneOf(LeaderboardValues.Scopes);
        RuleFor(q => q.Ref).Must((q, reference) => LeaderboardRules.ScopeFits(q.Scope, reference))
            .WithMessage(LeaderboardRules.RefMessage);
        RuleFor(q => q.Limit).InclusiveBetween(1, LeaderboardQuery.MaxLimit);
    }
}

internal sealed class LeaderboardHistoryQueryValidator : AbstractValidator<LeaderboardHistoryQuery>
{
    public LeaderboardHistoryQueryValidator()
    {
        RuleFor(q => q.Metric).OneOf(LeaderboardValues.Metrics)
            .Must((q, metric) => LeaderboardRules.MetricFits(q.Scope, metric))
            .WithMessage("A neighborhood ranks only zones_owned and zones_conquered.");
        RuleFor(q => q.Period).Must(period => period is "week" or "month").WithMessage("period must be week or month.");
        RuleFor(q => q.Scope).OneOf(LeaderboardValues.Scopes);
        RuleFor(q => q.Ref).Must((q, reference) => LeaderboardRules.ScopeFits(q.Scope, reference))
            .WithMessage(LeaderboardRules.RefMessage);
        RuleFor(q => q.Start).NotNull()
            .Must((q, start) => start is null || q.Period is not ("week" or "month")
                || LeaderboardPeriods.IsStart(q.Period == "week" ? LeaderboardPeriod.Week : LeaderboardPeriod.Month, start.Value))
            .WithMessage("start must be the first day of the period: a Monday for week, day 1 for month.");
        RuleFor(q => q.Limit).InclusiveBetween(1, LeaderboardQuery.MaxLimit);
    }
}
