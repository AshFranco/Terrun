using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Terrun.Api.Tests.Identity;
using Terrun.Api.Tests.Persistence;
using Terrun.Api.Tests.Territory;
using Terrun.Engine.Tracks;

namespace Terrun.Api.Tests.Feed;

// CTZ-61 (LLD §3.2 M6, §7.2, RF-09, D-46): the community feed while "follow" does not exist. Criterion: no response of
// the feed shows the first or the last 200 m of someone else's route
[Collection(MigratedDatabaseCollection.Name)]
public sealed class FeedTests(MigratedDatabaseFixture database) : IAsyncLifetime
{
    private AuthTestApp _app = null!;
    private (Guid Id, string Token, string Handle) _a;
    private (Guid Id, string Token, string Handle) _b;

    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    public async ValueTask InitializeAsync()
    {
        _app = new AuthTestApp(database);
        _a = await RegisterAsync();
        _b = await RegisterAsync();

        // The feed is global and the database is shared with other tests (some move their clock a month ahead): one year
        // ahead, the items of these tests are the newest. The access tokens were issued before, so they stay valid
        _app.Clock.Advance(TimeSpan.FromDays(365));
    }

    public ValueTask DisposeAsync() => _app.DisposeAsync();

    // A public run of A appears to B with its route trimmed, plus A's conquest and dominion; A sees the route complete
    [Fact]
    public async Task Feed_PublicRunOfAnotherRunner_ShowsTheRunTrimmedAndItsTerritory()
    {
        var zone = TestZone.Fresh();
        var activity = await TerritoryTestKit.RunAsync(_app, _a.Token, zone.Centers, 3, TestZone.AllSubCells);
        await MakePublicAsync(_a.Token, activity.Id);

        var seenByB = await ItemsOfAsync(_b.Token, _a.Id);
        var run = seenByB.Single(i => i.GetProperty("kind").GetString() == "activity");
        var route = run.GetProperty("activity").GetProperty("route");
        var ownRoute = (await ItemsOfAsync(_a.Token, _a.Id)).Single(i => i.GetProperty("kind").GetString() == "activity")
            .GetProperty("activity").GetProperty("route");

        Assert.Equal(activity.Id, run.GetProperty("activity").GetProperty("id").GetGuid());
        Assert.Equal(_a.Handle, run.GetProperty("runner").GetProperty("handle").GetString());
        Assert.Equal(["id", "handle"], run.GetProperty("runner").EnumerateObject().Select(p => p.Name));
        Assert.True(route.GetProperty("properties").GetProperty("isTrimmed").GetBoolean());
        Assert.False(ownRoute.GetProperty("properties").GetProperty("isTrimmed").GetBoolean());
        AssertTrimmed(ownRoute, route, trimM: 200);

        var conquest = seenByB.Single(i => i.GetProperty("kind").GetString() == "conquest");
        Assert.Equal(zone.Hex, conquest.GetProperty("zone").GetProperty("h3").GetString());
        Assert.Contains(seenByB, i => i.GetProperty("kind").GetString() == "ownership_gained" && i.GetProperty("zone").GetProperty("h3").GetString() == zone.Hex);
    }

    // A steal shows who took the zone and from whom
    [Fact]
    public async Task Feed_Steal_ShowsTheRunnerAndThePreviousOwner()
    {
        var zone = TestZone.Fresh();
        await TerritoryTestKit.RunAsync(_app, _a.Token, zone.Centers, 9, TestZone.AllSubCells);
        await TerritoryTestKit.RunAsync(_app, _b.Token, zone.Centers, 8, TestZone.AllSubCells);
        await TerritoryTestKit.RunAsync(_app, _b.Token, zone.Centers, 7, TestZone.AllSubCells);

        var steal = (await ItemsOfAsync(_a.Token, _b.Id)).Single(i => i.GetProperty("kind").GetString() == "zone_stolen");

        Assert.Equal(zone.Hex, steal.GetProperty("zone").GetProperty("h3").GetString());
        Assert.Equal(_a.Handle, steal.GetProperty("previousOwner").GetProperty("handle").GetString());
    }

