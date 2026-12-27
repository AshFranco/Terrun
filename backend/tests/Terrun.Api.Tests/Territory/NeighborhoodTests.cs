using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Terrun.Api.Modules.Territory.Jobs;
using Terrun.Api.Tests.Identity;
using Terrun.Api.Tests.Persistence;
using Terrun.Domain.Notifications;
using Terrun.Domain.Territory;

namespace Terrun.Api.Tests.Territory;

// CTZ-94 (LLD §4.3, §9, RF-23, D-72): the king or queen of a neighborhood. Each test draws a neighborhood of its own in
// the Atlantic over a 3 x 3 grid of zones; a route through every sub-cell is worth 7 points and owns a zone (3 points),
// and 3 owned zones give the crown (territory.min_zones_for_ruler)
[Collection(MigratedDatabaseCollection.Name)]
public sealed class NeighborhoodTests(MigratedDatabaseFixture database) : IAsyncLifetime
{
    private static readonly string[] _seededSlugs = ["bella-vista", "evaristo-morales", "naco", "paraiso", "piantini", "serralles"];

    private AuthTestApp _app = null!;
    private Runner _a = null!;
    private Runner _b = null!;
    private TestNeighborhood _hood = null!;
    private int _hoursA = 200;
    private int _hoursB = 200;

    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    public async ValueTask InitializeAsync()
    {
        _app = new AuthTestApp(database);
        _a = await RegisterAsync();
        _b = await RegisterAsync();
        _hood = await TestNeighborhood.CreateAsync(_app);
    }

    public ValueTask DisposeAsync() => _app.DisposeAsync();

    // CTZ-93: the migration loads the 6 neighborhoods of the Distrito Nacional with valid boundaries that do not overlap,
    // each with its (empty) crown row
    [Fact]
    public async Task Migration_LoadsTheSixNeighborhoodsOfTheDistritoNacional()
    {
        var slugs = await _app.QueryAsync(db => db.Neighborhoods.AsNoTracking()
            .Where(n => n.Country == "DO" && n.City == "Santo Domingo")
            .OrderBy(n => n.Slug)
            .Select(n => n.Slug)
            .ToListAsync(Ct));
        var checks = await _app.QueryAsync(db => db.Database.SqlQuery<NeighborhoodCheck>(
            $"""
            SELECT
                (SELECT count(*) FROM neighborhood WHERE country = 'DO' AND NOT ST_IsValid(boundary::geometry))::int AS invalid,
                (SELECT count(*) FROM neighborhood a JOIN neighborhood b ON a.id < b.id
                 WHERE a.country = 'DO' AND b.country = 'DO'
                   AND ST_Area(ST_Intersection(a.boundary::geometry, b.boundary::geometry)::geography) > 1000)::int AS overlapping,
                (SELECT count(*) FROM neighborhood n JOIN neighborhood_ruler r ON r.neighborhood_id = n.id
                 WHERE n.country = 'DO')::int AS with_crown_row
            """).SingleAsync(Ct));

        Assert.Equal(_seededSlugs, slugs);
        Assert.Equal(new NeighborhoodCheck(0, 0, 6), checks);
    }

    // A new zone belongs to the neighborhood that contains its center and takes its city and country; outside the
    // neighborhoods of the game it has none and the territory works as before
    [Fact]
    public async Task Run_NewZones_BelongToTheNeighborhoodThatContainsThem()
    {
        await RunAAsync(_hood.Zones[0]);
        var outside = TestZone.Fresh();
        await RunAsync(_a, outside, 20);

        var inside = await ZoneAsync(_hood.Zones[0]);
        var free = await ZoneAsync(outside);

        Assert.Equal((_hood.Id, TestNeighborhood.City, TestNeighborhood.Country), (inside.NeighborhoodId, inside.City, inside.Country));
        Assert.Equal((null, null, null), (free.NeighborhoodId, free.City, free.Country));
        Assert.Equal(_a.Id, (await OwnershipAsync(outside)).OwnerId);
    }

