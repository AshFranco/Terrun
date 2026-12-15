using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using NetTopologySuite;
using NetTopologySuite.Geometries;
using Terrun.Api.Tests.Identity;
using Terrun.Api.Tests.Persistence;
using Terrun.Domain.Activities;
using Terrun.Domain.Territory;
using Terrun.Engine.Territory;

namespace Terrun.Api.Tests.Territory;

// CTZ-41 and CTZ-50 (LLD §3.3, §4.3, RF-19, RF-21, RF-22, RNF-05, D-41, D-43): the map, the zone sheet, the history of a
// zone and the runner's territory. Each test runs in zones of its own (TestZone.Fresh), so the dominion never depends on
// other tests; points = sub-cell visits in the last 30 days, 3 to own a zone
[Collection(MigratedDatabaseCollection.Name)]
public sealed class TerritoryEndpointsTests(MigratedDatabaseFixture database) : IAsyncLifetime
{
    // A box of about 4 × 4 km around the test origin (10.0, -60.0)
    private const string _boxAroundOrigin = "-60.03,9.99,-59.99,10.03";

    private AuthTestApp _app = null!;
    private string _token = null!;
    private Guid _userId;
    private string _handle = null!;

    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    public async ValueTask InitializeAsync()
    {
        _app = new AuthTestApp(database);
        var session = await _app.RegisterOkAsync(AuthTestApp.NewEmail());
        _token = session.GetProperty("accessToken").GetString()!;
        _userId = session.GetProperty("user").GetProperty("id").GetGuid();
        _handle = await _app.QueryAsync(db => db.Profiles.Where(p => p.UserId == _userId).Select(p => p.Handle).SingleAsync(Ct));
    }

    public ValueTask DisposeAsync() => _app.DisposeAsync();

    // Fewer than territory.min_ownership_points: the zone is in progress and has no owner
    [Fact]
    public async Task Map_TwoPointsInAZone_IsInProgressWithoutOwner()
    {
        var zone = TestZone.Fresh();
        await RunAsync(zone, hoursAgo: 40, 1, 0, 1, 0, 1);

        var properties = FeatureOf(await GetJsonAsync($"/api/v1/zones?bbox={BoxAround(zone)}"), zone.Hex).GetProperty("properties");

        Assert.Equal("in_progress", properties.GetProperty("status").GetString());
        Assert.Equal(2, properties.GetProperty("myProgress").GetInt32());
        Assert.Equal(JsonValueKind.Null, properties.GetProperty("owner").ValueKind);
    }

    // 4 points: the runner owns the zone (before conquering it), and sees when its points start to expire
    [Fact]
    public async Task Map_FirstRunnerWithFourPoints_OwnsTheZone()
    {
        var zone = TestZone.Fresh();
        var activity = await RunAsync(zone, hoursAgo: 40, 1, 0, 2, 0, 3);

        var properties = FeatureOf(await GetJsonAsync($"/api/v1/zones?bbox={BoxAround(zone)}"), zone.Hex).GetProperty("properties");
        var owner = properties.GetProperty("owner");

        Assert.Equal("owned_by_me", properties.GetProperty("status").GetString());
        Assert.False(properties.GetProperty("isConquered").GetBoolean());
        Assert.Equal((_userId, _handle, 4), (owner.GetProperty("id").GetGuid(), owner.GetProperty("handle").GetString(), owner.GetProperty("points").GetInt32()));
        Assert.Equal(DayOf(activity.StartedAt).AddDays(31), DateOnly.Parse(properties.GetProperty("pointsExpireOn").GetString()!, System.Globalization.CultureInfo.InvariantCulture));
    }

