using FluentValidation;
using Microsoft.Extensions.Options;
using Terrun.Api.Modules.Profiles.Contracts;
using Terrun.Api.Modules.Profiles.Photos;

namespace Terrun.Api.Modules.Profiles.Validators;

// CTZ-105: only these image types, each with the extension its key gets
internal static class PhotoRules
{
    public static readonly IReadOnlyDictionary<string, string> ExtensionByContentType = new Dictionary<string, string>
    {
        ["image/jpeg"] = "jpg",
        ["image/png"] = "png",
        ["image/webp"] = "webp",
    };

    public static bool IsAllowedContentType(string? contentType) =>
        contentType is not null && ExtensionByContentType.ContainsKey(contentType);
}

internal sealed class PhotoUploadUrlRequestValidator : AbstractValidator<PhotoUploadUrlRequest>
{
    public PhotoUploadUrlRequestValidator(IOptions<PhotoOptions> options)
    {
        RuleFor(r => r.ContentType)
            .Must(PhotoRules.IsAllowedContentType)
            .WithMessage("The photo must be image/jpeg, image/png or image/webp.");

        RuleFor(r => r.SizeBytes)
            .InclusiveBetween(1, options.Value.MaxBytes)
            .WithMessage($"The photo must weigh between 1 byte and {options.Value.MaxBytes} bytes.");
    }
}

internal sealed class SetPhotoRequestValidator : AbstractValidator<SetPhotoRequest>
{
    public SetPhotoRequestValidator() => RuleFor(r => r.Key).NotEmpty();
}