    // MT-19: A dominates 3 zones and wears the crown; B steals one (B has 1, A 2 < 3), so A loses the title and nobody
    // holds it: event ruler_lost and A is told
    [Fact]
    [Trait("Case", "MT-19")]
    public async Task Steal_RulerFallsBelowTheMinimum_LosesTheCrown()
    {
        await RunAAsync(_hood.Zones[0]);
        await RunAAsync(_hood.Zones[1]);
        Assert.Null((await RulerAsync()).RulerId);
        await RunAAsync(_hood.Zones[2]);
        Assert.Equal((_a.Id, 3), ((await RulerAsync()).RulerId, (await RulerAsync()).ZonesOwned));

        await RunBAsync(_hood.Zones[0]);
        await RunBAsync(_hood.Zones[0]);

        var ruler = await RulerAsync();
        var lost = Assert.Single(await EventsAsync(ZoneEventType.RulerLost));
        Assert.Equal(_b.Id, (await OwnershipAsync(_hood.Zones[0])).OwnerId);
        Assert.Equal((null, 0, 2), (ruler.RulerId, ruler.ZonesOwned, ruler.Version));
        Assert.Equal((null, _a.Id, _hood.Zones[0].H3), (lost.UserId, lost.PreviousOwnerId, lost.ZoneH3));
        Assert.Equal(1, await NotificationsAsync(_a, NotificationType.NeighborhoodRulerGained));
        Assert.Equal(1, await NotificationsAsync(_a, NotificationType.NeighborhoodRulerLost));
    }

    // MT-20: B ties the ruler A with 3 zones and A keeps the crown; with a fourth zone B takes it (ruler_gained, with A as
    // the previous ruler)
    [Fact]
    [Trait("Case", "MT-20")]
    public async Task Tie_WithTheRuler_KeepsTheCrownUntilTheChallengerHasMore()
    {
        for (var i = 0; i < 3; i++)
        {
            await RunAAsync(_hood.Zones[i]);
        }

        for (var i = 3; i < 6; i++)
        {
            await RunBAsync(_hood.Zones[i]);
        }

        Assert.Equal((_a.Id, 3), ((await RulerAsync()).RulerId, (await RulerAsync()).ZonesOwned));
        Assert.Single(await EventsAsync(ZoneEventType.RulerGained));

        var fourth = await RunBAsync(_hood.Zones[6]);

        var gained = (await EventsAsync(ZoneEventType.RulerGained)).OrderBy(e => e.Id).Last();
        Assert.Equal((_b.Id, 4), ((await RulerAsync()).RulerId, (await RulerAsync()).ZonesOwned));
        Assert.Equal((_b.Id, _a.Id, fourth.Id, 4), (gained.UserId, gained.PreviousOwnerId, gained.ActivityId, gained.Points));
        Assert.Equal(1, await NotificationsAsync(_b, NotificationType.NeighborhoodRulerGained));
        Assert.Equal(1, await NotificationsAsync(_a, NotificationType.NeighborhoodRulerLost));
    }

    // The map layer (P-07), the neighborhood screen (P-34), the runner's neighborhoods, the zone sheet (P-13), its
    // history (without the crowns) and the feed (the crown as ruler_gained)
    [Fact]
    public async Task Endpoints_ShowTheNeighborhoodItsRulerAndTheTable()
    {
        for (var i = 0; i < 3; i++)
        {
            await RunAAsync(_hood.Zones[i]);
        }

        await RunBAsync(_hood.Zones[3]);

        var map = await GetJsonAsync(_b, $"/api/v1/neighborhoods?bbox={_hood.Bbox}");
        var feature = map.GetProperty("features").EnumerateArray().Single(f => f.GetProperty("properties").GetProperty("id").GetGuid() == _hood.Id);
        Assert.Equal("MultiPolygon", feature.GetProperty("geometry").GetProperty("type").GetString());
        Assert.Equal(_a.Id, feature.GetProperty("properties").GetProperty("ruler").GetProperty("id").GetGuid());

        var detail = await GetJsonAsync(_b, $"/api/v1/neighborhoods/{_hood.Id}");
        var top = detail.GetProperty("top").EnumerateArray()
            .Select(s => (s.GetProperty("rank").GetInt32(), s.GetProperty("id").GetGuid(), s.GetProperty("zonesOwned").GetInt32()))
            .ToList();
        Assert.Equal((_a.Id, 3), (detail.GetProperty("ruler").GetProperty("id").GetGuid(), detail.GetProperty("ruler").GetProperty("zonesOwned").GetInt32()));
        Assert.Equal(3, detail.GetProperty("minZonesForRuler").GetInt32());
        Assert.Equal([(1, _a.Id, 3), (2, _b.Id, 1)], top);
        Assert.Equal((1, 2), (detail.GetProperty("myZonesOwned").GetInt32(), detail.GetProperty("myRank").GetInt32()));

        var mine = Assert.Single((await GetJsonAsync(_a, "/api/v1/me/neighborhoods")).EnumerateArray(), n => n.GetProperty("id").GetGuid() == _hood.Id);
        Assert.True(mine.GetProperty("isRuler").GetBoolean());
        Assert.Equal((3, 1), (mine.GetProperty("myZonesOwned").GetInt32(), mine.GetProperty("myRank").GetInt32()));

        var zone = await GetJsonAsync(_b, $"/api/v1/zones/{_hood.Zones[2].Hex}");
        Assert.Equal(_hood.Id, zone.GetProperty("neighborhood").GetProperty("id").GetGuid());
        var history = await GetJsonAsync(_b, $"/api/v1/zones/{_hood.Zones[2].Hex}/events");
        Assert.DoesNotContain(history.EnumerateArray(), e => e.GetProperty("type").GetString()!.StartsWith("ruler_", StringComparison.Ordinal));

        var crown = Assert.Single(await FeedCrownsAsync(_b));
        Assert.Equal(_a.Id, crown.GetProperty("runner").GetProperty("id").GetGuid());
        Assert.Equal(JsonValueKind.Null, crown.GetProperty("zone").ValueKind);
    }

