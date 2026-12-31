using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using System.Xml.Linq;
using Microsoft.EntityFrameworkCore;
using Terrun.Api.Tests.Identity;
using Terrun.Api.Tests.Persistence;
using Terrun.Domain.Activities;

namespace Terrun.Api.Tests.Activities;

// CTZ-75 (LLD §3.2, §7.2, MT-16): personal records, shoes, privacy zones and GPX, with the production pipeline
[Collection(MigratedDatabaseCollection.Name)]
public sealed class RunnerToolsTests(MigratedDatabaseFixture database) : IAsyncLifetime
{
    private const double _earthRadiusM = 6_371_008.8;

    private AuthTestApp _app = null!;

    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    public ValueTask InitializeAsync()
    {
        _app = new AuthTestApp(database);
        return ValueTask.CompletedTask;
    }

    public ValueTask DisposeAsync() => _app.DisposeAsync();

    // 5.4 km at 3 m/s and then 3 km at 4 m/s: the second one takes the kilometer and leaves the rest
    [Fact]
    [Trait("Case", "MT-16")]
    public async Task PersonalRecords_AfterTwoRuns_KeepTheBestOfEach()
    {
        var runner = await RunnerAsync();
        var slow = await UploadProcessedAsync(runner, hoursAgo: 50);
        var fast = await UploadProcessedAsync(runner, hoursAgo: 40, speedMps: 4, points: 76);

        var records = await RecordsAsync(runner);

        Assert.Equal(["km1", "km5", "longest"], records.Keys.Order());
        Assert.Equal(fast, records["km1"].GetProperty("activityId").GetGuid());
        Assert.Equal(250, records["km1"].GetProperty("durationS").GetDouble(), 0.05);
        Assert.Equal(slow, records["km5"].GetProperty("activityId").GetGuid());
        Assert.Equal(5000 / 3.0, records["km5"].GetProperty("durationS").GetDouble(), 0.05);
        Assert.Equal(5400, records["longest"].GetProperty("distanceM").GetDouble(), 0.05);
        Assert.Equal(JsonValueKind.Null, records["longest"].GetProperty("durationS").ValueKind);
    }

    [Fact]
    public async Task PersonalRecords_DeletingTheActivityThatHeldThem_GoBackToTheNextBest()
    {
        var runner = await RunnerAsync();
        var slow = await UploadProcessedAsync(runner, hoursAgo: 50, points: 101);
        var fast = await UploadProcessedAsync(runner, hoursAgo: 40, speedMps: 4, points: 151);

        await SendOkAsync(runner, HttpMethod.Delete, $"/api/v1/activities/{fast}", HttpStatusCode.NoContent);
        var records = await RecordsAsync(runner);

        Assert.Equal(["km1", "longest"], records.Keys.Order());
        Assert.All(records.Values, r => Assert.Equal(slow, r.GetProperty("activityId").GetGuid()));
    }

    // An activity in review sets no record, and one from before records existed is found with the next run
    [Fact]
    public async Task PersonalRecords_InReviewAndOlderActivities_FollowTheProcessedOnes()
    {
        var runner = await RunnerAsync();
        await UploadProcessedAsync(runner, hoursAgo: 60, speedMps: 1000.0 / 146, intervalS: 5, points: 241);
        Assert.Empty(await RecordsAsync(runner));

        var old = await UploadProcessedAsync(runner, hoursAgo: 50, speedMps: 4, points: 76);
        await _app.QueryAsync(db => db.PersonalRecords.Where(r => r.UserId == runner.Id).ExecuteDeleteAsync(Ct));
        await UploadProcessedAsync(runner, hoursAgo: 40, points: 61);

        Assert.Equal(old, (await RecordsAsync(runner))["km1"].GetProperty("activityId").GetGuid());
    }

