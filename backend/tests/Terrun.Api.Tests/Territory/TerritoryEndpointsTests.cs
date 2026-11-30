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

// CTZ-41 (LLD §3.3, RF-19, RF-21, RNF-05, D-41): the map, the zone sheet and the runner's territory. Routes go through
// the centers of the sub-cells of zones Z and Y (h3-py 4.5.1, docs/qa/04-CASOS/MT-06.md)
[Collection(MigratedDatabaseCollection.Name)]
public sealed class TerritoryEndpointsTests(MigratedDatabaseFixture database) : IAsyncLifetime
{
    private const string _zoneZ = "895f5e716bbffff";
    private const string _zoneY = "895f5e71027ffff";

    // A box of about 2 × 2 km around Z and Y (about 38 zones)
    private const string _boxAroundZAndY = "-60.03,9.99,-59.99,10.03";

    private static readonly (double Lat, double Lon)[] _centerZ =
    [
        (10.0007234, -59.9996572), (10.0015740, -60.0003750), (10.0009840, -59.9985118), (10.0018347, -59.9992296),
        (9.9996121, -60.0000847), (10.0004628, -60.0008025), (9.9998727, -59.9989394),
    ];

    private static readonly (double Lat, double Lon)[] _centerY =
    [
        (10.0214635, -60.0198896), (10.0223137, -60.0206072), (10.0217242, -60.0187445), (10.0225745, -60.0194621),
        (10.0203524, -60.0203171), (10.0212027, -60.0210347), (10.0206132, -60.0191720),
    ];

    // Every sub-cell of a zone, going out from and back to the center: 7 visits per activity
    private static readonly int[] _allSubCells = [1, 0, 2, 0, 3, 0, 4, 0, 5, 0, 6];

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

    [Fact]
    public async Task Map_ZoneInProgressThenConquered_ShowsTheStatusOfTheRunner()
    {
        await RunAsync(_centerZ, hoursAgo: 40, 1, 0, 2, 0, 3);

        var inProgress = FeatureOf(await GetJsonAsync($"/api/v1/zones?bbox={_boxAroundZAndY}"), _zoneZ).GetProperty("properties");

        Assert.Equal("in_progress", inProgress.GetProperty("status").GetString());
        Assert.Equal(4, inProgress.GetProperty("myProgress").GetInt32());
        Assert.False(inProgress.GetProperty("isConquered").GetBoolean());

        await RunAsync(_centerZ, hoursAgo: 38, 0, 4, 0, 4);
        var feature = FeatureOf(await GetJsonAsync($"/api/v1/zones?bbox={_boxAroundZAndY}"), _zoneZ);
        var properties = feature.GetProperty("properties");
        var ring = feature.GetProperty("geometry").GetProperty("coordinates")[0];

        Assert.Equal("Feature", feature.GetProperty("type").GetString());
        Assert.Equal("Polygon", feature.GetProperty("geometry").GetProperty("type").GetString());
        Assert.Equal(7, ring.GetArrayLength());
        Assert.Equal(ring[0].ToString(), ring[6].ToString());
        Assert.Equal("conquered", properties.GetProperty("status").GetString());
        Assert.Equal(5, properties.GetProperty("myProgress").GetInt32());
        Assert.True(properties.GetProperty("isConquered").GetBoolean());
        Assert.Equal(JsonValueKind.Null, properties.GetProperty("owner").ValueKind);
    }