    // "followers" and "private" activities are only in their owner's feed (D-38); a private profile shows no activity to
    // others, here or in /activities/{id} (§7.2, D-46), but its territory stays public
    [Fact]
    public async Task Feed_NonPublicActivityOrPrivateProfile_IsOnlyInTheOwnersFeed()
    {
        var zone = TestZone.Fresh();
        var followersOnly = await TerritoryTestKit.RunAsync(_app, _a.Token, zone.Centers, 12, TestZone.AllSubCells);
        var other = TestZone.Fresh();
        var ofPrivateProfile = await TerritoryTestKit.RunAsync(_app, _b.Token, other.Centers, 11, TestZone.AllSubCells);
        await MakePublicAsync(_b.Token, ofPrivateProfile.Id);
        var patch = new HttpRequestMessage(HttpMethod.Patch, "/api/v1/me/profile") { Content = JsonContent.Create(new { isPrivate = true }) };
        patch.Headers.Authorization = new AuthenticationHeaderValue("Bearer", _b.Token);
        Assert.Equal(HttpStatusCode.OK, (await _app.Client.SendAsync(patch, Ct)).StatusCode);

        Assert.DoesNotContain(await ItemsOfAsync(_b.Token, _a.Id), i => i.GetProperty("kind").GetString() == "activity");
        Assert.Contains(await ItemsOfAsync(_a.Token, _a.Id), i => i.GetProperty("kind").GetString() == "activity"
            && i.GetProperty("activity").GetProperty("id").GetGuid() == followersOnly.Id);

        var bSeenByA = await ItemsOfAsync(_a.Token, _b.Id);
        Assert.DoesNotContain(bSeenByA, i => i.GetProperty("kind").GetString() == "activity");
        Assert.Contains(bSeenByA, i => i.GetProperty("kind").GetString() == "conquest");
        Assert.Equal(HttpStatusCode.NotFound, (await SendAsync(_a.Token, $"/api/v1/activities/{ofPrivateProfile.Id}")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await SendAsync(_b.Token, $"/api/v1/activities/{ofPrivateProfile.Id}")).StatusCode);
    }

    // Walking the feed one item at a time gives exactly the same sequence as one page, including items at the same
    // instant (a run and its conquest share it), with no repeats and no gaps
    [Fact]
    public async Task Feed_PagedOneByOne_MatchesASinglePage()
    {
        var zone = TestZone.Fresh();
        var activity = await TerritoryTestKit.RunAsync(_app, _a.Token, zone.Centers, 2, TestZone.AllSubCells);
        await MakePublicAsync(_a.Token, activity.Id);

        var single = (await GetAsync(_b.Token, "/api/v1/feed?limit=15")).GetProperty("items").EnumerateArray()
            .Select(i => i.GetProperty("id").GetString()).ToList();
        var walked = new List<string?>();
        string? cursor = null;
        for (var i = 0; i < 15; i++)
        {
            var page = await GetAsync(_b.Token, cursor is null ? "/api/v1/feed?limit=1" : $"/api/v1/feed?limit=1&cursor={cursor}");
            walked.AddRange(page.GetProperty("items").EnumerateArray().Select(x => x.GetProperty("id").GetString()));
            cursor = page.GetProperty("nextCursor").GetString();
            if (cursor is null)
            {
                break;
            }
        }

        Assert.Equal(single, walked);
        Assert.Equal(walked.Distinct().Count(), walked.Count);
        var times = (await GetAsync(_b.Token, "/api/v1/feed?limit=50")).GetProperty("items").EnumerateArray()
            .Select(i => i.GetProperty("occurredAt").GetDateTimeOffset()).ToList();
        Assert.Equal(times.OrderDescending(), times);
    }

    [Theory]
    [InlineData("limit=0")]
    [InlineData("limit=51")]
    [InlineData("cursor=not-a-cursor")]
    public async Task Feed_InvalidQuery_Returns400(string query)
    {
        Assert.Equal(HttpStatusCode.BadRequest, (await SendAsync(_a.Token, $"/api/v1/feed?{query}")).StatusCode);
    }

