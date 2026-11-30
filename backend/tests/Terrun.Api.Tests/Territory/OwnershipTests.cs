using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Terrun.Api.Modules.Activities.Processing;
using Terrun.Api.Modules.Territory.Jobs;
using Terrun.Api.Tests.Activities;
using Terrun.Api.Tests.Identity;
using Terrun.Api.Tests.Persistence;
using Terrun.Domain.Territory;

namespace Terrun.Api.Tests.Territory;

// CTZ-50 (LLD §4.3, §9, RF-22, D-43): the 30-day dominion. Each route through every sub-cell is worth 7 points; 3 points
// own a zone. Every test uses zones of its own (TestZone.Fresh)
[Collection(MigratedDatabaseCollection.Name)]
public sealed class OwnershipTests(MigratedDatabaseFixture database) : IAsyncLifetime
{
    private AuthTestApp _app = null!;
    private Runner _a = null!;
    private Runner _b = null!;

    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    public async ValueTask InitializeAsync()
    {
        _app = new AuthTestApp(database);
        _a = await RegisterAsync();
        _b = await RegisterAsync();
    }

    public ValueTask DisposeAsync() => _app.DisposeAsync();

    // MT-10: B gets more points than the owner A -> stolen, owner = B; the event is the source of A's notification
    // (CTZ-62) and B's XP (CTZ-51)
    [Fact]
    [Trait("Case", "MT-10")]
    public async Task Run_ChallengerOvertakesTheOwner_StealsTheZone()
    {
        var zone = TestZone.Fresh();
        await RunAsync(_a, zone, 40, TestZone.AllSubCells);
        await RunAsync(_b, zone, 38, TestZone.AllSubCells);
        var stealing = await RunAsync(_b, zone, 36, TestZone.AllSubCells);

        var ownership = await OwnershipAsync(zone);
        var stolen = Assert.Single(await EventsAsync(zone, ZoneEventType.Stolen));

        Assert.Equal((_b.Id, 14), (ownership.OwnerId, ownership.OwnerPoints));
        Assert.Equal((_b.Id, _a.Id, stealing.Id, 14), (stolen.UserId, stolen.PreviousOwnerId, stolen.ActivityId, stolen.Points));
        Assert.Equal((0, 0), await StatsAsync(_a));
        Assert.Equal((1, 1), await StatsAsync(_b));
    }

    // MT-11: a tie keeps the owner
    [Fact]
    [Trait("Case", "MT-11")]
    public async Task Run_ChallengerTiesTheOwner_OwnerKeepsTheZone()
    {
        var zone = TestZone.Fresh();
        await RunAsync(_a, zone, 40, TestZone.AllSubCells);
        await RunAsync(_b, zone, 38, TestZone.AllSubCells);

        var ownership = await OwnershipAsync(zone);

        Assert.Equal((_a.Id, 7), (ownership.OwnerId, ownership.OwnerPoints));
        Assert.Empty(await EventsAsync(zone, ZoneEventType.Stolen));
        Assert.Equal((1, 0), await StatsAsync(_a));
    }

    // MT-12: 31 days later the owner's points left the window; the nightly job takes the zone (lost_inactivity)
    [Fact]
    [Trait("Case", "MT-12")]
    public async Task NightlyJob_OwnerPointsLeftTheWindow_LosesTheZoneForInactivity()
    {
        var zone = TestZone.Fresh();
        await RunAsync(_a, zone, 40, TestZone.AllSubCells);

        _app.Clock.Advance(TimeSpan.FromDays(31));
        await RunNightlyJobAsync();

        var ownership = await OwnershipAsync(zone);
        var lost = Assert.Single(await EventsAsync(zone, ZoneEventType.LostInactivity));
        Assert.Null(ownership.OwnerId);
        Assert.Equal((_a.Id, (Guid?)null), (lost.PreviousOwnerId, lost.UserId));
        Assert.Equal((0, 0), await StatsAsync(_a));

        // Repeating the job changes nothing
        await RunNightlyJobAsync();
        Assert.Single(await EventsAsync(zone, ZoneEventType.LostInactivity));
    }

