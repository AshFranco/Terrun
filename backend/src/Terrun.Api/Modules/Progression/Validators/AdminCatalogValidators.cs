using FluentValidation;
using Terrun.Api.Modules.Progression.Contracts;
using Terrun.Engine.Progression;

namespace Terrun.Api.Modules.Progression.Validators;

// D-77: the limits of the columns (LLD §2.3) and of the game; what depends on the stored row (a started challenge, a
// code in use) is checked by the service
internal static class CatalogRules
{
    public const int MaxXp = 10_000;
    public const decimal MaxGoal = 9_999_999_999.99m;
    public const int MaxRecurrenceDays = 366;
    public const int HoursPerDay = 24;
}

internal sealed class AdminChallengeRequestValidator : AbstractValidator<AdminChallengeRequest>
{
    public AdminChallengeRequestValidator()
    {
        RuleFor(r => r.Title).NotEmpty().MaximumLength(80);
        RuleFor(r => r.Description).NotEmpty().MaximumLength(500);
        RuleFor(r => r.Metric).NotNull().IsInEnum();
        RuleFor(r => r.Goal).NotNull().GreaterThan(0).LessThanOrEqualTo(CatalogRules.MaxGoal).PrecisionScale(12, 2, ignoreTrailingZeros: true);
        RuleFor(r => r.StartsAt).NotNull();
        RuleFor(r => r.EndsAt).NotNull().GreaterThan(r => r.StartsAt).WithMessage("endsAt must be after startsAt.");
        RuleFor(r => r.Xp).NotNull().InclusiveBetween(0, CatalogRules.MaxXp);
        RuleFor(r => r.RecurrenceDays).InclusiveBetween((short)1, (short)CatalogRules.MaxRecurrenceDays);
    }
}

internal sealed class AdminAchievementRequestValidator : AbstractValidator<AdminAchievementRequest>
{
    public AdminAchievementRequestValidator()
    {
        RuleFor(r => r.Code).NotEmpty().MaximumLength(40).Matches("^[a-z0-9]+(_[a-z0-9]+)*$")
            .WithMessage("code must be lowercase letters and digits joined by underscores, such as first_footprint.");
        RuleFor(r => r.Name).NotEmpty().MaximumLength(60);
        RuleFor(r => r.Description).NotEmpty().MaximumLength(200);
        RuleFor(r => r.Icon).NotEmpty().MaximumLength(60).Matches("^[a-z0-9]+(-[a-z0-9]+)*$")
            .WithMessage("icon must be an Ionicons name, such as trophy-outline.");
        RuleFor(r => r.Category).NotNull().IsInEnum();
        RuleFor(r => r.Xp).NotNull().InclusiveBetween(0, CatalogRules.MaxXp);
        RuleFor(r => r.SortOrder).NotNull().GreaterThanOrEqualTo((short)0);
        RuleFor(r => r.Rule).NotNull();
        RuleFor(r => r.Rule!.Metric).Must(metric => metric is not null && AchievementMetric.All.Contains(metric))
            .WithMessage($"rule.metric must be one of {string.Join(", ", AchievementMetric.All.Order())}.")
            .When(r => r.Rule is not null).OverridePropertyName("rule.metric");
        RuleFor(r => r.Rule!.Threshold).NotNull().GreaterThan(0)
            .When(r => r.Rule is not null).OverridePropertyName("rule.threshold");
        RuleFor(r => r.Rule!.Threshold).LessThanOrEqualTo(CatalogRules.HoursPerDay)
            .When(r => r.Rule?.Metric == AchievementMetric.StartedBeforeHour).OverridePropertyName("rule.threshold");
    }
}
