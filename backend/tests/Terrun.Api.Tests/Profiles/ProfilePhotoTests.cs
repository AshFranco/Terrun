using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Microsoft.Extensions.DependencyInjection;
using Terrun.Api.Modules.Profiles.Photos;
using Terrun.Api.Tests.Identity;
using Terrun.Api.Tests.Infrastructure;
using Terrun.Api.Tests.Persistence;

namespace Terrun.Api.Tests.Profiles;

// CTZ-105 (RF-07, D-32, D-50): profile photo through a signed upload URL, against a real S3-compatible server
[Collection(MigratedDatabaseCollection.Name)]
public sealed class ProfilePhotoTests(MigratedDatabaseFixture database, S3Fixture s3) : IAsyncLifetime, IClassFixture<S3Fixture>
{
    private static readonly byte[] _jpeg = [0xFF, 0xD8, 0xFF, 0xE0, 1, 2, 3, 4, 5, 6, 0xFF, 0xD9];
    private static readonly HttpClient _bucket = new();
    private AuthTestApp _app = null!;

    public ValueTask InitializeAsync()
    {
        _app = new AuthTestApp(database, settings: s3.Settings);
        return ValueTask.CompletedTask;
    }

    public ValueTask DisposeAsync() => _app.DisposeAsync();

    [Fact]
    public async Task UploadUrl_ThenUploadAndConfirm_GetMeReturnsThePublicPhotoUrl()
    {
        var token = await RegisterAsync();
        var userId = await UserIdAsync(token);

        var target = await UploadUrlAsync(token, "image/jpeg", _jpeg.Length);
        var key = target.GetProperty("key").GetString()!;
        Assert.Equal("PUT", target.GetProperty("method").GetString());
        Assert.Matches($"^profiles/{userId:N}/[0-9a-f]{{32}}\\.jpg$", key);
        Assert.Equal("image/jpeg", target.GetProperty("headers").GetProperty("Content-Type").GetString());
        Assert.Equal(_jpeg.Length.ToString(System.Globalization.CultureInfo.InvariantCulture), target.GetProperty("headers").GetProperty("Content-Length").GetString());
        Assert.Equal(_app.Clock.GetUtcNow().AddMinutes(5), target.GetProperty("expiresAt").GetDateTimeOffset());
        Assert.Contains("X-Amz-Expires=300", target.GetProperty("uploadUrl").GetString(), StringComparison.Ordinal);

        var upload = await UploadAsync(target, _jpeg, "image/jpeg");
        Assert.Equal(HttpStatusCode.OK, upload.StatusCode);

        var confirm = await SendAsync(HttpMethod.Put, "/api/v1/me/photo", token, new { key });
        Assert.Equal(HttpStatusCode.OK, confirm.StatusCode);
        var expectedUrl = $"{S3Fixture.PublicBaseUrl}/{key}";
        Assert.Equal(expectedUrl, (await confirm.Content.ReadFromJsonAsync<JsonElement>(AuthTestApp.Ct)).GetProperty("profile").GetProperty("photoUrl").GetString());
        Assert.Equal(expectedUrl, (await MeAsync(token)).GetProperty("profile").GetProperty("photoUrl").GetString());
        Assert.Equal(key, await _app.QueryAsync(db => Task.FromResult(db.Profiles.Single(p => p.UserId == userId).PhotoUrl)));
    }

    [Fact]
    public async Task UploadUrl_BodyOfAnotherSize_IsRejectedByTheBucket()
    {
        var token = await RegisterAsync();
        var target = await UploadUrlAsync(token, "image/jpeg", _jpeg.Length);

        var upload = await UploadAsync(target, [.. _jpeg, 0, 0, 0], "image/jpeg");

        Assert.Equal(HttpStatusCode.Forbidden, upload.StatusCode);
        Assert.Null(await FindAsync(target.GetProperty("key").GetString()!));
    }

    [Fact]
    public async Task UploadUrl_AnotherContentType_IsRejectedByTheBucket()
    {
        var token = await RegisterAsync();
        var target = await UploadUrlAsync(token, "image/jpeg", _jpeg.Length);

        var upload = await UploadAsync(target, _jpeg, "image/png");

        Assert.Equal(HttpStatusCode.Forbidden, upload.StatusCode);
    }

    [Fact]
    public async Task UploadUrl_AnotherKey_IsRejectedByTheBucket()
    {
        var token = await RegisterAsync();
        var target = await UploadUrlAsync(token, "image/jpeg", _jpeg.Length);
        var url = target.GetProperty("uploadUrl").GetString()!;
        var otherKeyUrl = url.Replace(target.GetProperty("key").GetString()!, $"profiles/{Guid.NewGuid():N}/{Guid.NewGuid():N}.jpg", StringComparison.Ordinal);

        using var content = new ByteArrayContent(_jpeg);
        content.Headers.ContentType = new MediaTypeHeaderValue("image/jpeg");
        var upload = await _bucket.PutAsync(otherKeyUrl, content, AuthTestApp.Ct);

        Assert.Equal(HttpStatusCode.Forbidden, upload.StatusCode);
    }

