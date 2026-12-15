using System.Globalization;
using System.Net;
using Microsoft.Extensions.Options;
using Terrun.Domain.Errors;

namespace Terrun.Api.Modules.Profiles.Photos;

// LLD §8 (D-28): Cloudflare R2 through its S3-compatible API. The upload URL signs the content type and the exact size,
// so the bucket rejects any other file; reads and deletes from the API use short presigned URLs as well
public sealed class R2PhotoStorage(HttpClient http, IOptions<R2Options> options, TimeProvider clock) : IPhotoStorage
{
    private static readonly TimeSpan _serverRequestLifetime = TimeSpan.FromMinutes(1);

    private R2Options Settings => options.Value;

    private S3Credentials Credentials => new(Settings.AccessKey!, Settings.SecretKey!, Settings.Region);

    public PhotoUploadTarget CreateUploadUrl(string key, string contentType, long sizeBytes, TimeSpan lifetime)
    {
        var now = clock.GetUtcNow();
        var headers = new Dictionary<string, string>
        {
            ["Content-Type"] = contentType,
            ["Content-Length"] = sizeBytes.ToString(CultureInfo.InvariantCulture),
        };
        var url = S3RequestSigner.Presign(HttpMethod.Put, ObjectUri(key), headers, lifetime, now, Credentials);

        return new PhotoUploadTarget(url, now + lifetime);
    }

    public async Task<StoredPhoto?> FindAsync(string key, CancellationToken cancellationToken)
    {
        using var response = await SendAsync(HttpMethod.Head, key, cancellationToken);
        return response.StatusCode == HttpStatusCode.NotFound
            ? null
            : new StoredPhoto(response.Content.Headers.ContentLength ?? 0, response.Content.Headers.ContentType?.MediaType);
    }

    // Deleting a key that is not there succeeds too (S3 answers 204), so retrying is safe
    public async Task DeleteAsync(string key, CancellationToken cancellationToken)
    {
        using var _ = await SendAsync(HttpMethod.Delete, key, cancellationToken);
    }

    public Uri? PublicUrl(string key) => new($"{Settings.PublicBaseUrl!.AbsoluteUri.TrimEnd('/')}/{key}");

    // A bucket that rejects the keys (wrong R2__* values), answers with an error or does not answer is a problem of the
    // server, not of the request: 503 with a stable code instead of 500 (CTZ-105). 404 is a normal answer
    private async Task<HttpResponseMessage> SendAsync(HttpMethod method, string key, CancellationToken cancellationToken)
    {
        HttpResponseMessage response;
        try
        {
            using var request = new HttpRequestMessage(method, Presign(method, key));
            response = await http.SendAsync(request, cancellationToken);
        }
        catch (Exception exception) when (exception is HttpRequestException
            || (exception is TaskCanceledException && !cancellationToken.IsCancellationRequested))
        {
            throw new ServiceUnavailableException("Photo storage did not answer.", exception);
        }

        if (response.IsSuccessStatusCode || response.StatusCode == HttpStatusCode.NotFound)
        {
            return response;
        }

        var status = (int)response.StatusCode;
        response.Dispose();
        throw new ServiceUnavailableException($"Photo storage answered {status} to {method.Method}.");
    }

    private Uri Presign(HttpMethod method, string key) =>
        S3RequestSigner.Presign(method, ObjectUri(key), new Dictionary<string, string>(), _serverRequestLifetime, clock.GetUtcNow(), Credentials);

    // Path style (endpoint/bucket/key) works on R2 and on MinIO without DNS per bucket
    private Uri ObjectUri(string key) => new($"{Settings.Endpoint!.AbsoluteUri.TrimEnd('/')}/{Settings.Bucket}/{key}");
}

// Used while R2 is not configured (QA until the account exists): uploading answers 503, and a stored key cannot exist
public sealed class UnconfiguredPhotoStorage : IPhotoStorage
{
    public PhotoUploadTarget CreateUploadUrl(string key, string contentType, long sizeBytes, TimeSpan lifetime) => throw NotConfigured();

    public Task<StoredPhoto?> FindAsync(string key, CancellationToken cancellationToken) => throw NotConfigured();

    public Task DeleteAsync(string key, CancellationToken cancellationToken) => Task.CompletedTask;

    public Uri? PublicUrl(string key) => null;

    private static ServiceUnavailableException NotConfigured() => new("Photo storage is not configured.");
}
