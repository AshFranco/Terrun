using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Nodes;
using Microsoft.EntityFrameworkCore;
using Terrun.Api.Modules.Territory.Services;
using Terrun.Api.Tests.Identity;
using Terrun.Api.Tests.Persistence;
using Terrun.Domain.Identity;
using Terrun.Domain.Notifications;
using Terrun.Domain.Territory;
using Terrun.Infrastructure.Persistence;

namespace Terrun.Api.Tests.Territory;

// #217 (LLD §3.3 and §4.3, D-75): an admin loads or corrects the boundaries of neighborhoods with a GeoJSON file. Each
// test draws its squares in the South Atlantic, where no other test creates zones, so the zones it reassigns are its own
[Collection(MigratedDatabaseCollection.Name)]
public sealed class NeighborhoodImportTests(MigratedDatabaseFixture database) : IAsyncLifetime
{
    private const string _url = "/api/v1/admin/neighborhoods/import";
    private const string _country = "ZZ";
    private const string _city = "Import City";

    // Half a side of the squares and the distance between the zones of the 3 x 3 grid, as in TestNeighborhood
    private const double _half = 0.02;
    private const double _step = 0.006;

    private AuthTestApp _app = null!;
    private Guid _adminId;
    private string _adminToken = null!;
    private (Guid Id, string Token) _runner;
    private int _hours = 200;

    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    public async ValueTask InitializeAsync()
    {
        _app = new AuthTestApp(database);
        (_adminId, _adminToken) = await AccountAsync(UserRole.Admin);
        _runner = await AccountAsync(UserRole.Runner);
    }

    public ValueTask DisposeAsync() => _app.DisposeAsync();

    // D-72: the id is the UUID v5 the CTZ-94 migration used, so the file of the 6 neighborhoods imported again changes
    // nothing, and the audit records who sent it
    [Fact]
    public async Task Import_TheCtz94File_ChangesNothing()
    {
        var file = await File.ReadAllTextAsync(Path.Combine(RepositoryRoot(), "docs", "producto", "barrios", "barrios-santo-domingo.geojson"), Ct);

        var response = await PostAsync(_adminToken, file);
        var body = await response.Content.ReadFromJsonAsync<JsonElement>(Ct);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(Guid.Parse("6f56133c-a569-5377-9199-c5d24b8f8ce2"), NeighborhoodBoundaries.IdFor("DO", "paraiso"));
        Assert.Equal(["paraiso", "serralles", "piantini", "naco", "evaristo-morales", "bella-vista"], Slugs(body, "unchanged"));
        Assert.Empty(Slugs(body, "created"));
        Assert.Empty(Slugs(body, "updated"));
        Assert.Equal(0, body.GetProperty("zonesReassigned").GetInt32());
        Assert.Equal(6, await _app.QueryAsync(db => db.Neighborhoods.CountAsync(n => n.Country == "DO", Ct)));
    }

    // A new neighborhood over zones that already exist: they take its id, city and country, and the runner who dominates
    // 3 of them gets the crown in the same request (an event without zone, as with the nightly job)
    [Fact]
    public async Task Import_NewNeighborhoodOverExistingZones_ReassignsThemAndGivesTheCrown()
    {
        var square = Square.Next();
        for (var i = 0; i < 3; i++)
        {
            await RunAsync(square.Zones[i]);
        }

        Assert.Null((await ZoneAsync(square.Zones[0])).NeighborhoodId);

        var body = await ImportOkAsync(Feature(square.Slug, "Barrio Importado", square.Envelope()));
        var id = NeighborhoodBoundaries.IdFor(_country, square.Slug);
        var zone = await ZoneAsync(square.Zones[0]);
        var ruler = await _app.QueryAsync(db => db.NeighborhoodRulers.AsNoTracking().SingleAsync(r => r.NeighborhoodId == id, Ct));
        var gained = await _app.QueryAsync(db => db.ZoneEvents.AsNoTracking().SingleAsync(e => e.NeighborhoodId == id && e.Type == ZoneEventType.RulerGained, Ct));
        var audit = await _app.QueryAsync(db => db.AuditLogs.AsNoTracking()
            .SingleAsync(a => a.Action == AuditTrail.NeighborhoodsImported && a.UserId == _adminId, Ct));

        Assert.Equal([square.Slug], Slugs(body, "created"));
        Assert.Equal(3, body.GetProperty("zonesReassigned").GetInt32());
        Assert.Equal((id, _city, _country), (zone.NeighborhoodId, zone.City, zone.Country));
        Assert.Equal((_runner.Id, 3), (ruler.RulerId, ruler.ZonesOwned));
        Assert.Equal((_runner.Id, (long?)null), (gained.UserId, gained.ZoneH3));
        Assert.Equal(1, await _app.QueryAsync(db => db.Notifications.CountAsync(n => n.UserId == _runner.Id && n.Type == NotificationType.NeighborhoodRulerGained, Ct)));
        Assert.Equal("neighborhood", audit.Entity);
        Assert.Contains(square.Slug, audit.Data);
    }

