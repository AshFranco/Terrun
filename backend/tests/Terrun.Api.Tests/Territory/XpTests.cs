using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Terrun.Api.Modules.Progression.Jobs;
using Terrun.Api.Tests.Identity;
using Terrun.Api.Tests.Persistence;
using Terrun.Domain.Progression;

namespace Terrun.Api.Tests.Territory;

// CTZ-51 (LLD §4.4, §4.5, RF-24, D-44): XP of distance, conquest, dominion and steal, the level, /me/xp, the reversal
// when an activity is deleted (MT-13) and the reconciliation that pays what is missing. XP never paid twice.
// A route through every sub-cell of a zone is about 1.5 km (15 XP) and worth 7 points
[Collection(MigratedDatabaseCollection.Name)]
public sealed class XpTests(MigratedDatabaseFixture database) : IAsyncLifetime
{
    private AuthTestApp _app = null!;
    private (Guid Id, string Token) _a;
    private (Guid Id, string Token) _b;

    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    public async ValueTask InitializeAsync()
    {
        _app = new AuthTestApp(database);
        _a = await RegisterAsync();
        _b = await RegisterAsync();
    }

    public ValueTask DisposeAsync() => _app.DisposeAsync();

    // MT-07 (+50 XP of the conquest) and the dominion (+30): the first runner of a zone gets distance + conquest + ownership
    [Fact]
    [Trait("Case", "MT-07")]
    public async Task Run_FirstRunnerConquersAndOwnsAZone_EarnsDistanceConquestAndOwnershipXp()
    {
        var zone = TestZone.Fresh();
        var activity = await TerritoryTestKit.RunAsync(_app, _a.Token, zone.Centers, 40, TestZone.AllSubCells);
        var distanceXp = (int)Math.Floor((double)activity.DistanceM!.Value * 10 / 1000);

        // Medals (CTZ-70) are checked in GamificationTests
        var movements = (await MovementsAsync(_a.Id)).Where(m => m.Reason != XpReason.Achievement).ToList();
        var medalXp = (await MovementsAsync(_a.Id)).Where(m => m.Reason == XpReason.Achievement).Sum(m => m.Amount);

        Assert.Equal(
            [(XpReason.Distance, distanceXp), (XpReason.Conquest, 50), (XpReason.Ownership, 30)],
            movements.Select(m => (m.Reason, m.Amount)).Order());
        Assert.All(movements, m => Assert.Equal(activity.Id, m.ActivityId));
        Assert.Equal(distanceXp + 80 + medalXp, activity.XpEarned);
        Assert.Equal(distanceXp + 80 + medalXp, await TotalXpAsync(_a.Id));
    }

    // MT-10: B steals the zone from A: +40 XP of the steal for B; A keeps what it earned
    [Fact]
    [Trait("Case", "MT-10")]
    public async Task Run_ChallengerStealsTheZone_EarnsStealXp()
    {
        var zone = TestZone.Fresh();
        await TerritoryTestKit.RunAsync(_app, _a.Token, zone.Centers, 40, TestZone.AllSubCells);
        await TerritoryTestKit.RunAsync(_app, _b.Token, zone.Centers, 38, TestZone.AllSubCells);
        var stealing = await TerritoryTestKit.RunAsync(_app, _b.Token, zone.Centers, 36, TestZone.AllSubCells);

        var steal = Assert.Single(await MovementsAsync(_b.Id), m => m.Reason == XpReason.Steal);

        Assert.Equal((40, stealing.Id), (steal.Amount, steal.ActivityId));
        Assert.DoesNotContain(await MovementsAsync(_b.Id), m => m.Reason == XpReason.Ownership);
        Assert.Single(await MovementsAsync(_a.Id), m => m.Reason == XpReason.Ownership);
    }

    // MT-13 (XP): deleting the activity that conquered takes back its distance and conquest XP; the ownership XP stays
    [Fact]
    [Trait("Case", "MT-13")]
    public async Task Delete_ActivityThatConquered_RevertsDistanceAndConquestXp()
    {
        var zone = TestZone.Fresh();
        var first = await TerritoryTestKit.RunAsync(_app, _a.Token, zone.Centers, 40, 1, 0, 2, 0, 3);
        var second = await TerritoryTestKit.RunAsync(_app, _a.Token, zone.Centers, 38, 0, 4, 0, 4);
        var before = await TotalXpAsync(_a.Id);

        var request = new HttpRequestMessage(HttpMethod.Delete, $"/api/v1/activities/{second.Id}");
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", _a.Token);
        Assert.Equal(HttpStatusCode.NoContent, (await _app.Client.SendAsync(request, Ct)).StatusCode);

        var adjustments = (await MovementsAsync(_a.Id)).Where(m => m.Reason == XpReason.Adjustment).Select(m => m.Amount).Order().ToList();
        var secondDistanceXp = (int)Math.Floor((double)second.DistanceM!.Value * 10 / 1000);
        Assert.Equal(new[] { -50, -secondDistanceXp }.Order(), adjustments);
        Assert.Equal(before - 50 - secondDistanceXp, await TotalXpAsync(_a.Id));
        Assert.Single(await MovementsAsync(_a.Id), m => m.Reason == XpReason.Ownership);
        Assert.Equal(first.XpEarned, (await MovementsAsync(_a.Id)).Where(m => m.ActivityId == first.Id).Sum(m => m.Amount));
    }