    // Another runner sees the owner's @handle and points, but not when they expire (§7.2)
    [Fact]
    public async Task Map_ZoneOwnedByAnotherRunner_IsOwnedByOtherWithoutExpiry()
    {
        var zone = TestZone.Fresh();
        await RunAsync(zone, hoursAgo: 40, 1, 0, 2, 0, 3);
        await using var other = new AuthTestApp(database);
        var otherToken = (await other.RegisterOkAsync(AuthTestApp.NewEmail())).GetProperty("accessToken").GetString()!;

        var properties = FeatureOf(await GetJsonAsync($"/api/v1/zones?bbox={BoxAround(zone)}", otherToken), zone.Hex).GetProperty("properties");

        Assert.Equal("owned_by_other", properties.GetProperty("status").GetString());
        Assert.Equal(0, properties.GetProperty("myProgress").GetInt32());
        Assert.Equal(_handle, properties.GetProperty("owner").GetProperty("handle").GetString());
        Assert.Equal(JsonValueKind.Null, properties.GetProperty("pointsExpireOn").ValueKind);
    }

    // RF-21 (P-13): the sub-cells of the runner, the conquest, the owner and the top of the last 30 days
    [Fact]
    public async Task Detail_ZoneRunTwiceThroughEverySubCell_ShowsMaskConquestOwnerAndTop()
    {
        var zone = TestZone.Fresh();
        await RunAsync(zone, hoursAgo: 34, TestZone.AllSubCells);
        await RunAsync(zone, hoursAgo: 32, TestZone.AllSubCells);

        var detail = await GetJsonAsync($"/api/v1/zones/{zone.Hex}");
        var progress = detail.GetProperty("myProgress");
        var top = Assert.Single(detail.GetProperty("top").EnumerateArray());

        Assert.Equal(zone.Hex, detail.GetProperty("h3").GetString());
        Assert.Equal("owned_by_me", detail.GetProperty("status").GetString());
        Assert.Equal((127, 7, 5), (progress.GetProperty("cellMask").GetInt32(), progress.GetProperty("visitedCells").GetInt32(), progress.GetProperty("conquestThreshold").GetInt32()));
        Assert.Equal(JsonValueKind.String, detail.GetProperty("conqueredAt").ValueKind);
        Assert.Equal(1, detail.GetProperty("totalConquerors").GetInt32());
        Assert.Equal(14, detail.GetProperty("owner").GetProperty("points").GetInt32());
        Assert.Equal(JsonValueKind.String, detail.GetProperty("pointsExpireOn").ValueKind);
        Assert.Equal((_handle, 14), (top.GetProperty("handle").GetString(), top.GetProperty("points").GetInt32()));
        Assert.Equal(["id", "handle", "points"], top.EnumerateObject().Select(p => p.Name));
        Assert.Equal(7, detail.GetProperty("geometry").GetProperty("coordinates")[0].GetArrayLength());
    }

    // CTZ-44 (P-13): the 7 sub-cells come with their hexagon and whether the runner visited them (mask 1,0,2,3 = 15)
    [Fact]
    public async Task Detail_ZoneInProgress_ListsTheSevenSubCellsWithTheirGeometryAndVisits()
    {
        var zone = TestZone.Fresh();
        await RunAsync(zone, hoursAgo: 34, 1, 0, 2, 0, 3);

        var subCells = (await GetJsonAsync($"/api/v1/zones/{zone.Hex}")).GetProperty("subCells").EnumerateArray().ToList();

        Assert.Equal([0, 1, 2, 3, 4, 5, 6], subCells.Select(c => c.GetProperty("position").GetInt32()));
        Assert.Equal([true, true, true, true, false, false, false], subCells.Select(c => c.GetProperty("isVisited").GetBoolean()));
        Assert.All(subCells, c => Assert.Equal(7, c.GetProperty("geometry").GetProperty("coordinates")[0].GetArrayLength()));
    }

