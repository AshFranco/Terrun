using FluentValidation;
using Terrun.Api.Modules.Notifications.Contracts;

namespace Terrun.Api.Modules.Notifications.Validators;

internal sealed class RegisterDeviceRequestValidator : AbstractValidator<RegisterDeviceRequest>
{
    public const int MaxTokenLength = 200;

    public RegisterDeviceRequestValidator()
    {
        RuleFor(r => r.ExpoToken)
            .NotEmpty()
            .MaximumLength(MaxTokenLength)
            .Matches(@"^(ExponentPushToken|ExpoPushToken)\[[^\]]+\]$")
            .WithMessage("expoToken must be an Expo push token, like ExponentPushToken[xxxx].");
        RuleFor(r => r.Platform).IsInEnum();
    }
}

internal sealed class NotificationListQueryValidator : AbstractValidator<NotificationListQuery>
{
    public NotificationListQueryValidator()
    {
        RuleFor(q => q.Limit).InclusiveBetween(1, NotificationListQuery.MaxLimit);
        RuleFor(q => q.Cursor).Must(cursor => cursor is null || NotificationCursor.TryParse(cursor, out _)).WithMessage("The cursor is not valid.");
    }
}