    // MT-12 (second branch): when the owner's points leave the window, a rival over the minimum steals the zone
    [Fact]
    [Trait("Case", "MT-12")]
    public async Task NightlyJob_OwnerPointsLeftTheWindowAndARivalHasPoints_RivalStealsTheZone()
    {
        var zone = TestZone.Fresh();
        await RunAsync(_a, zone, 40 + (10 * 24), TestZone.AllSubCells);
        await RunAsync(_a, zone, 38 + (10 * 24), TestZone.AllSubCells);
        await RunAsync(_b, zone, 36, TestZone.AllSubCells);
        Assert.Equal(_a.Id, (await OwnershipAsync(zone)).OwnerId);

        _app.Clock.Advance(TimeSpan.FromDays(22));
        await RunNightlyJobAsync();

        Assert.Equal((_b.Id, 7), ((await OwnershipAsync(zone)).OwnerId, (await OwnershipAsync(zone)).OwnerPoints));
        Assert.Equal(_a.Id, Assert.Single(await EventsAsync(zone, ZoneEventType.Stolen)).PreviousOwnerId);
    }

    // RF-19: a conquest is permanent, the dominion is not. A run of 32 days ago conquers the zone, but its points are
    // already out of the 30-day window, so nobody owns it and the map shows it as conquered
    [Fact]
    public async Task Detail_ConqueredZoneWithoutPointsInTheWindow_IsShownAsConquered()
    {
        var zone = TestZone.Fresh();
        await RunAsync(_a, zone, 32 * 24, TestZone.AllSubCells);

        var request = new HttpRequestMessage(HttpMethod.Get, $"/api/v1/zones/{zone.Hex}");
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", _a.Token);
        var detail = await (await _app.Client.SendAsync(request, Ct)).Content.ReadFromJsonAsync<System.Text.Json.JsonElement>(Ct);

        Assert.Equal("conquered", detail.GetProperty("status").GetString());
        Assert.Equal(System.Text.Json.JsonValueKind.Null, detail.GetProperty("owner").ValueKind);
        Assert.Equal(0, detail.GetProperty("top").GetArrayLength());
        Assert.Null((await OwnershipAsync(zone)).OwnerId);
    }

    // LLD §4.5 and MT-13: deleting the activity that gave B the lead (4 + 7 = 11 over A's 7) leaves B with 4, so A takes
    // the zone back (a change of owner is a steal, as in the nightly job). With a tie B would keep it (MT-11)
    [Fact]
    [Trait("Case", "MT-13")]
    public async Task Delete_ActivityThatStoleTheZone_GivesItBackToThePreviousOwner()
    {
        var zone = TestZone.Fresh();
        await RunAsync(_a, zone, 40, TestZone.AllSubCells);
        await RunAsync(_b, zone, 38, 1, 0, 2, 0, 3);
        var stealing = await RunAsync(_b, zone, 36, TestZone.AllSubCells);
        Assert.Equal(_b.Id, (await OwnershipAsync(zone)).OwnerId);

        var request = new HttpRequestMessage(HttpMethod.Delete, $"/api/v1/activities/{stealing.Id}");
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", _b.Token);
        Assert.Equal(HttpStatusCode.NoContent, (await _app.Client.SendAsync(request, Ct)).StatusCode);

        var ownership = await OwnershipAsync(zone);
        Assert.Equal((_a.Id, 7), (ownership.OwnerId, ownership.OwnerPoints));
        Assert.Equal(_b.Id, (await EventsAsync(zone, ZoneEventType.Stolen)).OrderBy(e => e.Id).Last().PreviousOwnerId);
        Assert.Equal((1, 1), await StatsAsync(_a));
        Assert.Equal((0, 1), await StatsAsync(_b));
    }

