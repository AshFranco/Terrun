using System.Globalization;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Terrun.Api.Modules.Profiles.Contracts;
using Terrun.Api.Modules.Profiles.Photos;
using Terrun.Api.Modules.Profiles.Validators;
using Terrun.Domain.Errors;
using Terrun.Infrastructure.Persistence;

namespace Terrun.Api.Modules.Profiles.Services;

// CTZ-105 (RF-07, D-32, D-50): the photo is a key of our own bucket, never an outside URL. The app uploads straight to
// the bucket with a signed URL and then confirms; only after checking the object in the bucket does the profile point
// to it. Each upload gets a new key, so a cached old photo never shows under the new one
public sealed partial class ProfilePhotoService(
    TerrunDbContext db,
    IPhotoStorage storage,
    IOptions<PhotoOptions> options,
    ProfileService profiles,
    ILogger<ProfilePhotoService> logger)
{
    public PhotoUploadUrlResponse CreateUploadUrl(Guid userId, PhotoUploadUrlRequest request)
    {
        var key = $"{KeyPrefix(userId)}{Guid.NewGuid():N}.{PhotoRules.ExtensionByContentType[request.ContentType]}";
        var target = storage.CreateUploadUrl(key, request.ContentType, request.SizeBytes, TimeSpan.FromMinutes(options.Value.UploadUrlMinutes));
        var headers = new Dictionary<string, string>
        {
            ["Content-Type"] = request.ContentType,
            ["Content-Length"] = request.SizeBytes.ToString(CultureInfo.InvariantCulture),
        };

        return new PhotoUploadUrlResponse(target.Url, HttpMethod.Put.Method, headers, key, target.ExpiresAt);
    }

    public async Task<MeResponse> SetAsync(Guid userId, SetPhotoRequest request, CancellationToken cancellationToken)
    {
        // A key of another runner, or anything that is not a key we hand out, is rejected before touching the bucket
        if (!IsOwnKey(userId, request.Key))
        {
            throw InvalidKey("The key does not belong to a photo upload of this account.");
        }

        var profile = await db.Profiles.SingleOrDefaultAsync(p => p.UserId == userId, cancellationToken)
            ?? throw new NotFoundException("The account has no profile.");
        if (profile.PhotoUrl == request.Key)
        {
            return await profiles.GetMeAsync(userId, cancellationToken);
        }

        var stored = await storage.FindAsync(request.Key, cancellationToken) ?? throw InvalidKey("Nothing was uploaded under this key.");
        if (stored.SizeBytes > options.Value.MaxBytes || !PhotoRules.IsAllowedContentType(stored.ContentType))
        {
            await storage.DeleteAsync(request.Key, cancellationToken);
            throw InvalidKey("The uploaded file is not an allowed photo.");
        }

        var previousKey = profile.PhotoUrl;
        profile.PhotoUrl = request.Key;
        await db.SaveChangesAsync(cancellationToken);
        await DeleteQuietlyAsync(previousKey, cancellationToken);

        return await profiles.GetMeAsync(userId, cancellationToken);
    }

    public async Task RemoveAsync(Guid userId, CancellationToken cancellationToken)
    {
        var profile = await db.Profiles.SingleOrDefaultAsync(p => p.UserId == userId, cancellationToken)
            ?? throw new NotFoundException("The account has no profile.");
        var previousKey = profile.PhotoUrl;
        if (previousKey is null)
        {
            return;
        }

        profile.PhotoUrl = null;
        await db.SaveChangesAsync(cancellationToken);
        await DeleteQuietlyAsync(previousKey, cancellationToken);
    }

    public static string KeyPrefix(Guid userId) => $"profiles/{userId:N}/";

    private static bool IsOwnKey(Guid userId, string key)
    {
        var prefix = KeyPrefix(userId);
        if (!key.StartsWith(prefix, StringComparison.Ordinal))
        {
            return false;
        }

        var name = key[prefix.Length..].Split('.');
        return name.Length == 2
            && Guid.TryParseExact(name[0], "N", out _)
            && PhotoRules.ExtensionByContentType.Values.Contains(name[1]);
    }

    // The profile already points to the new photo: failing to delete the old file must not fail the request. The
    // leftover costs a few KB and the next change of photo does not depend on it
    private async Task DeleteQuietlyAsync(string? key, CancellationToken cancellationToken)
    {
        if (key is null)
        {
            return;
        }

        try
        {
            await storage.DeleteAsync(key, cancellationToken);
        }
        catch (ServiceUnavailableException exception)
        {
            LogDeleteFailed(logger, exception);
        }
    }

    private static FieldValidationException InvalidKey(string message) => new("key", message);

    [LoggerMessage(Level = LogLevel.Warning, Message = "The previous profile photo could not be deleted from the bucket")]
    private static partial void LogDeleteFailed(ILogger logger, Exception exception);
}
