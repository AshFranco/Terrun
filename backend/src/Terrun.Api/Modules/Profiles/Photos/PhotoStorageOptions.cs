namespace Terrun.Api.Modules.Profiles.Photos;

// LLD §8: Cloudflare R2 (S3-compatible API, D-28). Without the four R2__* keys the photo endpoints answer 503 and the
// rest of the API works as usual. Any S3-compatible service works, which is how MinIO serves development and tests
public sealed class R2Options
{
    public const string SectionName = "R2";

    // https://<account>.r2.cloudflarestorage.com (no bucket in the host: requests use path style)
    public Uri? Endpoint { get; set; }

    public string? AccessKey { get; set; }

    public string? SecretKey { get; set; }

    public string? Bucket { get; set; }

    // Public address of the bucket (r2.dev or a custom domain, cached by Cloudflare); photoUrl = this + "/" + key
    public Uri? PublicBaseUrl { get; set; }

    // R2 signs with "auto"; MinIO and AWS expect a real region such as us-east-1
    public string Region { get; set; } = "auto";

    public bool IsConfigured =>
        Endpoint is not null
        && !string.IsNullOrWhiteSpace(AccessKey)
        && !string.IsNullOrWhiteSpace(SecretKey)
        && !string.IsNullOrWhiteSpace(Bucket)
        && PublicBaseUrl is not null;
}

// Technical limits of the profile photo, not game rules, so they live in configuration ("Photos")
public sealed class PhotoOptions
{
    public const string SectionName = "Photos";

    public long MaxBytes { get; set; } = 5 * 1024 * 1024;

    public int UploadUrlMinutes { get; set; } = 5;
}
