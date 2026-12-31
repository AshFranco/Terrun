using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Terrun.Api.Modules.Platform.Services;
using Terrun.Api.Tests.Identity;
using Terrun.Api.Tests.Persistence;
using Terrun.Domain.Identity;
using Terrun.Infrastructure.Persistence;

namespace Terrun.Api.Tests.Platform;

// LLD §3.3 (M13, D-76): an admin reads and changes the parameters of the game. The tests of the database run one after
// another, so a test may change a parameter as long as it puts it back
[Collection(MigratedDatabaseCollection.Name)]
public sealed class AdminSettingsTests(MigratedDatabaseFixture database) : IAsyncLifetime
{
    private const string _url = "/api/v1/admin/settings";

    private AuthTestApp _app = null!;
    private (Guid Id, string Token) _admin;

    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    public async ValueTask InitializeAsync()
    {
        _app = new AuthTestApp(database);
        _admin = await AccountAsync(UserRole.Admin);
    }

    public ValueTask DisposeAsync() => _app.DisposeAsync();

    [Fact]
    public async Task List_ReturnsEveryParameterWithItsValue()
    {
        var response = await SendAsync(HttpMethod.Get, _url, _admin.Token);
        var settings = (await response.Content.ReadFromJsonAsync<JsonElement>(Ct)).EnumerateArray().ToList();
        var curve = settings.Single(s => s.GetProperty("key").GetString() == SystemSettingsReader.XpLevelCurve);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(await _app.QueryAsync(db => db.SystemSettings.CountAsync(Ct)), settings.Count);
        Assert.Equal(settings.Select(s => s.GetProperty("key").GetString()).Order(StringComparer.Ordinal), settings.Select(s => s.GetProperty("key").GetString()));
        Assert.Equal(JsonValueKind.Object, curve.GetProperty("value").ValueKind);
        Assert.True(curve.GetProperty("isPublic").GetBoolean());
    }

    // The game reads the new value at once (no cache), and the audit keeps who changed it and from what
    [Fact]
    public async Task Update_ChangesTheValueTheGameReadsAndAuditsIt()
    {
        try
        {
            var response = await PutAsync(SystemSettingsReader.CaloriesDefaultWeightKg, 72);
            var body = await response.Content.ReadFromJsonAsync<JsonElement>(Ct);
            var read = await ReadAsync<int>(SystemSettingsReader.CaloriesDefaultWeightKg);
            var audit = await _app.QueryAsync(db => db.AuditLogs.AsNoTracking()
                .SingleAsync(a => a.Action == AuditTrail.SettingChanged && a.UserId == _admin.Id, Ct));

            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
            Assert.Equal((72, _admin.Id), (body.GetProperty("value").GetInt32(), body.GetProperty("updatedBy").GetGuid()));
            Assert.Equal(72, read);
            Assert.Equal(SystemSettingsReader.CaloriesDefaultWeightKg, audit.EntityId);
            Assert.Equal(70, JsonDocument.Parse(audit.Data!).RootElement.GetProperty("previous").GetInt32());
        }
        finally
        {
            await PutAsync(SystemSettingsReader.CaloriesDefaultWeightKg, 70);
        }
    }

    // A decimal parameter takes decimals and an object keeps its fields
    [Fact]
    public async Task Update_DecimalAndObjectParameters_KeepTheirShape()
    {
        try
        {
            Assert.Equal(HttpStatusCode.OK, (await PutAsync(SystemSettingsReader.ActivityAutoPauseSpeedMps, 0.6)).StatusCode);
            Assert.Equal(HttpStatusCode.OK, (await PutAsync(SystemSettingsReader.XpLevelCurve, new { @base = 120, exponent = 1.4 })).StatusCode);
            Assert.Equal(0.6, await ReadAsync<double>(SystemSettingsReader.ActivityAutoPauseSpeedMps));
        }
        finally
        {
            await PutAsync(SystemSettingsReader.ActivityAutoPauseSpeedMps, 0.5);
            await PutAsync(SystemSettingsReader.XpLevelCurve, new { @base = 100, exponent = 1.5 });
        }
    }