    [Fact]
    public async Task Shoes_Distance_FollowsTheActivitiesThatUseThem()
    {
        var runner = await RunnerAsync();
        var first = await CreateShoeAsync(runner, new { brand = "Marca", model = "Uno", initialDistanceM = 100_000, isDefault = true });
        var second = await CreateShoeAsync(runner, new { brand = "Marca", model = "Dos", retirementKm = 100, initialDistanceM = 95_000 });
        var activity = await UploadProcessedAsync(runner, hoursAgo: 50, shoeId: first);
        Assert.Equal(105_400, (await ShoeAsync(runner, first)).GetProperty("totalDistanceM").GetInt64());

        await PatchAsync(runner, activity, new { shoeId = second });
        Assert.Equal(100_000, (await ShoeAsync(runner, first)).GetProperty("totalDistanceM").GetInt64());
        Assert.Equal(100_400, (await ShoeAsync(runner, second)).GetProperty("totalDistanceM").GetInt64());
        Assert.True((await ShoeAsync(runner, second)).GetProperty("needsReplacement").GetBoolean());

        await SendOkAsync(runner, HttpMethod.Patch, $"/api/v1/me/shoes/{second}", HttpStatusCode.OK, new { initialDistanceM = 0 });
        Assert.Equal(5_400, (await ShoeAsync(runner, second)).GetProperty("totalDistanceM").GetInt64());

        await SendOkAsync(runner, HttpMethod.Delete, $"/api/v1/activities/{activity}", HttpStatusCode.NoContent);
        Assert.Equal(0, (await ShoeAsync(runner, second)).GetProperty("totalDistanceM").GetInt64());
    }

    [Fact]
    public async Task Shoes_Default_IsOnlyOneAndNeverRetired()
    {
        var runner = await RunnerAsync();
        var first = await CreateShoeAsync(runner, new { brand = "Marca", model = "Uno", isDefault = true });
        var second = await CreateShoeAsync(runner, new { brand = "Marca", model = "Dos", isDefault = true });
        Assert.False((await ShoeAsync(runner, first)).GetProperty("isDefault").GetBoolean());

        await SendOkAsync(runner, HttpMethod.Patch, $"/api/v1/me/shoes/{first}", HttpStatusCode.OK, new { isDefault = true });
        Assert.False((await ShoeAsync(runner, second)).GetProperty("isDefault").GetBoolean());

        await SendOkAsync(runner, HttpMethod.Patch, $"/api/v1/me/shoes/{first}", HttpStatusCode.OK, new { isRetired = true });
        var retired = await ShoeAsync(runner, first);
        Assert.False(retired.GetProperty("isDefault").GetBoolean());
        Assert.Equal(JsonValueKind.String, retired.GetProperty("retiredAt").ValueKind);
        await SendOkAsync(runner, HttpMethod.Patch, $"/api/v1/me/shoes/{first}", HttpStatusCode.UnprocessableEntity, new { isDefault = true });
    }

    [Fact]
    public async Task Shoes_DeleteAndOwnership_AreProtected()
    {
        var runner = await RunnerAsync();
        var used = await CreateShoeAsync(runner, new { brand = "Marca", model = "Uno" });
        var unused = await CreateShoeAsync(runner, new { brand = "Marca", model = "Dos" });
        await UploadProcessedAsync(runner, hoursAgo: 50, shoeId: used);
        var other = await RunnerAsync();

        await SendOkAsync(other, HttpMethod.Patch, $"/api/v1/me/shoes/{unused}", HttpStatusCode.NotFound, new { brand = "Otra" });
        await SendOkAsync(other, HttpMethod.Delete, $"/api/v1/me/shoes/{unused}", HttpStatusCode.NotFound);
        await SendOkAsync(runner, HttpMethod.Delete, $"/api/v1/me/shoes/{used}", HttpStatusCode.UnprocessableEntity);
        await SendOkAsync(runner, HttpMethod.Delete, $"/api/v1/me/shoes/{unused}", HttpStatusCode.NoContent);
        await SendOkAsync(runner, HttpMethod.Post, "/api/v1/me/shoes", HttpStatusCode.BadRequest, new { brand = " ", model = "Dos" });
    }

    // 3 km north with a zone of 500 m around the start: others see from beyond it, in the route and in the feed
    [Fact]
    public async Task PrivacyZones_OnARoute_HideItFromOthersOnly()
    {
        var owner = await RunnerAsync();
        var id = await UploadProcessedAsync(owner, hoursAgo: 1, points: 101, lonStep: 0.0001);
        await PatchAsync(owner, id, new { visibility = "public" });
        var other = await RunnerAsync();
        var before = await GetJsonAsync(other, $"/api/v1/activities/{id}/route");

        await SendOkAsync(owner, HttpMethod.Post, "/api/v1/me/privacy-zones", HttpStatusCode.Created, new { name = "Casa", lat = 10.0, lon = -60.0, radiusM = 500 });
        var after = await GetJsonAsync(other, $"/api/v1/activities/{id}/route");
        var own = await GetJsonAsync(owner, $"/api/v1/activities/{id}/route");
        var feed = await FeedItemAsync(other, $"activity:{id:N}");

        Assert.True(MetersNorth(First(before)) < 500);
        Assert.True(MetersNorth(First(after)) > 490);
        Assert.Equal(0, MetersNorth(First(own)), 0.01);
        Assert.Equal(after.GetProperty("geometry").ToString(), feed.GetProperty("activity").GetProperty("route").GetProperty("geometry").ToString());
    }