    // Criterion of CTZ-50: two activities of two runners processed at the same time in the same zone. Whatever the order,
    // the runner with more points ends as the owner and the counters add up (no lost update, no deadlock)
    [Fact]
    public async Task Process_TwoActivitiesInTheSameZoneAtOnce_EndWithOneConsistentOwner()
    {
        await using var app = new AuthTestApp(database, ActivityTestServices.RemoveQueueWorker);
        var a = await RegisterAsync(app);
        var b = await RegisterAsync(app);

        for (var round = 0; round < 5; round++)
        {
            var zone = TestZone.Fresh();
            var hours = 40 + (round * 10);
            var first = await TerritoryTestKit.UploadAsync(app, b.Token, zone.Centers, hours, TestZone.AllSubCells);
            await ProcessAsync(app, first);
            var fromA = await TerritoryTestKit.UploadAsync(app, a.Token, zone.Centers, hours - 2, TestZone.AllSubCells);
            var fromB = await TerritoryTestKit.UploadAsync(app, b.Token, zone.Centers, hours - 4, [1, 0, 2, 0, 3]);

            await Task.WhenAll(ProcessAsync(app, fromA), ProcessAsync(app, fromB));

            var ownership = await app.QueryAsync(db => db.ZoneOwnerships.AsNoTracking().SingleAsync(o => o.ZoneH3 == zone.H3, Ct));
            Assert.Equal((b.Id, 11), (ownership.OwnerId, ownership.OwnerPoints));
            Assert.Equal(1, await app.QueryAsync(db => db.ZoneEvents.CountAsync(e => e.ZoneH3 == zone.H3 && e.Type == ZoneEventType.OwnershipGained, Ct)));
            Assert.Equal(0, await app.QueryAsync(db => db.ZoneEvents.CountAsync(e => e.ZoneH3 == zone.H3 && e.Type == ZoneEventType.Stolen, Ct)));
        }

        Assert.Equal(0, await app.QueryAsync(db => db.UserStats.Where(s => s.UserId == a.Id).Select(s => s.ZonesOwned).SingleAsync(Ct)));
        Assert.Equal(5, await app.QueryAsync(db => db.UserStats.Where(s => s.UserId == b.Id).Select(s => s.ZonesOwned).SingleAsync(Ct)));
    }

    private static async Task ProcessAsync(AuthTestApp app, Guid activityId)
    {
        await using var scope = app.Services.CreateAsyncScope();
        Assert.True(await scope.ServiceProvider.GetRequiredService<ActivityProcessor>().ProcessAsync(activityId, Ct));
    }

    private async Task RunNightlyJobAsync()
    {
        await using var scope = _app.Services.CreateAsyncScope();
        await scope.ServiceProvider.GetServices<Terrun.Api.Jobs.IScheduledJob>().OfType<NightlyOwnershipJob>().Single().RunAsync(Ct);
    }

    private Task<Domain.Activities.Activity> RunAsync(Runner runner, TestZone zone, int hoursAgo, params int[] positions) =>
        TerritoryTestKit.RunAsync(_app, runner.Token, zone.Centers, hoursAgo, positions);

    private Task<ZoneOwnership> OwnershipAsync(TestZone zone) =>
        _app.QueryAsync(db => db.ZoneOwnerships.AsNoTracking().SingleAsync(o => o.ZoneH3 == zone.H3, Ct));

    private Task<List<ZoneEvent>> EventsAsync(TestZone zone, ZoneEventType type) =>
        _app.QueryAsync(db => db.ZoneEvents.AsNoTracking().Where(e => e.ZoneH3 == zone.H3 && e.Type == type).ToListAsync(Ct));

    // (zones owned, total steals) of user_stats
    private async Task<(int, int)> StatsAsync(Runner runner)
    {
        var stats = await _app.QueryAsync(db => db.UserStats.AsNoTracking().Where(s => s.UserId == runner.Id)
            .Select(s => new { s.ZonesOwned, s.TotalSteals }).SingleAsync(Ct));
        return (stats.ZonesOwned, stats.TotalSteals);
    }

    private Task<Runner> RegisterAsync() => RegisterAsync(_app);

    private static async Task<Runner> RegisterAsync(AuthTestApp app)
    {
        var session = await app.RegisterOkAsync(AuthTestApp.NewEmail());
        return new Runner(session.GetProperty("user").GetProperty("id").GetGuid(), session.GetProperty("accessToken").GetString()!);
    }

    private sealed record Runner(Guid Id, string Token);
}
