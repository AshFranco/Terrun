namespace Terrun.Api.Modules.Profiles.Photos;

// The bucket of profile photos (CTZ-105). The app uploads straight to the bucket with a signed URL; the API never
// receives the image bytes
public interface IPhotoStorage
{
    PhotoUploadTarget CreateUploadUrl(string key, string contentType, long sizeBytes, TimeSpan lifetime);

    // What the bucket holds under the key, or null when nothing was uploaded there
    Task<StoredPhoto?> FindAsync(string key, CancellationToken cancellationToken);

    Task DeleteAsync(string key, CancellationToken cancellationToken);

    Uri? PublicUrl(string key);
}

public sealed record PhotoUploadTarget(Uri Url, DateTimeOffset ExpiresAt);

public sealed record StoredPhoto(long SizeBytes, string? ContentType);