    // CTZ-44 (P-09): the zones of the activity, the sub-cells it added and the zone it conquered; only for the owner
    [Fact]
    public async Task ActivityDetail_Owner_SeesTheZonesAndSubCellsOfTheActivityAndOthersDoNot()
    {
        var zone = TestZone.Fresh();
        var first = await RunAsync(zone, hoursAgo: 34, 1, 0, 2, 0, 3);
        var second = await RunAsync(zone, hoursAgo: 32, 0, 4, 0, 4);

        var firstZone = Assert.Single((await GetJsonAsync($"/api/v1/activities/{first.Id}")).GetProperty("territory").GetProperty("zones").EnumerateArray());
        var secondZone = Assert.Single((await GetJsonAsync($"/api/v1/activities/{second.Id}")).GetProperty("territory").GetProperty("zones").EnumerateArray());

        Assert.Equal((zone.Hex, 15, 4, false), ZoneOf(firstZone));
        Assert.Equal((zone.Hex, 17, 2, true), ZoneOf(secondZone));

        var patch = new HttpRequestMessage(HttpMethod.Patch, $"/api/v1/activities/{second.Id}") { Content = JsonContent.Create(new { visibility = "public" }) };
        patch.Headers.Authorization = new AuthenticationHeaderValue("Bearer", _token);
        Assert.Equal(HttpStatusCode.OK, (await _app.Client.SendAsync(patch, Ct)).StatusCode);
        await using var other = new AuthTestApp(database);
        var otherToken = (await other.RegisterOkAsync(AuthTestApp.NewEmail())).GetProperty("accessToken").GetString()!;

        var seenByOther = await GetJsonAsync($"/api/v1/activities/{second.Id}", otherToken);

        Assert.Equal(JsonValueKind.Null, seenByOther.GetProperty("territory").ValueKind);
    }

    // RNF-04: the territory of the profile and the map answer in less than 500 ms (p95)
    [Fact]
    public async Task MyTerritoryAndConquests_RunnerWithSeveralZones_AnswerUnder500MsAtP95()
    {
        for (var i = 0; i < 5; i++)
        {
            await RunAsync(TestZone.Fresh(), hoursAgo: 60 - (i * 2), TestZone.AllSubCells);
        }

        var times = new List<TimeSpan>();
        foreach (var url in Enumerable.Repeat(new[] { "/api/v1/me/territory", "/api/v1/me/conquests", "/api/v1/me/owned-zones" }, 20).SelectMany(u => u))
        {
            var clock = System.Diagnostics.Stopwatch.StartNew();
            await GetJsonAsync(url);
            times.Add(clock.Elapsed);
        }

        var p95 = times.Order().ElementAt((int)Math.Ceiling(times.Count * 0.95) - 1);
        Assert.True(p95 < TimeSpan.FromMilliseconds(500), $"p95 = {p95}");
    }

    // P-15: an owned zone is at risk when its points start to expire within territory.at_risk_days (7) days
    [Fact]
    public async Task MyTerritory_ConqueredOwnedInProgressAndAtRisk_CountsEachZone()
    {
        var conquered = TestZone.Fresh();
        var inProgress = TestZone.Fresh();
        var old = TestZone.Fresh();
        await RunAsync(conquered, hoursAgo: 30, TestZone.AllSubCells);
        await RunAsync(inProgress, hoursAgo: 28, 1, 0, 1, 0, 1);
        await RunAsync(old, hoursAgo: 26 * 24, 1, 0, 2, 0, 3);

        var territory = await GetJsonAsync("/api/v1/me/territory");
        var owned = (await GetJsonAsync("/api/v1/me/owned-zones")).EnumerateArray().ToList();

        Assert.Equal(1, territory.GetProperty("zonesConquered").GetInt32());
        Assert.Equal(2, territory.GetProperty("zonesInProgress").GetInt32());
        Assert.Equal(2, territory.GetProperty("zonesOwned").GetInt32());
        Assert.Equal(1, territory.GetProperty("zonesAtRisk").GetInt32());
        Assert.Equal([old.Hex, conquered.Hex], owned.Select(z => z.GetProperty("h3").GetString()));
        Assert.True(owned[0].GetProperty("isAtRisk").GetBoolean());
        Assert.False(owned[1].GetProperty("isAtRisk").GetBoolean());
        Assert.Equal((7, 7), (owned[1].GetProperty("points").GetInt32(), owned[1].GetProperty("margin").GetInt32()));
    }