    // The URL lives minutes: one signed 10 minutes ago with the same 5-minute lifetime no longer works
    [Fact]
    public async Task UploadUrl_Expired_IsRejectedByTheBucket()
    {
        var key = $"profiles/{Guid.NewGuid():N}/{Guid.NewGuid():N}.jpg";
        var headers = new Dictionary<string, string> { ["Content-Type"] = "image/jpeg", ["Content-Length"] = _jpeg.Length.ToString(System.Globalization.CultureInfo.InvariantCulture) };
        var expired = s3.Presign(HttpMethod.Put, s3.ObjectUri(key), headers, DateTimeOffset.UtcNow.AddMinutes(-10));
        var fresh = s3.Presign(HttpMethod.Put, s3.ObjectUri(key), headers);

        Assert.Equal(HttpStatusCode.Forbidden, (await PutRawAsync(expired, _jpeg, "image/jpeg")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await PutRawAsync(fresh, _jpeg, "image/jpeg")).StatusCode);
    }

    [Theory]
    [InlineData("image/gif", 100)]
    [InlineData("application/pdf", 100)]
    [InlineData("image/jpeg", 0)]
    [InlineData("image/jpeg", 5 * 1024 * 1024 + 1)]
    public async Task UploadUrl_TypeOrSizeNotAllowed_Returns400(string contentType, long sizeBytes)
    {
        var token = await RegisterAsync();

        var response = await SendAsync(HttpMethod.Post, "/api/v1/me/photo/upload-url", token, new { contentType, sizeBytes });

        await AssertValidationErrorAsync(response);
    }

    [Theory]
    [InlineData("image/png", "png")]
    [InlineData("image/webp", "webp")]
    public async Task UploadUrl_OtherAllowedTypes_GetTheirExtension(string contentType, string extension)
    {
        var token = await RegisterAsync();

        var target = await UploadUrlAsync(token, contentType, 100);

        Assert.EndsWith($".{extension}", target.GetProperty("key").GetString(), StringComparison.Ordinal);
    }

    [Fact]
    public async Task SetPhoto_KeyOfAnotherRunner_Returns400AndKeepsThePhoto()
    {
        var owner = await RegisterAsync();
        var ownerTarget = await UploadUrlAsync(owner, "image/jpeg", _jpeg.Length);
        await UploadAsync(ownerTarget, _jpeg, "image/jpeg");
        var intruder = await RegisterAsync();

        var response = await SendAsync(HttpMethod.Put, "/api/v1/me/photo", intruder, new { key = ownerTarget.GetProperty("key").GetString() });

        await AssertValidationErrorAsync(response);
        Assert.Equal(JsonValueKind.Null, (await MeAsync(intruder)).GetProperty("profile").GetProperty("photoUrl").ValueKind);
    }

    [Theory]
    [InlineData("https://tracker.example/pixel.png")]
    [InlineData("../../secrets.jpg")]
    [InlineData("")]
    public async Task SetPhoto_NotOneOfOurKeys_Returns400(string key)
    {
        var token = await RegisterAsync();

        var response = await SendAsync(HttpMethod.Put, "/api/v1/me/photo", token, new { key });

        await AssertValidationErrorAsync(response);
    }

    [Fact]
    public async Task SetPhoto_NothingUploaded_Returns400()
    {
        var token = await RegisterAsync();
        var target = await UploadUrlAsync(token, "image/jpeg", _jpeg.Length);

        var response = await SendAsync(HttpMethod.Put, "/api/v1/me/photo", token, new { key = target.GetProperty("key").GetString() });

        await AssertValidationErrorAsync(response);
    }

    // Defence in depth: a file under the runner's prefix that is not an allowed image (uploaded by other means) is
    // rejected and removed from the bucket
    [Fact]
    public async Task SetPhoto_StoredFileIsNotAnImage_Returns400AndDeletesIt()
    {
        var token = await RegisterAsync();
        var key = $"profiles/{await UserIdAsync(token):N}/{Guid.NewGuid():N}.jpg";
        var text = Encoding.UTF8.GetBytes("not an image");
        var headers = new Dictionary<string, string> { ["Content-Type"] = "text/plain", ["Content-Length"] = text.Length.ToString(System.Globalization.CultureInfo.InvariantCulture) };
        (await PutRawAsync(s3.Presign(HttpMethod.Put, s3.ObjectUri(key), headers), text, "text/plain")).EnsureSuccessStatusCode();

        var response = await SendAsync(HttpMethod.Put, "/api/v1/me/photo", token, new { key });

        await AssertValidationErrorAsync(response);
        Assert.Null(await FindAsync(key));
    }