    // A corrected boundary that leaves two zones out: they lose their neighborhood, city and country, the crown falls
    // below the minimum and is lost. Sending the same file again changes nothing
    [Fact]
    public async Task Import_BoundaryShrinks_ZonesLeaveAndTheCrownIsLost()
    {
        var square = Square.Next();
        await ImportOkAsync(Feature(square.Slug, "Barrio Grande", square.Envelope()));
        for (var i = 0; i < 3; i++)
        {
            await RunAsync(square.Zones[i]);
        }

        var id = NeighborhoodBoundaries.IdFor(_country, square.Slug);
        Assert.Equal(_runner.Id, (await RulerAsync(id)).RulerId);

        // Only the first zone of the grid stays inside
        var small = square.EnvelopeAround(square.Zones[0], _step / 2);
        var body = await ImportOkAsync(Feature(square.Slug, "Barrio Chico", small));
        var again = await ImportOkAsync(Feature(square.Slug, "Barrio Chico", small));
        var left = await ZoneAsync(square.Zones[1]);
        var neighborhood = await _app.QueryAsync(db => db.Neighborhoods.AsNoTracking().SingleAsync(n => n.Id == id, Ct));

        Assert.Equal([square.Slug], Slugs(body, "updated"));
        Assert.Equal(2, body.GetProperty("zonesReassigned").GetInt32());
        Assert.Equal((null, null, null), (left.NeighborhoodId, left.City, left.Country));
        Assert.Equal(id, (await ZoneAsync(square.Zones[0])).NeighborhoodId);
        Assert.Equal("Barrio Chico", neighborhood.Name);
        Assert.Null((await RulerAsync(id)).RulerId);
        Assert.Single(await _app.QueryAsync(db => db.ZoneEvents.AsNoTracking().Where(e => e.NeighborhoodId == id && e.Type == ZoneEventType.RulerLost).ToListAsync(Ct)));
        Assert.Equal([square.Slug], Slugs(again, "unchanged"));
        Assert.Equal(0, again.GetProperty("zonesReassigned").GetInt32());
    }

    // Two neighborhoods that share more than a border would fight for the same zones: the whole file is refused and
    // nothing of it is saved, not even the neighborhoods before the wrong one
    [Fact]
    public async Task Import_OverlappingBoundary_Returns400AndSavesNothing()
    {
        var square = Square.Next();
        await ImportOkAsync(Feature(square.Slug, "Barrio Existente", square.Envelope()));
        var other = Square.Next();
        var overlapping = square.EnvelopeAround(square.Zones[4], _half);

        var response = await PostAsync(_adminToken, Collection(
            Feature(other.Slug, "Barrio Lejano", other.Envelope()),
            Feature(square.Slug + "-norte", "Barrio Encimado", overlapping)));
        var errors = await ErrorsAsync(response);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Contains($"Feature 1: the boundary overlaps the neighborhood {square.Slug}.", errors["features"]);
        Assert.False(await _app.QueryAsync(db => db.Neighborhoods.AnyAsync(n => n.Slug == other.Slug, Ct)));
    }

    [Theory]
    [InlineData("type", "Feature 0: type must be Feature.")]
    [InlineData("slug", "Feature 0: slug must be lowercase letters and digits joined by hyphens, such as bella-vista.")]
    [InlineData("country", "Feature 0: country must be the ISO 3166-1 alpha-2 code in capitals, such as DO.")]
    [InlineData("source", "Feature 0: source must be one, osm or manual.")]
    [InlineData("polygon", "Feature 0: geometry must be a MultiPolygon.")]
    [InlineData("open", "Feature 0: every ring must be closed (the last position equal to the first).")]
    [InlineData("bowtie", "Feature 0: geometry is not valid (it crosses itself or a hole leaves its polygon).")]
    [InlineData("repeated", "Feature 1: the slug is repeated in the file for the same country.")]
    public async Task Import_InvalidFile_Returns400(string problem, string message)
    {
        var square = Square.Next();
        var feature = Feature(square.Slug, "Barrio", square.Envelope());
        var features = new List<JsonObject> { feature };
        var ring = feature["geometry"]!["coordinates"]![0]![0]!.AsArray();
        switch (problem)
        {
            case "type": feature["type"] = "Polygon"; break;
            case "slug": feature["properties"]!["slug"] = "Bella Vista"; break;
            case "country": feature["properties"]!["country"] = "do"; break;
            case "source": feature["properties"]!["source"] = "google"; break;
            case "polygon": feature["geometry"]!["type"] = "Polygon"; break;
            case "open": ring.RemoveAt(ring.Count - 1); break;
            case "bowtie":
                // Corners 2 and 3 swapped: the ring crosses itself
                (ring[1], ring[2]) = (ring[2]!.DeepClone(), ring[1]!.DeepClone());
                break;
            case "repeated": features.Add(Feature(square.Slug, "Otro", Square.Next().Envelope())); break;
        }

        var response = await PostAsync(_adminToken, Collection([.. features]));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Contains(message, (await ErrorsAsync(response))["features"]);
    }