    // The trimmed route starts and ends at least trimM meters (along the route) away from the complete one
    private static void AssertTrimmed(JsonElement complete, JsonElement trimmed, int trimM)
    {
        var full = Coordinates(complete);
        var cut = Coordinates(trimmed);
        Assert.True(cut.Count >= 2);
        Assert.True(cut.Count <= full.Count + 2);
        Assert.True(AlongRoute(full, cut[0]) >= trimM - 1, "The trimmed route starts inside the first 200 m");
        Assert.True(Length(full) - AlongRoute(full, cut[^1]) >= trimM - 1, "The trimmed route ends inside the last 200 m");
    }

    private static List<(double Lat, double Lon)> Coordinates(JsonElement route) =>
        [.. route.GetProperty("geometry").GetProperty("coordinates").EnumerateArray().Select(c => (c[1].GetDouble(), c[0].GetDouble()))];

    private static double Length(List<(double Lat, double Lon)> points) =>
        points.Zip(points.Skip(1)).Sum(p => Geo.HaversineM(p.First.Lat, p.First.Lon, p.Second.Lat, p.Second.Lon));

    // Distance along the complete route to the point of it closest to `point`
    private static double AlongRoute(List<(double Lat, double Lon)> route, (double Lat, double Lon) point)
    {
        var (best, bestAlong, along) = (double.MaxValue, 0.0, 0.0);
        for (var i = 0; i < route.Count - 1; i++)
        {
            var leg = Geo.HaversineM(route[i].Lat, route[i].Lon, route[i + 1].Lat, route[i + 1].Lon);
            for (var s = 0; s <= 100; s++)
            {
                var t = s / 100.0;
                var (lat, lon) = (route[i].Lat + ((route[i + 1].Lat - route[i].Lat) * t), route[i].Lon + ((route[i + 1].Lon - route[i].Lon) * t));
                var distance = Geo.HaversineM(lat, lon, point.Lat, point.Lon);
                if (distance < best)
                {
                    (best, bestAlong) = (distance, along + (leg * t));
                }
            }

            along += leg;
        }

        return bestAlong;
    }

    // Only the items of one runner, so items of other tests in the shared database do not matter
    private async Task<List<JsonElement>> ItemsOfAsync(string token, Guid runnerId) =>
        [.. (await GetAsync(token, "/api/v1/feed?limit=50")).GetProperty("items").EnumerateArray()
            .Where(i => i.GetProperty("runner").GetProperty("id").GetGuid() == runnerId)];

    private async Task MakePublicAsync(string token, Guid activityId)
    {
        var patch = new HttpRequestMessage(HttpMethod.Patch, $"/api/v1/activities/{activityId}") { Content = JsonContent.Create(new { visibility = "public" }) };
        patch.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        Assert.Equal(HttpStatusCode.OK, (await _app.Client.SendAsync(patch, Ct)).StatusCode);
    }

    private async Task<JsonElement> GetAsync(string token, string url)
    {
        var response = await SendAsync(token, url);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return await response.Content.ReadFromJsonAsync<JsonElement>(Ct);
    }

    private Task<HttpResponseMessage> SendAsync(string token, string url)
    {
        var request = new HttpRequestMessage(HttpMethod.Get, url);
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        return _app.Client.SendAsync(request, Ct);
    }

    private async Task<(Guid, string, string)> RegisterAsync()
    {
        var session = await _app.RegisterOkAsync(AuthTestApp.NewEmail());
        var id = session.GetProperty("user").GetProperty("id").GetGuid();
        var handle = await _app.QueryAsync(db => Microsoft.EntityFrameworkCore.EntityFrameworkQueryableExtensions.SingleAsync(
            db.Profiles.Where(p => p.UserId == id).Select(p => p.Handle), Ct));
        return (id, session.GetProperty("accessToken").GetString()!, handle);
    }
}