    [Fact]
    public async Task SetPhoto_NewPhoto_ReplacesItAndDeletesThePreviousFile()
    {
        var token = await RegisterAsync();
        var first = await UploadAndConfirmAsync(token);

        var second = await UploadAndConfirmAsync(token);

        Assert.NotEqual(first, second);
        Assert.Null(await FindAsync(first));
        Assert.NotNull(await FindAsync(second));
        Assert.Equal($"{S3Fixture.PublicBaseUrl}/{second}", (await MeAsync(token)).GetProperty("profile").GetProperty("photoUrl").GetString());
    }

    [Fact]
    public async Task SetPhoto_SameKeyTwice_KeepsThePhoto()
    {
        var token = await RegisterAsync();
        var key = await UploadAndConfirmAsync(token);

        var again = await SendAsync(HttpMethod.Put, "/api/v1/me/photo", token, new { key });

        Assert.Equal(HttpStatusCode.OK, again.StatusCode);
        Assert.NotNull(await FindAsync(key));
    }

    [Fact]
    public async Task DeletePhoto_RemovesItFromTheProfileAndTheBucket()
    {
        var token = await RegisterAsync();
        var key = await UploadAndConfirmAsync(token);

        var response = await SendAsync(HttpMethod.Delete, "/api/v1/me/photo", token);

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        Assert.Equal(JsonValueKind.Null, (await MeAsync(token)).GetProperty("profile").GetProperty("photoUrl").ValueKind);
        Assert.Null(await FindAsync(key));
        Assert.Equal(HttpStatusCode.NoContent, (await SendAsync(HttpMethod.Delete, "/api/v1/me/photo", token)).StatusCode);
    }

    [Fact]
    public async Task PatchProfile_PhotoUrlInBody_StillIgnoredAfterAPhotoExists()
    {
        var token = await RegisterAsync();
        var key = await UploadAndConfirmAsync(token);

        await SendAsync(HttpMethod.Patch, "/api/v1/me/profile", token, new { photoUrl = "https://tracker.example/pixel.png" });

        Assert.Equal($"{S3Fixture.PublicBaseUrl}/{key}", (await MeAsync(token)).GetProperty("profile").GetProperty("photoUrl").GetString());
    }

