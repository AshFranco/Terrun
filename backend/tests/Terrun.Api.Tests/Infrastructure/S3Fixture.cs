using DotNet.Testcontainers.Builders;
using DotNet.Testcontainers.Containers;
using Terrun.Api.Modules.Profiles.Photos;

namespace Terrun.Api.Tests.Infrastructure;

// CTZ-105: a real S3-compatible server that checks every signature, so the tests prove that a presigned URL works and
// that the bucket rejects a different type, size or an expired URL. Versity Gateway is small and signs like R2
public sealed class S3Fixture : IAsyncLifetime
{
    public const string AccessKey = "terrun-test";
    public const string SecretKey = "terrun-test-secret-0123456789";
    public const string Bucket = "photos";
    public const string Region = "us-east-1";
    public const string PublicBaseUrl = "https://photos.terrun.test";
    private const int _port = 7070;

    private readonly IContainer _container = new ContainerBuilder("versity/versitygw:v1.0.16")
        .WithEnvironment("ROOT_ACCESS_KEY", AccessKey)
        .WithEnvironment("ROOT_SECRET_KEY", SecretKey)
        .WithCommand("posix", "/tmp")
        .WithPortBinding(_port, true)
        .WithWaitStrategy(Wait.ForUnixContainer().UntilMessageIsLogged("listening"))
        .Build();

    public Uri Endpoint => new($"http://{_container.Hostname}:{_container.GetMappedPublicPort(_port)}");

    public S3Credentials Credentials => new(AccessKey, SecretKey, Region);

    // The settings that point the API to this server (same keys as R2__* in Render)
    public Dictionary<string, string?> Settings => new()
    {
        ["R2:Endpoint"] = Endpoint.AbsoluteUri,
        ["R2:AccessKey"] = AccessKey,
        ["R2:SecretKey"] = SecretKey,
        ["R2:Bucket"] = Bucket,
        ["R2:PublicBaseUrl"] = PublicBaseUrl,
        ["R2:Region"] = Region,
    };

    public Uri ObjectUri(string key) => new($"{Endpoint.AbsoluteUri.TrimEnd('/')}/{Bucket}/{key}");

    public Uri Presign(HttpMethod method, Uri uri, Dictionary<string, string>? headers = null, DateTimeOffset? now = null) =>
        S3RequestSigner.Presign(method, uri, headers ?? [], TimeSpan.FromMinutes(5), now ?? DateTimeOffset.UtcNow, Credentials);

    public async ValueTask InitializeAsync()
    {
        await _container.StartAsync();

        using var http = new HttpClient();
        var bucketUri = new Uri($"{Endpoint.AbsoluteUri.TrimEnd('/')}/{Bucket}");
        using var response = await http.PutAsync(Presign(HttpMethod.Put, bucketUri), content: null);
        response.EnsureSuccessStatusCode();
    }

    public async ValueTask DisposeAsync() => await _container.DisposeAsync();
}