    // P-15: a rival 2 points or fewer behind (territory.at_risk_margin) also puts the zone at risk
    [Fact]
    public async Task MyOwnedZones_RivalTwoPointsBehind_IsAtRisk()
    {
        var zone = TestZone.Fresh();
        await RunAsync(zone, hoursAgo: 30, TestZone.AllSubCells);
        await using var rival = new AuthTestApp(database);
        var rivalToken = (await rival.RegisterOkAsync(AuthTestApp.NewEmail())).GetProperty("accessToken").GetString()!;
        await TerritoryTestKit.RunAsync(rival, rivalToken, zone.Centers, 28, 1, 0, 2, 0, 3, 0, 4);

        var item = Assert.Single((await GetJsonAsync("/api/v1/me/owned-zones")).EnumerateArray());

        Assert.Equal((7, 2), (item.GetProperty("points").GetInt32(), item.GetProperty("margin").GetInt32()));
        Assert.True(item.GetProperty("isAtRisk").GetBoolean());
    }

    // Newest first, one per page, with the activity that conquered each zone
    [Fact]
    public async Task MyConquests_TwoZones_PagesNewestFirst()
    {
        var (z1, z2) = (TestZone.Fresh(), TestZone.Fresh());
        var first = await RunAsync(z1, hoursAgo: 24, TestZone.AllSubCells);
        var second = await RunAsync(z2, hoursAgo: 22, TestZone.AllSubCells);

        var page1 = await GetJsonAsync("/api/v1/me/conquests?limit=1");
        var cursor = page1.GetProperty("nextCursor").GetString();
        var page2 = await GetJsonAsync($"/api/v1/me/conquests?limit=1&cursor={cursor}");

        Assert.Equal((z2.Hex, second.Id), ItemOf(page1));
        Assert.Equal((z1.Hex, first.Id), ItemOf(page2));
        Assert.Equal(JsonValueKind.Null, page2.GetProperty("nextCursor").ValueKind);
        Assert.Equal(2, page1.GetProperty("items")[0].GetProperty("center").GetArrayLength());
    }

    // CTZ-54 (P-13): gained by me, defended by me, stolen by a rival; newest first, with @handles only
    [Fact]
    public async Task Events_GainedDefendedThenStolen_AreListedNewestFirst()
    {
        var zone = TestZone.Fresh();
        await RunAsync(zone, hoursAgo: 40, 1, 0, 2, 0, 3);
        await RunAsync(zone, hoursAgo: 38, 1, 0, 2, 0, 3);
        await using var rival = new AuthTestApp(database);
        var rivalSession = await rival.RegisterOkAsync(AuthTestApp.NewEmail());
        var rivalToken = rivalSession.GetProperty("accessToken").GetString()!;
        await TerritoryTestKit.RunAsync(rival, rivalToken, zone.Centers, 36, TestZone.AllSubCells);
        await TerritoryTestKit.RunAsync(rival, rivalToken, zone.Centers, 34, TestZone.AllSubCells);

        var events = (await GetJsonAsync($"/api/v1/zones/{zone.Hex}/events")).EnumerateArray().ToList();

        Assert.Equal(["stolen", "defended", "ownership_gained"], events.Skip(events.Count - 3).Select(e => e.GetProperty("type").GetString()));
        var stolen = events[^3];
        Assert.Equal(rivalSession.GetProperty("user").GetProperty("id").GetGuid(), stolen.GetProperty("user").GetProperty("id").GetGuid());
        Assert.Equal(_handle, stolen.GetProperty("previousOwner").GetProperty("handle").GetString());
        Assert.Equal(14, stolen.GetProperty("points").GetInt32());
        Assert.Equal(["id", "handle"], stolen.GetProperty("user").EnumerateObject().Select(p => p.Name));
    }