    [Fact]
    public async Task PhotoEndpoints_WithoutToken_Return401()
    {
        var response = await _app.Client.PostAsJsonAsync("/api/v1/me/photo/upload-url", new { contentType = "image/jpeg", sizeBytes = 10 }, AuthTestApp.Ct);

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await _app.Client.DeleteAsync("/api/v1/me/photo", AuthTestApp.Ct)).StatusCode);
    }

    // QA until the R2 account exists: the rest of the API works and the photo answers 503 with a stable code
    [Fact]
    public async Task UploadUrl_StorageNotConfigured_Returns503()
    {
        await using var app = new AuthTestApp(database);
        var register = await app.RegisterAsync(AuthTestApp.NewEmail());
        var token = (await register.Content.ReadFromJsonAsync<JsonElement>(AuthTestApp.Ct)).GetProperty("accessToken").GetString()!;
        using var request = new HttpRequestMessage(HttpMethod.Post, "/api/v1/me/photo/upload-url")
        {
            Content = JsonContent.Create(new { contentType = "image/jpeg", sizeBytes = 10 }),
        };
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);

        var response = await app.Client.SendAsync(request, AuthTestApp.Ct);

        Assert.Equal(HttpStatusCode.ServiceUnavailable, response.StatusCode);
        Assert.Equal("SERVICE_UNAVAILABLE", (await response.Content.ReadFromJsonAsync<JsonElement>(AuthTestApp.Ct)).GetProperty("code").GetString());
    }

    // The bucket rejects the keys (wrong R2__* in Render) or does not answer: a server problem, 503 and not 500
    [Theory]
    [InlineData("R2:SecretKey", "wrong-secret")]
    [InlineData("R2:Endpoint", "http://127.0.0.1:1")]
    public async Task SetPhoto_StorageRejectsOrDoesNotAnswer_Returns503(string setting, string value)
    {
        var settings = s3.Settings;
        settings[setting] = value;
        await using var app = new AuthTestApp(database, settings: settings);
        var register = await app.RegisterAsync(AuthTestApp.NewEmail());
        var token = (await register.Content.ReadFromJsonAsync<JsonElement>(AuthTestApp.Ct)).GetProperty("accessToken").GetString()!;
        using var me = new HttpRequestMessage(HttpMethod.Get, "/api/v1/me");
        me.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        var userId = (await (await app.Client.SendAsync(me, AuthTestApp.Ct)).Content.ReadFromJsonAsync<JsonElement>(AuthTestApp.Ct)).GetProperty("user").GetProperty("id").GetGuid();
        using var request = new HttpRequestMessage(HttpMethod.Put, "/api/v1/me/photo")
        {
            Content = JsonContent.Create(new { key = $"profiles/{userId:N}/{Guid.NewGuid():N}.jpg" }),
        };
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);

        var response = await app.Client.SendAsync(request, AuthTestApp.Ct);

        Assert.Equal(HttpStatusCode.ServiceUnavailable, response.StatusCode);
        Assert.Equal("SERVICE_UNAVAILABLE", (await response.Content.ReadFromJsonAsync<JsonElement>(AuthTestApp.Ct)).GetProperty("code").GetString());
    }

    // Removing the photo does not depend on the bucket: the profile is cleared even if the old file cannot be deleted
    [Fact]
    public async Task DeletePhoto_StorageRejects_StillClearsTheProfile()
    {
        var token = await RegisterAsync();
        var key = await UploadAndConfirmAsync(token);
        var settings = s3.Settings;
        settings["R2:SecretKey"] = "wrong-secret";
        await using var brokenStorage = new AuthTestApp(database, settings: settings);
        using var request = new HttpRequestMessage(HttpMethod.Delete, "/api/v1/me/photo");
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);

        var response = await brokenStorage.Client.SendAsync(request, AuthTestApp.Ct);

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        Assert.Equal(JsonValueKind.Null, (await MeAsync(token)).GetProperty("profile").GetProperty("photoUrl").ValueKind);
        Assert.NotNull(await FindAsync(key));
    }

    private async Task<string> UploadAndConfirmAsync(string token)
    {
        var target = await UploadUrlAsync(token, "image/jpeg", _jpeg.Length);
        (await UploadAsync(target, _jpeg, "image/jpeg")).EnsureSuccessStatusCode();
        var key = target.GetProperty("key").GetString()!;
        (await SendAsync(HttpMethod.Put, "/api/v1/me/photo", token, new { key })).EnsureSuccessStatusCode();
        return key;
    }

    private async Task<JsonElement> UploadUrlAsync(string token, string contentType, long sizeBytes)
    {
        var response = await SendAsync(HttpMethod.Post, "/api/v1/me/photo/upload-url", token, new { contentType, sizeBytes });
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return await response.Content.ReadFromJsonAsync<JsonElement>(AuthTestApp.Ct);
    }

    // What the app does: PUT to the signed URL with the image as the body
    private static Task<HttpResponseMessage> UploadAsync(JsonElement target, byte[] body, string contentType) =>
        PutRawAsync(new Uri(target.GetProperty("uploadUrl").GetString()!), body, contentType);

    private static async Task<HttpResponseMessage> PutRawAsync(Uri url, byte[] body, string contentType)
    {
        using var content = new ByteArrayContent(body);
        content.Headers.ContentType = new MediaTypeHeaderValue(contentType);
        return await _bucket.PutAsync(url, content, AuthTestApp.Ct);
    }

    private async Task<StoredPhoto?> FindAsync(string key)
    {
        await using var scope = _app.Services.CreateAsyncScope();
        return await scope.ServiceProvider.GetRequiredService<IPhotoStorage>().FindAsync(key, AuthTestApp.Ct);
    }

    private async Task<string> RegisterAsync()
    {
        var response = await _app.RegisterAsync(AuthTestApp.NewEmail());
        response.EnsureSuccessStatusCode();
        return (await response.Content.ReadFromJsonAsync<JsonElement>(AuthTestApp.Ct)).GetProperty("accessToken").GetString()!;
    }

    private async Task<Guid> UserIdAsync(string token) => (await MeAsync(token)).GetProperty("user").GetProperty("id").GetGuid();

    private async Task<JsonElement> MeAsync(string token)
    {
        var response = await SendAsync(HttpMethod.Get, "/api/v1/me", token);
        return await response.Content.ReadFromJsonAsync<JsonElement>(AuthTestApp.Ct);
    }

    private static async Task AssertValidationErrorAsync(HttpResponseMessage response)
    {
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal("VALIDATION_ERROR", (await response.Content.ReadFromJsonAsync<JsonElement>(AuthTestApp.Ct)).GetProperty("code").GetString());
    }

    private Task<HttpResponseMessage> SendAsync(HttpMethod method, string path, string token, object? body = null)
    {
        var request = new HttpRequestMessage(method, path);
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        if (body is not null)
        {
            request.Content = JsonContent.Create(body);
        }

        return _app.Client.SendAsync(request, AuthTestApp.Ct);
    }
}