    // A zone someone else touched is returned as free for a runner with no sub-cell in it
    [Fact]
    public async Task Map_ZoneTouchedOnlyByAnotherRunner_IsFreeForMe()
    {
        await RunAsync(_centerZ, hoursAgo: 36, 1, 0, 2, 0, 3);
        await using var other = new AuthTestApp(database);
        var otherToken = (await other.RegisterOkAsync(AuthTestApp.NewEmail())).GetProperty("accessToken").GetString()!;

        var map = await GetJsonAsync($"/api/v1/zones?bbox={_boxAroundZAndY}", otherToken);
        var properties = FeatureOf(map, _zoneZ).GetProperty("properties");

        Assert.Equal("free", properties.GetProperty("status").GetString());
        Assert.Equal(0, properties.GetProperty("myProgress").GetInt32());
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
        var response = await _app.Client.GetAsync($"/api/v1/zones?bbox={_boxAroundZAndY}", Ct);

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

    // RF-21 (P-13): the sub-cells of the runner, the conquest and the top of the last 30 days
    [Fact]
    public async Task Detail_ConqueredZone_ShowsMaskConquestAndTop()
    {
        await RunAsync(_centerZ, hoursAgo: 34, _allSubCells);
        await RunAsync(_centerZ, hoursAgo: 32, _allSubCells);
        var conquerorsAfter = await _app.QueryAsync(db => db.Zones.Where(z => z.H3 == 618670896700981247).Select(z => z.TotalConquerors).SingleAsync(Ct));

        var detail = await GetJsonAsync($"/api/v1/zones/{_zoneZ}");
        var progress = detail.GetProperty("myProgress");
        var top = detail.GetProperty("top");

        Assert.Equal(_zoneZ, detail.GetProperty("h3").GetString());
        Assert.Equal("conquered", detail.GetProperty("status").GetString());
        Assert.Equal((127, 7, 5), (progress.GetProperty("cellMask").GetInt32(), progress.GetProperty("visitedCells").GetInt32(), progress.GetProperty("conquestThreshold").GetInt32()));
        Assert.Equal(JsonValueKind.String, detail.GetProperty("conqueredAt").ValueKind);
        Assert.Equal(conquerorsAfter, detail.GetProperty("totalConquerors").GetInt32());
        Assert.Equal(7, detail.GetProperty("geometry").GetProperty("coordinates")[0].GetArrayLength());
        Assert.InRange(top.GetArrayLength(), 1, 5);
        Assert.Contains(top.EnumerateArray(), r => r.GetProperty("handle").GetString() == _handle && r.GetProperty("points").GetInt32() == 14);
        var points = top.EnumerateArray().Select(r => r.GetProperty("points").GetInt32()).ToList();
        Assert.Equal(points.OrderDescending(), points);
        Assert.All(top.EnumerateArray(), r => Assert.Equal(["id", "handle", "points"], r.EnumerateObject().Select(p => p.Name)));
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

    [Fact]
    public async Task MyTerritory_InProgressThenConquered_CountsEachZoneOnce()
    {
        await RunAsync(_centerZ, hoursAgo: 30, 1, 0, 2, 0, 3);
        await RunAsync(_centerY, hoursAgo: 28, 1, 0, 2, 0, 3);
        var before = await GetJsonAsync("/api/v1/me/territory");

        await RunAsync(_centerZ, hoursAgo: 26, 0, 4, 0, 4);
        var after = await GetJsonAsync("/api/v1/me/territory");

        Assert.Equal((0, 2), (before.GetProperty("zonesConquered").GetInt32(), before.GetProperty("zonesInProgress").GetInt32()));
        Assert.Equal((1, 1), (after.GetProperty("zonesConquered").GetInt32(), after.GetProperty("zonesInProgress").GetInt32()));
        Assert.Equal((0, 0), (after.GetProperty("zonesOwned").GetInt32(), after.GetProperty("zonesAtRisk").GetInt32()));
    }

    // Newest first, one per page, with the activity that conquered each zone
    [Fact]
    public async Task MyConquests_TwoZones_PagesNewestFirst()
    {
        var first = await RunAsync(_centerZ, hoursAgo: 24, _allSubCells);
        var second = await RunAsync(_centerY, hoursAgo: 22, _allSubCells);

        var page1 = await GetJsonAsync("/api/v1/me/conquests?limit=1");
        var cursor = page1.GetProperty("nextCursor").GetString();
        var page2 = await GetJsonAsync($"/api/v1/me/conquests?limit=1&cursor={cursor}");

        Assert.Equal((_zoneY, second.Id), ItemOf(page1));
        Assert.Equal((_zoneZ, first.Id), ItemOf(page2));
        Assert.Equal(JsonValueKind.Null, page2.GetProperty("nextCursor").ValueKind);
        Assert.Equal(2, page1.GetProperty("items")[0].GetProperty("center").GetArrayLength());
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

    private async Task<Activity> RunAsync((double Lat, double Lon)[] centers, int hoursAgo, params int[] positions)
    {
        var startedAt = new DateTimeOffset(_app.Clock.GetUtcNow().UtcDateTime, TimeSpan.Zero).AddHours(-hoursAgo);
        var seconds = new double[positions.Length];
        for (var i = 1; i < positions.Length; i++)
        {
            var (a, b) = (centers[positions[i - 1]], centers[positions[i]]);
            seconds[i] = seconds[i - 1] + (Terrun.Engine.Tracks.Geo.HaversineM(a.Lat, a.Lon, b.Lat, b.Lon) / 2);
        }

        var body = new
        {
            clientId = Guid.NewGuid(),
            type = "run",
            startedAt,
            endedAt = startedAt.AddSeconds(seconds[^1] + 1),
            points = positions.Select((position, i) => new
            {
                seq = i,
                segment = 0,
                recordedAt = startedAt.AddSeconds(seconds[i]),
                lat = centers[position].Lat,
                lon = centers[position].Lon,
                accuracyM = 5,
            }),
        };
        var request = new HttpRequestMessage(HttpMethod.Post, "/api/v1/activities") { Content = JsonContent.Create(body) };
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", _token);
        var response = await _app.Client.SendAsync(request, Ct);
        Assert.Equal(HttpStatusCode.Accepted, response.StatusCode);
        var id = (await response.Content.ReadFromJsonAsync<JsonElement>(Ct)).GetProperty("id").GetGuid();

        var deadline = DateTimeOffset.UtcNow.AddSeconds(15);
        while (true)
        {
            var activity = await _app.QueryAsync(db => db.Activities.AsNoTracking().SingleAsync(a => a.Id == id, Ct));
            if (activity.Status != ActivityStatus.Pending)
            {
                Assert.Equal(ActivityStatus.Processed, activity.Status);
                return activity;
            }

            Assert.True(DateTimeOffset.UtcNow < deadline, "The activity was not processed in 15 s.");
            await Task.Delay(TimeSpan.FromMilliseconds(100), Ct);
        }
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
