using FluentValidation;
using Terrun.Api.Modules.Moderation.Contracts;

namespace Terrun.Api.Modules.Moderation.Validators;

internal sealed class CreateReportRequestValidator : AbstractValidator<CreateReportRequest>
{
    // LLD §2.3: report.details
    private const int _detailsMaxLength = 500;

    public CreateReportRequestValidator()
    {
        RuleFor(r => r.TargetType).NotNull().IsInEnum();
        RuleFor(r => r.TargetId).NotEmpty();
        RuleFor(r => r.Reason).NotNull().IsInEnum();
        RuleFor(r => r.Details).MaximumLength(_detailsMaxLength);
    }
}

internal sealed class ReportListQueryValidator : AbstractValidator<ReportListQuery>
{
    public ReportListQueryValidator()
    {
        RuleFor(q => q.Status).IsInEnum();
        RuleFor(q => q.Limit).InclusiveBetween(1, ReportListQuery.MaxLimit);
    }
}

internal sealed class ResolveReportRequestValidator : AbstractValidator<ResolveReportRequest>
{
    public ResolveReportRequestValidator()
    {
        RuleFor(r => r.Decision).NotNull().IsInEnum();
        RuleFor(r => r.Action).IsInEnum();
        RuleFor(r => r.Action).Equal(ReportAction.None).When(r => r.Decision != ReportDecision.Resolve)
            .WithMessage("An action needs the decision resolve.");
        RuleFor(r => r.Note).MaximumLength(ResolveReviewRequestValidator.NoteMaxLength);
    }
}

internal sealed class SuspendUserRequestValidator : AbstractValidator<SuspendUserRequest>
{
    public SuspendUserRequestValidator()
    {
        RuleFor(r => r.IsSuspended).NotNull();
        RuleFor(r => r.Note).MaximumLength(ResolveReviewRequestValidator.NoteMaxLength);
    }
}

internal sealed class ChangeRoleRequestValidator : AbstractValidator<ChangeRoleRequest>
{
    public ChangeRoleRequestValidator() => RuleFor(r => r.Role).NotNull().IsInEnum();
}

internal sealed class AuditLogQueryValidator : AbstractValidator<AuditLogQuery>
{
    public AuditLogQueryValidator() => RuleFor(q => q.Limit).InclusiveBetween(1, AuditLogQuery.MaxLimit);
}