    [Fact]
    public async Task PrivacyZones_LimitOwnershipAndRadius_AreEnforced()
    {
        var runner = await RunnerAsync();
        var zone = new { name = "Casa", lat = 10.0, lon = -60.0, radiusM = 200 };
        for (var i = 0; i < 5; i++)
        {
            await SendOkAsync(runner, HttpMethod.Post, "/api/v1/me/privacy-zones", HttpStatusCode.Created, zone);
        }

        await SendOkAsync(runner, HttpMethod.Post, "/api/v1/me/privacy-zones", HttpStatusCode.UnprocessableEntity, zone);
        await SendOkAsync(runner, HttpMethod.Post, "/api/v1/me/privacy-zones", HttpStatusCode.BadRequest, zone with { radiusM = 50 });

        var id = (await GetJsonAsync(runner, "/api/v1/me/privacy-zones"))[0].GetProperty("id").GetGuid();
        var other = await RunnerAsync();
        Assert.Equal(0, (await GetJsonAsync(other, "/api/v1/me/privacy-zones")).GetArrayLength());
        await SendOkAsync(other, HttpMethod.Delete, $"/api/v1/me/privacy-zones/{id}", HttpStatusCode.NotFound);
        await SendOkAsync(runner, HttpMethod.Delete, $"/api/v1/me/privacy-zones/{id}", HttpStatusCode.NoContent);
        Assert.Equal(4, (await GetJsonAsync(runner, "/api/v1/me/privacy-zones")).GetArrayLength());
    }

    [Fact]
    public async Task Gpx_OfAnActivity_IsForItsOwnerOnly()
    {
        var owner = await RunnerAsync();
        var id = await UploadProcessedAsync(owner, hoursAgo: 50, points: 61);
        await PatchAsync(owner, id, new { title = "Malecón <1>" });
        var other = await RunnerAsync();
        await SendOkAsync(other, HttpMethod.Get, $"/api/v1/activities/{id}/gpx", HttpStatusCode.NotFound);
        await PatchAsync(owner, id, new { visibility = "public" });
        await SendOkAsync(other, HttpMethod.Get, $"/api/v1/activities/{id}/gpx", HttpStatusCode.Forbidden);

        var response = await SendAsync(owner, HttpMethod.Get, $"/api/v1/activities/{id}/gpx");
        var gpx = XDocument.Parse(await response.Content.ReadAsStringAsync(Ct));
        XNamespace ns = "http://www.topografix.com/GPX/1/1";

        Assert.Equal("application/gpx+xml", response.Content.Headers.ContentType!.MediaType);
        Assert.EndsWith(".gpx", response.Content.Headers.ContentDisposition!.FileName, StringComparison.Ordinal);
        Assert.Equal("Malecón <1>", gpx.Descendants(ns + "name").Single().Value);
        Assert.Equal(61, gpx.Descendants(ns + "trkpt").Count());
        Assert.Equal("10.0", gpx.Descendants(ns + "trkpt").First().Attribute("lat")!.Value);
    }

    // The database is shared with the other tests, so the item can be on any page
    private async Task<JsonElement> FeedItemAsync(Runner runner, string itemId)
    {
        string? cursor = null;
        do
        {
            var page = await GetJsonAsync(runner, $"/api/v1/feed?limit=50{(cursor is null ? "" : $"&cursor={Uri.EscapeDataString(cursor)}")}");
            foreach (var item in page.GetProperty("items").EnumerateArray().Where(i => i.GetProperty("id").GetString() == itemId))
            {
                return item;
            }

            cursor = page.GetProperty("nextCursor").GetString();
        }
        while (cursor is not null);

        throw new InvalidOperationException($"{itemId} is not in the feed.");
    }

    private async Task<Dictionary<string, JsonElement>> RecordsAsync(Runner runner) =>
        (await GetJsonAsync(runner, "/api/v1/me/personal-records")).EnumerateArray().ToDictionary(r => r.GetProperty("type").GetString()!);