    [Fact]
    public async Task Import_ARunnerOrNoSession_IsRefused()
    {
        var file = Collection(Feature(Square.Next().Slug, "Barrio", Square.Next().Envelope()));

        Assert.Equal(HttpStatusCode.Forbidden, (await PostAsync(_runner.Token, file)).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await PostAsync(null, file)).StatusCode);
    }

    private async Task<JsonElement> ImportOkAsync(JsonObject feature)
    {
        var response = await PostAsync(_adminToken, Collection(feature));
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return await response.Content.ReadFromJsonAsync<JsonElement>(Ct);
    }

    private async Task<HttpResponseMessage> PostAsync(string? token, string json)
    {
        var request = new HttpRequestMessage(HttpMethod.Post, _url) { Content = new StringContent(json, System.Text.Encoding.UTF8, "application/json") };
        if (token is not null)
        {
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        }

        return await _app.Client.SendAsync(request, Ct);
    }

    private static async Task<Dictionary<string, string[]>> ErrorsAsync(HttpResponseMessage response) =>
        (await response.Content.ReadFromJsonAsync<JsonElement>(Ct)).GetProperty("errors").Deserialize<Dictionary<string, string[]>>()!;

    private static string[] Slugs(JsonElement body, string property) =>
        [.. body.GetProperty(property).EnumerateArray().Select(s => s.GetString()!)];

    private static string Collection(params JsonObject[] features) =>
        new JsonObject { ["type"] = "FeatureCollection", ["features"] = new JsonArray([.. features]) }.ToJsonString();

    private static JsonObject Feature(string slug, string name, JsonArray ring) => new()
    {
        ["type"] = "Feature",
        ["geometry"] = new JsonObject { ["type"] = "MultiPolygon", ["coordinates"] = new JsonArray(new JsonArray(ring.DeepClone())) },
        ["properties"] = new JsonObject
        {
            ["name"] = name,
            ["slug"] = slug,
            ["city"] = _city,
            ["country"] = _country,
            ["source"] = "manual",
            ["reference"] = "Ignored, as in the CTZ-94 file",
        },
    };

    private Task<Domain.Activities.Activity> RunAsync(TestZone zone) =>
        TerritoryTestKit.RunAsync(_app, _runner.Token, zone.Centers, _hours -= 2, TestZone.AllSubCells);

    private Task<Zone> ZoneAsync(TestZone zone) => _app.QueryAsync(db => db.Zones.AsNoTracking().SingleAsync(z => z.H3 == zone.H3, Ct));

    private Task<NeighborhoodRuler> RulerAsync(Guid id) =>
        _app.QueryAsync(db => db.NeighborhoodRulers.AsNoTracking().SingleAsync(r => r.NeighborhoodId == id, Ct));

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

    private static string RepositoryRoot()
    {
        var directory = new DirectoryInfo(AppContext.BaseDirectory);
        while (directory is not null && !Directory.Exists(Path.Combine(directory.FullName, "docs", "producto")))
        {
            directory = directory.Parent;
        }

        return directory?.FullName ?? throw new InvalidOperationException("The repository root was not found.");
    }

    // A square of about 4 km in the South Atlantic and the 9 zones of a 3 x 3 grid inside it
    private sealed record Square(string Slug, double Lat, double Lon, IReadOnlyList<TestZone> Zones)
    {
        // Farther apart than the side of a square (0.04), so only the overlaps a test draws on purpose exist
        private static readonly TestPlaces _places = new(South: -25, West: -20, Step: 0.1, Columns: 100);

        public static Square Next()
        {
            var (lat, lon) = _places.Next();
            var zones = new List<TestZone>();
            for (var row = -1; row <= 1; row++)
            {
                for (var column = -1; column <= 1; column++)
                {
                    zones.Add(TestZone.At(lat + (row * _step), lon + (column * _step)));
                }
            }

            return new Square($"import-{Guid.NewGuid():N}"[..30], lat, lon, zones);
        }

        public JsonArray Envelope() => Ring(Lat, Lon, _half);

        // A square of the given half side around the center of a zone of the grid
        public JsonArray EnvelopeAround(TestZone zone, double half)
        {
            var index = Zones.ToList().IndexOf(zone);
            return Ring(Lat + ((index / 3 - 1) * _step), Lon + ((index % 3 - 1) * _step), half);
        }

        private static JsonArray Ring(double lat, double lon, double half) =>
        [
            Position(lon - half, lat - half),
            Position(lon + half, lat - half),
            Position(lon + half, lat + half),
            Position(lon - half, lat + half),
            Position(lon - half, lat - half),
        ];

        private static JsonArray Position(double lon, double lat) =>
            [Math.Round(lon, 6, MidpointRounding.AwayFromZero), Math.Round(lat, 6, MidpointRounding.AwayFromZero)];
    }
}