    [Theory]
    [InlineData("")]
    [InlineData("-60.03,9.99,-59.99")]
    [InlineData("-60.03,9.99,-59.99,abc")]
    [InlineData("-59.99,9.99,-60.03,10.03")]
    [InlineData("-60.03,10.03,-59.99,9.99")]
    [InlineData("-181,9.99,-59.99,10.03")]
    [InlineData("-60.03,-91,-59.99,10.03")]
    public async Task Map_InvalidBbox_Returns400OnBbox(string bbox)
    {
        var response = await SendAsync(HttpMethod.Get, $"/api/v1/zones?bbox={Uri.EscapeDataString(bbox)}");
        var problem = await response.Content.ReadFromJsonAsync<JsonElement>(Ct);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.True(problem.GetProperty("errors").TryGetProperty("bbox", out _));
    }

    [Fact]
    public async Task Map_WithoutBbox_Returns400OnBbox()
    {
        var response = await SendAsync(HttpMethod.Get, "/api/v1/zones");

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.True((await response.Content.ReadFromJsonAsync<JsonElement>(Ct)).GetProperty("errors").TryGetProperty("bbox", out _));
    }

    // 1° × 1° at latitude 10 holds about 120,000 zones, far more than map.max_zones_per_bbox (2,000)
    [Fact]
    public async Task Map_BboxOverTheZoneLimit_Returns422BboxTooLarge()
    {
        var response = await SendAsync(HttpMethod.Get, "/api/v1/zones?bbox=-61,9.5,-60,10.5");

        Assert.Equal(HttpStatusCode.UnprocessableEntity, response.StatusCode);
        Assert.Equal("BBOX_TOO_LARGE", await AuthTestApp.CodeOfAsync(response));
    }