    private async Task<Guid> CreateShoeAsync(Runner runner, object body)
    {
        var response = await SendAsync(runner, HttpMethod.Post, "/api/v1/me/shoes", JsonSerializer.Serialize(body));
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<JsonElement>(Ct)).GetProperty("id").GetGuid();
    }

    private async Task<JsonElement> ShoeAsync(Runner runner, Guid id) =>
        (await GetJsonAsync(runner, "/api/v1/me/shoes")).EnumerateArray().Single(s => s.GetProperty("id").GetGuid() == id);

    private async Task SendOkAsync(Runner runner, HttpMethod method, string path, HttpStatusCode expected, object? body = null)
    {
        var response = await SendAsync(runner, method, path, body is null ? null : JsonSerializer.Serialize(body));
        Assert.True(expected == response.StatusCode, $"{method} {path}: {response.StatusCode} {await response.Content.ReadAsStringAsync(Ct)}");
    }

    private sealed record Runner(Guid Id, string Token);

    private async Task<Runner> RunnerAsync()
    {
        var session = await _app.RegisterOkAsync(AuthTestApp.NewEmail());
        return new Runner(session.GetProperty("user").GetProperty("id").GetGuid(), session.GetProperty("accessToken").GetString()!);
    }

    // A straight run north on a made-up meridian, processed by the production pipeline
    private async Task<Guid> UploadProcessedAsync(
        Runner runner, int hoursAgo, double speedMps = 3, double intervalS = 10, int points = 181, string type = "run", double? metersPerLeg = null,
        Guid? shoeId = null, double lonStep = 0)
    {
        var step = metersPerLeg ?? speedMps * intervalS;
        var startedAt = new DateTimeOffset(_app.Clock.GetUtcNow().UtcDateTime, TimeSpan.Zero).AddHours(-hoursAgo);
        var body = new
        {
            clientId = Guid.NewGuid(),
            type,
            startedAt,
            endedAt = startedAt.AddSeconds(((points - 1) * intervalS) + 1),
            device = "Test phone",
            appVersion = "0.1.0",
            shoeId,
            points = Enumerable.Range(0, points).Select(i => new
            {
                seq = i,
                segment = 0,
                recordedAt = startedAt.AddSeconds(i * intervalS),
                lat = 10.0 + (i * step / _earthRadiusM * 180 / Math.PI),
                lon = -60.0 + (i % 2 * lonStep),
                accuracyM = 5,
            }),
        };
        var response = await SendAsync(runner, HttpMethod.Post, "/api/v1/activities", JsonSerializer.Serialize(body, JsonSerializerOptions.Web));
        Assert.Equal(HttpStatusCode.Accepted, response.StatusCode);
        var id = (await response.Content.ReadFromJsonAsync<JsonElement>(Ct)).GetProperty("id").GetGuid();

        var deadline = DateTimeOffset.UtcNow.AddSeconds(15);
        while (await _app.QueryAsync(db => db.Activities.AnyAsync(a => a.Id == id && a.Status == ActivityStatus.Pending, Ct)))
        {
            Assert.True(DateTimeOffset.UtcNow < deadline, "The activity was not processed in 15 s.");
            await Task.Delay(TimeSpan.FromMilliseconds(100), Ct);
        }

        return id;
    }

    private async Task PatchAsync(Runner runner, Guid id, object body) =>
        Assert.Equal(HttpStatusCode.OK, (await SendAsync(runner, HttpMethod.Patch, $"/api/v1/activities/{id}", JsonSerializer.Serialize(body))).StatusCode);

    private async Task<JsonElement> GetJsonAsync(Runner runner, string path)
    {
        var response = await SendAsync(runner, HttpMethod.Get, path);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return await response.Content.ReadFromJsonAsync<JsonElement>(Ct);
    }

    private Task<HttpResponseMessage> SendAsync(Runner runner, HttpMethod method, string path, string? json = null)
    {
        var request = new HttpRequestMessage(method, path);
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", runner.Token);
        if (json is not null)
        {
            request.Content = new StringContent(json, System.Text.Encoding.UTF8, "application/json");
        }

        return _app.Client.SendAsync(request, Ct);
    }

    private static double[] First(JsonElement route) =>
        route.GetProperty("geometry").GetProperty("coordinates").EnumerateArray().First().EnumerateArray().Select(c => c.GetDouble()).ToArray();

    private static double MetersNorth(double[] lonLat) => (lonLat[1] - 10.0) * Math.PI / 180 * _earthRadiusM;
}
