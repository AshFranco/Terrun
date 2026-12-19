using FluentValidation;
using Terrun.Api.Modules.Moderation.Contracts;

namespace Terrun.Api.Modules.Moderation.Validators;

internal sealed class ReviewListQueryValidator : AbstractValidator<ReviewListQuery>
{
    public ReviewListQueryValidator()
    {
        RuleFor(q => q.Status).IsInEnum();
        RuleFor(q => q.Limit).InclusiveBetween(1, ReviewListQuery.MaxLimit);
    }
}

internal sealed class ResolveReviewRequestValidator : AbstractValidator<ResolveReviewRequest>
{
    // LLD §2.3: activity_review.note, same limit as an activity description
    public const int NoteMaxLength = 500;

    public ResolveReviewRequestValidator()
    {
        RuleFor(r => r.Decision).NotNull().IsInEnum();
        RuleFor(r => r.Note).MaximumLength(NoteMaxLength);
    }
}
