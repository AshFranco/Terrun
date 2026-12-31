using FluentValidation;
using Terrun.Api.Modules.Activities.Contracts;
using Terrun.Api.Modules.Social.Contracts;

namespace Terrun.Api.Modules.Social.Validators;

internal sealed class SocialPageQueryValidator : AbstractValidator<SocialPageQuery>
{
    public SocialPageQueryValidator()
    {
        RuleFor(q => q.Limit).InclusiveBetween(1, SocialPageQuery.MaxLimit);
        RuleFor(q => q.Cursor).Must(cursor => cursor is null || ActivityCursor.TryParse(cursor, out _)).WithMessage("The cursor is not valid.");
    }
}

internal sealed class RunnerSearchQueryValidator : AbstractValidator<RunnerSearchQuery>
{
    private const int _minLength = 2;
    private const int _maxLength = 60;

    public RunnerSearchQueryValidator()
    {
        RuleFor(q => q.Search).Must(text => text.Trim().TrimStart('@').Length is >= _minLength and <= _maxLength)
            .WithMessage($"The search needs {_minLength} to {_maxLength} characters.");
        RuleFor(q => q.Limit).InclusiveBetween(1, RunnerSearchQuery.MaxLimit);
    }
}

internal sealed class CreateCommentRequestValidator : AbstractValidator<CreateCommentRequest>
{
    private const int _bodyMaxLength = 500;

    public CreateCommentRequestValidator() => RuleFor(r => r.Body).NotEmpty().MaximumLength(_bodyMaxLength);
}
