using System.IO.Compression;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Terrun.Api.Modules.Identity.Services;
using Terrun.Api.Tests.Persistence;
using Terrun.Domain.Clubs;
using Terrun.Domain.Identity;

namespace Terrun.Api.Tests.Identity;

// CTZ-76 (LLD §3.2, §4.5, §7.1): the runner changes their password, downloads their data and deletes their account
[Collection(MigratedDatabaseCollection.Name)]
public sealed class MyAccountTests(MigratedDatabaseFixture database) : IAsyncLifetime
{
    private const string _newPassword = "Otra-Clave-Larga-2027!";

    private AuthTestApp _app = null!;

    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    public ValueTask InitializeAsync()
    {
        _app = new AuthTestApp(database);
        return ValueTask.CompletedTask;
    }

    public ValueTask DisposeAsync() => _app.DisposeAsync();

    [Fact]
    public async Task ChangePassword_ClosesTheOldSessionsAndAnswersANewOne()
    {
        var runner = await RunnerAsync();

        var response = await SendAsync(HttpMethod.Put, "/api/v1/me/password", runner.Token, new { currentPassword = AuthTestApp.StrongPassword, newPassword = _newPassword });
        var session = await response.Content.ReadFromJsonAsync<JsonElement>(Ct);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await SendAsync(HttpMethod.Get, "/api/v1/me", runner.Token)).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await _app.RefreshAsync(runner.RefreshToken)).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await SendAsync(HttpMethod.Get, "/api/v1/me", session.GetProperty("accessToken").GetString()!)).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await _app.RefreshAsync(session.GetProperty("refreshToken").GetString()!)).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await _app.LoginAsync(runner.Email)).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await _app.LoginAsync(runner.Email, _newPassword)).StatusCode);
    }

    [Theory]
    [InlineData("Equivocada-2026!", _newPassword, "currentPassword")]
    [InlineData(AuthTestApp.StrongPassword, "corta", "newPassword")]
    [InlineData(AuthTestApp.StrongPassword, AuthTestApp.StrongPassword, "newPassword")]
    public async Task ChangePassword_Invalid_Returns400AndKeepsTheSession(string current, string next, string field)
    {
        var runner = await RunnerAsync();

        var response = await SendAsync(HttpMethod.Put, "/api/v1/me/password", runner.Token, new { currentPassword = current, newPassword = next });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.True((await response.Content.ReadFromJsonAsync<JsonElement>(Ct)).GetProperty("errors").TryGetProperty(field, out _));
        Assert.Equal(HttpStatusCode.OK, (await SendAsync(HttpMethod.Get, "/api/v1/me", runner.Token)).StatusCode);
    }

    // A Google account has no password: it cannot change it, and deletes with the handle alone
    [Fact]
    public async Task AccountWithoutPassword_CannotChangeItButCanBeDeleted()
    {
        var runner = await RunnerAsync();
        await _app.QueryAsync(db => db.Users.Where(u => u.Id == runner.Id).ExecuteUpdateAsync(s => s.SetProperty(u => u.PasswordHash, (string?)null), Ct));

        var change = await SendAsync(HttpMethod.Put, "/api/v1/me/password", runner.Token, new { currentPassword = AuthTestApp.StrongPassword, newPassword = _newPassword });
        var delete = await SendAsync(HttpMethod.Delete, "/api/v1/me", runner.Token, new { handle = $"@{runner.Handle}" });

        Assert.Equal(HttpStatusCode.UnprocessableEntity, change.StatusCode);
        Assert.Equal(HttpStatusCode.Accepted, delete.StatusCode);
    }

    [Fact]
    public async Task Delete_NeedsTheHandleAndThePassword()
    {
        var runner = await RunnerAsync();

        var wrongHandle = await SendAsync(HttpMethod.Delete, "/api/v1/me", runner.Token, new { handle = "otra", password = AuthTestApp.StrongPassword });
        var noPassword = await SendAsync(HttpMethod.Delete, "/api/v1/me", runner.Token, new { handle = runner.Handle });
        Assert.Equal(HttpStatusCode.BadRequest, wrongHandle.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, noPassword.StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await SendAsync(HttpMethod.Get, "/api/v1/me", runner.Token)).StatusCode);

        var deleted = await SendAsync(HttpMethod.Delete, "/api/v1/me", runner.Token, new { handle = runner.Handle, password = AuthTestApp.StrongPassword });

        Assert.Equal(HttpStatusCode.Accepted, deleted.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await SendAsync(HttpMethod.Get, "/api/v1/me", runner.Token)).StatusCode);
        Assert.Equal(UserStatus.Deleted, await _app.QueryAsync(db => db.Users.Where(u => u.Id == runner.Id).Select(u => u.Status).SingleAsync(Ct)));
    }

    [Fact]
    public async Task Export_HasTheDataAndOneGpxPerActivity_AndNoSecrets()
    {
        var runner = await RunnerAsync();
        var startedAt = new DateTimeOffset(_app.Clock.GetUtcNow().UtcDateTime, TimeSpan.Zero).AddHours(-30);
        var upload = await SendAsync(HttpMethod.Post, "/api/v1/activities", runner.Token, new
        {
            clientId = Guid.NewGuid(),
            type = "run",
            startedAt,
            endedAt = startedAt.AddSeconds(601),
            points = Enumerable.Range(0, 61).Select(i => new { seq = i, segment = 0, recordedAt = startedAt.AddSeconds(i * 10), lat = 10 + (i * 0.00027), lon = -60.0, accuracyM = 5 }),
        });
        Assert.Equal(HttpStatusCode.Accepted, upload.StatusCode);
        await SendAsync(HttpMethod.Post, "/api/v1/me/privacy-zones", runner.Token, new { name = "Casa", lat = 10.0, lon = -60.0, radiusM = 200 });

        var response = await SendAsync(HttpMethod.Get, "/api/v1/me/export", runner.Token);
        Assert.Equal("application/zip", response.Content.Headers.ContentType!.MediaType);
        await using var zip = new ZipArchive(await response.Content.ReadAsStreamAsync(Ct));
        using var reader = new StreamReader(await zip.GetEntry("datos.json")!.OpenAsync(Ct));
        var text = await reader.ReadToEndAsync(Ct);
        var data = JsonSerializer.Deserialize<JsonElement>(text);

        Assert.Single(zip.Entries, e => e.FullName.EndsWith(".gpx", StringComparison.Ordinal));
        Assert.Equal(runner.Email, data.GetProperty("account").GetProperty("email").GetString());
        Assert.Equal(runner.Handle, data.GetProperty("profile").GetProperty("handle").GetString());
        Assert.Equal(1, data.GetProperty("activities").GetArrayLength());
        Assert.Equal("Casa", data.GetProperty("privacyZones")[0].GetProperty("name").GetString());
        Assert.NotEqual(0, data.GetProperty("consents").GetArrayLength());
        Assert.DoesNotContain("passwordHash", text, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("token", text, StringComparison.OrdinalIgnoreCase);
    }

    private sealed record Runner(Guid Id, string Email, string Handle, string Token, string RefreshToken);

    private async Task<Runner> RunnerAsync()
    {
        var email = AuthTestApp.NewEmail();
        var session = await _app.RegisterOkAsync(email);
        var user = session.GetProperty("user");
        return new Runner(user.GetProperty("id").GetGuid(), email, user.GetProperty("handle").GetString()!,
            session.GetProperty("accessToken").GetString()!, session.GetProperty("refreshToken").GetString()!);
    }

    private Task<HttpResponseMessage> SendAsync(HttpMethod method, string path, string token, object? body = null)
    {
        var request = new HttpRequestMessage(method, path);
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        if (body is not null)
        {
            request.Content = JsonContent.Create(body);
        }

        return _app.Client.SendAsync(request, Ct);
    }
}