    // Criterion of CTZ-51: never paid twice. The reconciliation pays what was earned before CTZ-51 (simulated by removing
    // the grants) and running it again pays nothing
    [Fact]
    public async Task Reconcile_GrantsMissing_PaysThemOnceAndFixesTheLevel()
    {
        var zone = TestZone.Fresh();
        await TerritoryTestKit.RunAsync(_app, _a.Token, zone.Centers, 40, TestZone.AllSubCells);
        var expected = await TotalXpAsync(_a.Id);
        await _app.QueryAsync(async db =>
        {
            await db.XpTransactions.Where(t => t.UserId == _a.Id).ExecuteDeleteAsync(Ct);
            return await db.UserStats.Where(s => s.UserId == _a.Id)
                .ExecuteUpdateAsync(set => set.SetProperty(s => s.TotalXp, 0).SetProperty(s => s.Level, (short)1), Ct);
        });

        await RunReconciliationAsync();
        await RunReconciliationAsync();

        Assert.Equal(expected, await TotalXpAsync(_a.Id));
        Assert.Equal(new Terrun.Engine.Progression.LevelCurve(100, 1.5).LevelFor(expected), await LevelAsync(_a.Id));
    }

    // P-24 and CTZ-57: the level and the bar to the next one come from the curve of the seed (D-44)
    [Fact]
    public async Task MyXp_RunnerWithXp_ShowsLevelProgressAndMovementsNewestFirst()
    {
        var zone = TestZone.Fresh();
        await TerritoryTestKit.RunAsync(_app, _a.Token, zone.Centers, 40, TestZone.AllSubCells);
        await TerritoryTestKit.RunAsync(_app, _a.Token, TestZone.Fresh().Centers, 38, TestZone.AllSubCells);

        var page1 = await GetAsync("/api/v1/me/xp?limit=2");
        var page2 = await GetAsync($"/api/v1/me/xp?limit=2&cursor={page1.GetProperty("nextCursor").GetString()}");
        var total = page1.GetProperty("totalXp").GetInt32();

        Assert.Equal(await TotalXpAsync(_a.Id), total);
        var curve = new Terrun.Engine.Progression.LevelCurve(100, 1.5);
        var level = curve.LevelFor(total);
        Assert.Equal(level, page1.GetProperty("level").GetInt32());
        Assert.Equal((curve.XpForLevel(level), curve.XpForLevel(level + 1)), (page1.GetProperty("currentLevelXp").GetInt32(), page1.GetProperty("nextLevelXp").GetInt32()));
        Assert.Equal(2, page1.GetProperty("items").GetArrayLength());
        // Two runs in two new zones: distance + conquest + ownership each = 6 movements, 2 per page
        Assert.Equal(2, page2.GetProperty("items").GetArrayLength());
        Assert.Equal(JsonValueKind.String, page2.GetProperty("nextCursor").ValueKind);
        var dates = page1.GetProperty("items").EnumerateArray().Concat(page2.GetProperty("items").EnumerateArray())
            .Select(i => i.GetProperty("createdAt").GetDateTimeOffset()).ToList();
        Assert.Equal(dates.OrderDescending(), dates);
    }

    [Theory]
    [InlineData("limit=0")]
    [InlineData("limit=51")]
    [InlineData("cursor=0")]
    public async Task MyXp_InvalidQuery_Returns400(string query)
    {
        var request = new HttpRequestMessage(HttpMethod.Get, $"/api/v1/me/xp?{query}");
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", _a.Token);

        Assert.Equal(HttpStatusCode.BadRequest, (await _app.Client.SendAsync(request, Ct)).StatusCode);
    }

    private async Task RunReconciliationAsync()
    {
        await using var scope = _app.Services.CreateAsyncScope();
        await scope.ServiceProvider.GetServices<Terrun.Api.Jobs.IScheduledJob>().OfType<XpReconciliationJob>().Single().RunAsync(Ct);
    }

    private Task<List<XpTransaction>> MovementsAsync(Guid userId) =>
        _app.QueryAsync(db => db.XpTransactions.AsNoTracking().Where(t => t.UserId == userId).ToListAsync(Ct));

    private Task<int> TotalXpAsync(Guid userId) =>
        _app.QueryAsync(db => db.UserStats.Where(s => s.UserId == userId).Select(s => s.TotalXp).SingleAsync(Ct));

    private Task<short> LevelAsync(Guid userId) =>
        _app.QueryAsync(db => db.UserStats.Where(s => s.UserId == userId).Select(s => s.Level).SingleAsync(Ct));

    private async Task<JsonElement> GetAsync(string url)
    {
        var request = new HttpRequestMessage(HttpMethod.Get, url);
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", _a.Token);
        var response = await _app.Client.SendAsync(request, Ct);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return await response.Content.ReadFromJsonAsync<JsonElement>(Ct);
    }

    private async Task<(Guid, string)> RegisterAsync()
    {
        var session = await _app.RegisterOkAsync(AuthTestApp.NewEmail());
        return (session.GetProperty("user").GetProperty("id").GetGuid(), session.GetProperty("accessToken").GetString()!);
    }
}