    [Fact]
    public async Task Detail_UnknownNeighborhood_Returns404()
    {
        var response = await SendAsync(_a, $"/api/v1/neighborhoods/{Guid.NewGuid()}");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    // Without a box come all the neighborhoods: the 6 of the migration and the one of this test (CTZ-45)
    [Fact]
    public async Task Map_WithoutBbox_ReturnsEveryNeighborhood()
    {
        var map = await GetJsonAsync(_a, "/api/v1/neighborhoods");
        var ids = map.GetProperty("features").EnumerateArray().Select(f => f.GetProperty("properties").GetProperty("id").GetGuid()).ToList();
        var total = await _app.QueryAsync(db => db.Neighborhoods.CountAsync(TestContext.Current.CancellationToken));

        Assert.Equal(total, ids.Count);
        Assert.Contains(_hood.Id, ids);
        Assert.Contains(Guid.Parse("6f56133c-a569-5377-9199-c5d24b8f8ce2"), ids);
    }

    [Theory]
    [InlineData("1,2,3")]
    [InlineData("-69.9,18.5,-70,18.4")]
    public async Task Map_InvalidBbox_Returns400(string bbox)
    {
        var response = await SendAsync(_a, $"/api/v1/neighborhoods?bbox={Uri.EscapeDataString(bbox)}");

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    // The nightly job is the safety net of a crown no zone change moved (the first one after loading the neighborhoods):
    // the event has no zone of its own
    [Fact]
    public async Task NightlyJob_CrownThatNoChangeMoved_IsGivenToTheRuler()
    {
        for (var i = 0; i < 3; i++)
        {
            await RunAAsync(_hood.Zones[i]);
        }

        await _app.QueryAsync(async db =>
        {
            await db.ZoneEvents.Where(e => e.NeighborhoodId == _hood.Id).ExecuteDeleteAsync(Ct);
            return await db.NeighborhoodRulers.Where(r => r.NeighborhoodId == _hood.Id)
                .ExecuteUpdateAsync(set => set.SetProperty(r => r.RulerId, (Guid?)null).SetProperty(r => r.RulerSince, (DateTimeOffset?)null), Ct);
        });

        await RunNightlyJobAsync();
        await RunNightlyJobAsync();

        var gained = Assert.Single(await EventsAsync(ZoneEventType.RulerGained));
        Assert.Equal((_a.Id, (long?)null), (gained.UserId, gained.ZoneH3));
        Assert.Equal(_a.Id, (await RulerAsync()).RulerId);
    }

    private Task<Domain.Activities.Activity> RunAAsync(TestZone zone) => RunAsync(_a, zone, _hoursA -= 2);

    private Task<Domain.Activities.Activity> RunBAsync(TestZone zone) => RunAsync(_b, zone, _hoursB -= 2);

    private Task<Domain.Activities.Activity> RunAsync(Runner runner, TestZone zone, int hoursAgo) =>
        TerritoryTestKit.RunAsync(_app, runner.Token, zone.Centers, hoursAgo, TestZone.AllSubCells);

    private async Task RunNightlyJobAsync()
    {
        await using var scope = _app.Services.CreateAsyncScope();
        await scope.ServiceProvider.GetServices<Terrun.Api.Jobs.IScheduledJob>().OfType<NightlyOwnershipJob>().Single().RunAsync(Ct);
    }

    private Task<Zone> ZoneAsync(TestZone zone) => _app.QueryAsync(db => db.Zones.AsNoTracking().SingleAsync(z => z.H3 == zone.H3, Ct));

    private Task<ZoneOwnership> OwnershipAsync(TestZone zone) =>
        _app.QueryAsync(db => db.ZoneOwnerships.AsNoTracking().SingleAsync(o => o.ZoneH3 == zone.H3, Ct));

    private Task<NeighborhoodRuler> RulerAsync() =>
        _app.QueryAsync(db => db.NeighborhoodRulers.AsNoTracking().SingleAsync(r => r.NeighborhoodId == _hood.Id, Ct));

    private Task<List<ZoneEvent>> EventsAsync(ZoneEventType type) =>
        _app.QueryAsync(db => db.ZoneEvents.AsNoTracking().Where(e => e.NeighborhoodId == _hood.Id && e.Type == type).ToListAsync(Ct));

    private Task<int> NotificationsAsync(Runner runner, NotificationType type) =>
        _app.QueryAsync(db => db.Notifications.CountAsync(n => n.UserId == runner.Id && n.Type == type, Ct));

    private async Task<HttpResponseMessage> SendAsync(Runner runner, string url)
    {
        var request = new HttpRequestMessage(HttpMethod.Get, url);
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", runner.Token);
        return await _app.Client.SendAsync(request, Ct);
    }

    private async Task<JsonElement> GetJsonAsync(Runner runner, string url)
    {
        var response = await SendAsync(runner, url);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return await response.Content.ReadFromJsonAsync<JsonElement>(Ct);
    }

    // The crowns of this test's neighborhood in the feed. Other tests share the database and write items too, so it walks
    // the pages instead of trusting the first one
    private async Task<List<JsonElement>> FeedCrownsAsync(Runner runner)
    {
        var crowns = new List<JsonElement>();
        string? cursor = null;
        for (var page = 0; page < 20; page++)
        {
            var feed = await GetJsonAsync(runner, cursor is null ? "/api/v1/feed?limit=50" : $"/api/v1/feed?limit=50&cursor={Uri.EscapeDataString(cursor)}");
            crowns.AddRange(feed.GetProperty("items").EnumerateArray().Where(i => i.GetProperty("kind").GetString() == "ruler_gained"
                && i.GetProperty("neighborhood").GetProperty("id").GetGuid() == _hood.Id));
            cursor = feed.GetProperty("nextCursor").GetString();
            if (cursor is null || crowns.Count > 0)
            {
                break;
            }
        }

        return crowns;
    }

    private async Task<Runner> RegisterAsync()
    {
        var session = await _app.RegisterOkAsync(AuthTestApp.NewEmail());
        return new Runner(session.GetProperty("user").GetProperty("id").GetGuid(), session.GetProperty("accessToken").GetString()!);
    }

    private sealed record Runner(Guid Id, string Token);

    private sealed record NeighborhoodCheck(int Invalid, int Overlapping, int WithCrownRow);
}

// A neighborhood of its own for one test: a square of about 4 km in the Atlantic (far from TestZone.Fresh) and the 9
// zones of a 3 x 3 grid inside it, about 650 m apart so each point falls in a different zone
internal sealed record TestNeighborhood(Guid Id, string Bbox, IReadOnlyList<TestZone> Zones)
{
    public const string City = "Test City";
    public const string Country = "ZZ";

    private const double _half = 0.02;
    private const double _step = 0.006;

    // Farther apart than the side of a neighborhood (0.04), so they never overlap
    private static readonly TestPlaces _places = new(South: 15, West: -45, Step: 0.1, Columns: 50);

    public static async Task<TestNeighborhood> CreateAsync(AuthTestApp app)
    {
        var (lat, lon) = _places.Next();
        var id = Guid.NewGuid();
        var slug = $"test-{id:N}";
        var (minLon, minLat, maxLon, maxLat) = (lon - _half, lat - _half, lon + _half, lat + _half);
        await app.QueryAsync(async db =>
        {
            await db.Database.ExecuteSqlAsync(
                $"""
                INSERT INTO neighborhood (id, name, slug, city, country, boundary, source)
                VALUES ({id}, {"Barrio " + slug[..13]}, {slug}, {City}, {Country},
                        ST_Multi(ST_MakeEnvelope({minLon}, {minLat}, {maxLon}, {maxLat}, 4326))::geography, 'manual')
                """,
                TestContext.Current.CancellationToken);
            return await db.Database.ExecuteSqlAsync(
                $"INSERT INTO neighborhood_ruler (neighborhood_id) VALUES ({id})", TestContext.Current.CancellationToken);
        });

        var zones = new List<TestZone>();
        for (var row = -1; row <= 1; row++)
        {
            for (var column = -1; column <= 1; column++)
            {
                zones.Add(TestZone.At(lat + (row * _step), lon + (column * _step)));
            }
        }

        Assert.Equal(zones.Count, zones.Select(z => z.H3).Distinct().Count());
        var bbox = string.Create(System.Globalization.CultureInfo.InvariantCulture, $"{minLon},{minLat},{maxLon},{maxLat}");
        return new TestNeighborhood(id, bbox, zones);
    }
}