    // 0 turns the smoothing off, and from 0 it must be possible to go back to a decimal
    [Fact]
    public async Task Update_DistanceSmoothing_TakesZeroAndDecimals()
    {
        try
        {
            foreach (var value in new[] { 0.3, 0, 0.1 })
            {
                Assert.Equal(HttpStatusCode.OK, (await PutAsync(SystemSettingsReader.ActivityDistanceSmoothing, value)).StatusCode);
                Assert.Equal(value, await ReadAsync<double>(SystemSettingsReader.ActivityDistanceSmoothing));
            }
        }
        finally
        {
            // As the seed writes it: MigrationTests reads the same database
            await SendAsync(HttpMethod.Put, $"{_url}/{SystemSettingsReader.ActivityDistanceSmoothing}", _admin.Token, "{\"value\":0.0}");
        }
    }

    [Theory]
    [InlineData("activity.distance_smoothing_m2s3", "-0.1", "activity.distance_smoothing_m2s3 must be a number, 0 or more.")]
    [InlineData("xp.steal", "\"40\"", "xp.steal must be a number.")]
    [InlineData("xp.steal", "0", "xp.steal must be greater than 0.")]
    [InlineData("xp.steal", "-5", "xp.steal must be greater than 0.")]
    [InlineData("xp.steal", "40.5", "xp.steal must be a whole number.")]
    [InlineData("xp.level_curve", "{\"base\":100}", "xp.level_curve must have exactly the fields base, exponent.")]
    [InlineData("xp.level_curve", "{\"base\":0,\"exponent\":1.5}", "xp.level_curve.base must be greater than 0.")]
    [InlineData("territory.zone_resolution", "10", "territory.zone_resolution cannot change: every zone already stored is a cell of this resolution.")]
    [InlineData("territory.conquest_threshold", "8", "territory.conquest_threshold cannot be more than the 7 sub-cells of a zone.")]
    public async Task Update_InvalidValue_Returns400AndKeepsTheOldOne(string key, string json, string message)
    {
        var before = await _app.QueryAsync(db => db.SystemSettings.AsNoTracking().SingleAsync(s => s.Key == key, Ct));

        var response = await SendAsync(HttpMethod.Put, $"{_url}/{key}", _admin.Token, $"{{\"value\":{json}}}");
        var errors = (await response.Content.ReadFromJsonAsync<JsonElement>(Ct)).GetProperty("errors").GetProperty("value");

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal(message, errors[0].GetString());
        Assert.Equal(before.Value, await _app.QueryAsync(db => db.SystemSettings.AsNoTracking().Where(s => s.Key == key).Select(s => s.Value).SingleAsync(Ct)));
    }

    [Fact]
    public async Task Update_UnknownKey_Returns404()
    {
        var response = await PutAsync("game.unknown", 1);

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task Settings_ARunnerOrNoSession_IsRefused()
    {
        var runner = await AccountAsync(UserRole.Runner);

        Assert.Equal(HttpStatusCode.Forbidden, (await SendAsync(HttpMethod.Get, _url, runner.Token)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await SendAsync(HttpMethod.Put, $"{_url}/xp.steal", runner.Token, "{\"value\":45}")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await SendAsync(HttpMethod.Get, _url, null)).StatusCode);
    }

    private Task<HttpResponseMessage> PutAsync(string key, object value) =>
        SendAsync(HttpMethod.Put, $"{_url}/{key}", _admin.Token, JsonSerializer.Serialize(new { value }));

    private async Task<T> ReadAsync<T>(string key)
    {
        await using var scope = _app.Services.CreateAsyncScope();
        return await scope.ServiceProvider.GetRequiredService<SystemSettingsReader>().GetAsync<T>(key, Ct);
    }

    private async Task<HttpResponseMessage> SendAsync(HttpMethod method, string url, string? token, string? json = null)
    {
        var request = new HttpRequestMessage(method, url);
        if (json is not null)
        {
            request.Content = new StringContent(json, System.Text.Encoding.UTF8, "application/json");
        }

        if (token is not null)
        {
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        }

        return await _app.Client.SendAsync(request, Ct);
    }

    private async Task<(Guid Id, string Token)> AccountAsync(UserRole role)
    {
        var email = AuthTestApp.NewEmail();
        var registered = await _app.RegisterOkAsync(email);
        var userId = registered.GetProperty("user").GetProperty("id").GetGuid();
        await _app.QueryAsync(db => db.Users.Where(u => u.Id == userId).ExecuteUpdateAsync(set => set.SetProperty(u => u.Role, role), Ct));
        var login = await _app.LoginAsync(email);
        Assert.Equal(HttpStatusCode.OK, login.StatusCode);
        return (userId, (await login.Content.ReadFromJsonAsync<JsonElement>(Ct)).GetProperty("accessToken").GetString()!);
    }
}