    [Fact]
    public async Task Map_WithoutToken_Returns401()
    {
        var response = await _app.Client.GetAsync($"/api/v1/zones?bbox={_boxAroundOrigin}", Ct);

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    // RNF-05: about 2,000 zones in the box (map.max_zones_per_bbox), answered in less than a second
    [Fact]
    public async Task Map_BoxWithAbout2000Zones_AnswersInLessThanOneSecond()
    {
        const double minLat = 20.0, minLon = -40.0;
        var side = 0.13;
        while (H3Grid.EstimateZonesInBox(minLon, minLat, minLon + side, minLat + side, 9) < 1950)
        {
            side += 0.001;
        }

        var zones = await SeedZonesAsync(minLon, minLat, minLon + side, minLat + side);
        var bbox = FormattableString.Invariant($"{minLon},{minLat},{minLon + side},{minLat + side}");
        await GetJsonAsync($"/api/v1/zones?bbox={bbox}");

        var clock = System.Diagnostics.Stopwatch.StartNew();
        var map = await GetJsonAsync($"/api/v1/zones?bbox={bbox}");
        clock.Stop();

        Assert.True(zones >= 1900, $"Only {zones} zones were seeded.");
        Assert.True(map.GetProperty("features").GetArrayLength() >= 1900);
        Assert.True(clock.Elapsed < TimeSpan.FromSeconds(1), $"Took {clock.Elapsed}");
    }

    // Any hexagon of the map can be tapped, even one nobody has run
    [Fact]
    public async Task Detail_ZoneNobodyTouched_IsFreeWithItsGeometry()
    {
        var detail = await GetJsonAsync("/api/v1/zones/89aec686e8bffff");

        Assert.Equal("free", detail.GetProperty("status").GetString());
        Assert.Equal(0, detail.GetProperty("myProgress").GetProperty("cellMask").GetInt32());
        Assert.Equal(0, detail.GetProperty("totalConquerors").GetInt32());
        Assert.Equal(0, detail.GetProperty("top").GetArrayLength());
        Assert.Equal(7, detail.GetProperty("geometry").GetProperty("coordinates")[0].GetArrayLength());
    }

    // A sub-cell (resolution 10), an invalid index and not hexadecimal
    [Theory]
    [InlineData("8a5f5e716b87fff")]
    [InlineData("895f5e716bbfffe")]
    [InlineData("zone-z")]
    public async Task Detail_NotAZoneIndex_Returns400OnH3(string h3)
    {
        var response = await SendAsync(HttpMethod.Get, $"/api/v1/zones/{h3}");

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.True((await response.Content.ReadFromJsonAsync<JsonElement>(Ct)).GetProperty("errors").TryGetProperty("h3", out _));
    }

    [Theory]
    [InlineData("limit=0")]
    [InlineData("limit=51")]
    [InlineData("cursor=not-a-cursor")]
    public async Task MyConquests_InvalidQuery_Returns400(string query)
    {
        var response = await SendAsync(HttpMethod.Get, $"/api/v1/me/conquests?{query}");

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    private static DateOnly DayOf(DateTimeOffset instant) =>
        DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(instant, TimeZoneInfo.FindSystemTimeZoneById("America/Santo_Domingo")).DateTime);

    private static (string, int, int, bool) ZoneOf(JsonElement zone) =>
        (zone.GetProperty("h3").GetString()!, zone.GetProperty("cellMask").GetInt32(), zone.GetProperty("cellsVisited").GetInt32(), zone.GetProperty("isNewConquest").GetBoolean());

    private static (string, Guid) ItemOf(JsonElement page)
    {
        var item = Assert.Single(page.GetProperty("items").EnumerateArray());
        return (item.GetProperty("h3").GetString()!, item.GetProperty("activityId").GetGuid());
    }

    private static JsonElement FeatureOf(JsonElement map, string h3) =>
        map.GetProperty("features").EnumerateArray().Single(f => f.GetProperty("properties").GetProperty("h3").GetString() == h3);

    // Zones whose center falls in the box, created the way the territory stage creates them
    private async Task<int> SeedZonesAsync(double minLon, double minLat, double maxLon, double maxLat)
    {
        var factory = NtsGeometryServices.Instance.CreateGeometryFactory(4326);
        var found = new HashSet<long>();
        for (var lat = minLat; lat <= maxLat; lat += 0.0008)
        {
            for (var lon = minLon; lon <= maxLon; lon += 0.0008)
            {
                found.Add(H3Grid.Locate(lat, lon, 9).ZoneH3);
            }
        }

        var zones = found
            .Select(h3 => (H3: h3, Center: H3Grid.ZoneCenter(h3)))
            .Where(z => z.Center.Lat > minLat && z.Center.Lat < maxLat && z.Center.Lon > minLon && z.Center.Lon < maxLon)
            .Select(z =>
            {
                var boundary = H3Grid.ZoneBoundary(z.H3);
                return new Zone
                {
                    H3 = z.H3,
                    Polygon = factory.CreatePolygon([.. boundary.Append(boundary[0]).Select(p => new Coordinate(p.Lon, p.Lat))]),
                    Center = factory.CreatePoint(new Coordinate(z.Center.Lon, z.Center.Lat)),
                };
            })
            .ToList();

        return await _app.QueryAsync(async db =>
        {
            var existing = await db.Zones.Where(z => zones.Select(n => n.H3).Contains(z.H3)).Select(z => z.H3).ToListAsync(Ct);
            db.Zones.AddRange(zones.Where(z => !existing.Contains(z.H3)));
            await db.SaveChangesAsync(Ct);
            return zones.Count;
        });
    }

    private Task<Domain.Activities.Activity> RunAsync(TestZone zone, int hoursAgo, params int[] positions) =>
        TerritoryTestKit.RunAsync(_app, _token, zone.Centers, hoursAgo, positions);

    private static string BoxAround(TestZone zone)
    {
        var (lat, lon) = zone.Centers[0];
        return FormattableString.Invariant($"{lon - 0.005},{lat - 0.005},{lon + 0.005},{lat + 0.005}");
    }

    private async Task<JsonElement> GetJsonAsync(string url, string? token = null)
    {
        var response = await SendAsync(HttpMethod.Get, url, token);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return await response.Content.ReadFromJsonAsync<JsonElement>(Ct);
    }

    private Task<HttpResponseMessage> SendAsync(HttpMethod method, string url, string? token = null)
    {
        var request = new HttpRequestMessage(method, url);
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token ?? _token);
        return _app.Client.SendAsync(request, Ct);
    }
}
