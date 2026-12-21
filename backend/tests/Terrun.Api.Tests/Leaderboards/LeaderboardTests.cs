using System.Globalization;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Terrun.Api.Jobs;
using Terrun.Api.Modules.Leaderboards.Jobs;
using Terrun.Api.Modules.Platform;
using Terrun.Api.Tests.Identity;
using Terrun.Api.Tests.Persistence;
using Terrun.Api.Tests.Territory;
using Terrun.Domain.Activities;
using Terrun.Domain.Clubs;
using Terrun.Domain.Identity;
using Terrun.Domain.Leaderboards;

namespace Terrun.Api.Tests.Leaderboards;

// LLD §3.3 (M9, RF-27, CTZ-42, D-78): the live and closed rankings. Other tests share the database and put runners in the
// global ranking, so the exact tables are checked in a neighborhood of this test and the global ones through "me"
[Collection(MigratedDatabaseCollection.Name)]
public sealed class LeaderboardTests(MigratedDatabaseFixture database) : IAsyncLifetime
{
    private const string _url = "/api/v1/leaderboards";

    private AuthTestApp _app = null!;
    private Runner _a = null!;
    private Runner _b = null!;
    private TestNeighborhood _hood = null!;
    private int _hours = 100;

    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    public async ValueTask InitializeAsync()
    {
        _app = new AuthTestApp(database);
        _a = await RegisterAsync();
        _b = await RegisterAsync();
        _hood = await TestNeighborhood.CreateAsync(_app);
    }

    public ValueTask DisposeAsync() => _app.DisposeAsync();

    // A dominates 2 zones of the neighborhood and B one: the table, the place of B outside the top and the zones conquered
    [Fact]
    public async Task Neighborhood_RanksTheZonesOfItsRunners()
    {
        await RunAsync(_a, _hood.Zones[0]);
        await RunAsync(_a, _hood.Zones[1]);
        await RunAsync(_b, _hood.Zones[2]);

        var owned = await GetAsync(_b, $"{_url}?metric=zones_owned&scope=neighborhood&ref={_hood.Id}&limit=1");
        var conquered = await GetAsync(_a, $"{_url}?metric=zones_conquered&period=all&scope=neighborhood&ref={_hood.Id}");

        Assert.Equal([(1, _a.Id, 2m)], Entries(owned));
        Assert.Equal(_a.Handle, owned.GetProperty("items")[0].GetProperty("runner").GetProperty("handle").GetString());
        Assert.Equal((2, 1m), Me(owned));
        Assert.Equal(("zones_owned", "week", "neighborhood"), (owned.GetProperty("metric").GetString(), owned.GetProperty("period").GetString(), owned.GetProperty("scope").GetString()));
        Assert.Equal([(1, _a.Id, 2m), (2, _b.Id, 1m)], Entries(conquered));
    }

    // A tie shares the rank, and a suspended runner leaves the ranking
    [Fact]
    public async Task Neighborhood_TieSharesTheRankAndSuspendedRunnersLeave()
    {
        await RunAsync(_a, _hood.Zones[0]);
        await RunAsync(_b, _hood.Zones[1]);

        var tie = await GetAsync(_a, $"{_url}?scope=neighborhood&ref={_hood.Id}");
        await _app.QueryAsync(db => db.Users.Where(u => u.Id == _b.Id).ExecuteUpdateAsync(set => set.SetProperty(u => u.Status, UserStatus.Suspended), Ct));
        var alone = await GetAsync(_a, $"{_url}?scope=neighborhood&ref={_hood.Id}");

        Assert.Equal([1, 1], Entries(tie).Select(e => e.Rank));
        Assert.Equal([(1, _a.Id, 1m)], Entries(alone));
    }

    // The global distance of the period adds up the processed runs; a runner with nothing has no place
    [Fact]
    public async Task Global_DistanceOfTheWeekIsTheSumOfTheRuns()
    {
        // Wednesday noon, so both runs fall inside the week even when the test runs just after Monday 00:00 AST
        MoveClockTo(NextWednesdayNoon(_app.Clock.GetUtcNow()));
        await RunAsync(_a, _hood.Zones[0], hoursAgo: 1);
        await RunAsync(_a, TestZone.Fresh(), hoursAgo: 2);
        var distance = await _app.QueryAsync(db => db.Activities
            .Where(a => a.UserId == _a.Id && a.Status == ActivityStatus.Processed)
            .SumAsync(a => a.DistanceM ?? 0, Ct));
        var weekStart = WeekStart(_app.Clock.GetUtcNow());

        var week = await GetAsync(_a, $"{_url}?metric=distance_m&period=week");
        var nothing = await GetAsync(_b, $"{_url}?metric=distance_m&period=all");
        var xp = await GetAsync(_a, $"{_url}?metric=xp&period=all");

        Assert.True(distance > 0);
        Assert.Equal(Math.Round(distance, 2), Me(week)!.Value.Value);
        Assert.Equal(weekStart, week.GetProperty("periodStart").GetDateTimeOffset());
        Assert.Equal(weekStart.AddDays(7), week.GetProperty("periodEnd").GetDateTimeOffset());
        Assert.Equal(JsonValueKind.Null, nothing.GetProperty("me").ValueKind);
        Assert.True(Me(xp)!.Value.Value > 0);
    }

    // The job saves the week that closed; its history keeps the ranking even after it changes, and running the job
    // again saves nothing twice
    [Fact]
    public async Task SnapshotJob_SavesTheClosedWeekForTheHistory()
    {
        // Wednesday noon of the next week, so both runs fall inside one week whatever day the test runs
        MoveClockTo(NextWednesdayNoon(_app.Clock.GetUtcNow()));
        await RunAsync(_a, _hood.Zones[0], hoursAgo: 2);
        await RunAsync(_a, _hood.Zones[1], hoursAgo: 4);
        await RunAsync(_b, _hood.Zones[2], hoursAgo: 6);
        var week = WeekStart(_app.Clock.GetUtcNow());

        _app.Clock.Advance(TimeSpan.FromDays(7));
        await RunJobAsync();
        var saved = await _app.QueryAsync(db => db.LeaderboardSnapshots.CountAsync(Ct));
        await RunJobAsync();
        await RunAsync(_b, _hood.Zones[3], hoursAgo: 2);
        await RunAsync(_b, _hood.Zones[4], hoursAgo: 4);

        var start = GameCalendar.DayOf(week).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
        var history = await GetAsync(_b, $"{_url}/history?metric=zones_owned&period=week&start={start}&scope=neighborhood&ref={_hood.Id}");
        var distance = await GetAsync(_a, $"{_url}/history?metric=distance_m&period=week&start={start}");
        var live = await GetAsync(_b, $"{_url}?scope=neighborhood&ref={_hood.Id}");

        Assert.Equal(saved, await _app.QueryAsync(db => db.LeaderboardSnapshots.CountAsync(Ct)));
        Assert.Equal([(1, _a.Id, 2m), (2, _b.Id, 1m)], Entries(history));
        Assert.Equal((2, 1m), Me(history));
        Assert.Equal(week, history.GetProperty("periodStart").GetDateTimeOffset());
        Assert.True(Me(distance)!.Value.Value > 0);
        Assert.Equal((1, 3m), Me(live));
    }

    // A club ranks only its active members, with every metric: a pending request and a runner outside stay out
    [Fact]
    public async Task Club_RanksOnlyItsActiveMembers()
    {
        var outsider = await RegisterAsync();
        var pending = await RegisterAsync();
        var club = await CreateClubAsync(_a);
        await JoinAsync(_b, club);
        await JoinAsync(pending, club);
        await _app.QueryAsync(db => db.ClubMembers.Where(m => m.ClubId == club && m.UserId == pending.Id)
            .ExecuteUpdateAsync(set => set.SetProperty(m => m.Status, ClubMemberStatus.Pending), Ct));
        await RunAsync(_a, TestZone.Fresh());
        await RunAsync(_a, TestZone.Fresh());
        await RunAsync(_b, TestZone.Fresh());
        await RunAsync(pending, TestZone.Fresh());
        await RunAsync(outsider, TestZone.Fresh());

        var owned = await GetAsync(pending, $"{_url}?metric=zones_owned&scope=club&ref={club}");
        var distance = await GetAsync(_b, $"{_url}?metric=distance_m&period=all&scope=club&ref={club}");

        Assert.Equal([(1, _a.Id, 2m), (2, _b.Id, 1m)], Entries(owned));
        Assert.Equal(("club", club), (owned.GetProperty("scope").GetString(), owned.GetProperty("ref").GetGuid()));
        Assert.Null(Me(owned));
        Assert.Equal(new[] { _a.Id, _b.Id }.Order(), Entries(distance).Select(e => e.Id).Order());
        Assert.NotNull(Me(distance));
    }

    // The job also saves each club's week, and deleting the club takes its saved rankings with it
    [Fact]
    public async Task Club_HistoryIsSavedAndLeavesWithTheClub()
    {
        // A week of its own: the job saves a period once for every ranking, and SnapshotJob_… closes the next one
        MoveClockTo(NextWednesdayNoon(_app.Clock.GetUtcNow()).AddDays(21));
        var club = await CreateClubAsync(_a);
        await JoinAsync(_b, club);
        await RunAsync(_a, TestZone.Fresh(), hoursAgo: 2);
        await RunAsync(_b, TestZone.Fresh(), hoursAgo: 4);
        await RunAsync(_b, TestZone.Fresh(), hoursAgo: 6);
        var week = WeekStart(_app.Clock.GetUtcNow());

        _app.Clock.Advance(TimeSpan.FromDays(7));
        await RunJobAsync();
        var start = GameCalendar.DayOf(week).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
        var history = await GetAsync(_a, $"{_url}/history?metric=zones_conquered&period=week&start={start}&scope=club&ref={club}");
        var deleted = await SendAsync(_a, $"/api/v1/clubs/{club}", HttpMethod.Delete);
        var gone = await SendAsync(_a, $"{_url}/history?metric=zones_conquered&period=week&start={start}&scope=club&ref={club}");

        Assert.Equal([(1, _b.Id, 2m), (2, _a.Id, 1m)], Entries(history));
        Assert.Equal((2, 1m), Me(history));
        Assert.Equal(HttpStatusCode.NoContent, deleted.StatusCode);
        Assert.Equal(0, await _app.QueryAsync(db => db.LeaderboardSnapshots.CountAsync(s => s.Scope == LeaderboardScope.Club && s.ScopeRef == club, Ct)));
        Assert.Equal(HttpStatusCode.NotFound, gone.StatusCode);
    }

    [Theory]
    [InlineData("?metric=kudos", "metric")]
    [InlineData("?period=year", "period")]
    [InlineData("?scope=friends", "scope")]
    [InlineData("?scope=neighborhood", "ref")]
    [InlineData("?scope=club", "ref")]
    [InlineData("?ref=6f56133c-a569-5377-9199-c5d24b8f8ce2", "ref")]
    [InlineData("?metric=distance_m&scope=neighborhood&ref=6f56133c-a569-5377-9199-c5d24b8f8ce2", "metric")]
    [InlineData("?limit=0", "limit")]
    [InlineData("/history?period=week&start=2026-12-16", "start")]
    [InlineData("/history?period=all&start=2026-12-14", "period")]
    [InlineData("/history?period=week", "start")]
    public async Task Leaderboards_InvalidQuery_Returns400(string query, string field)
    {
        var response = await SendAsync(_a, _url + query);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.True((await response.Content.ReadFromJsonAsync<JsonElement>(Ct)).GetProperty("errors").TryGetProperty(field, out _));
    }

    // The week in course has no history yet, an unknown neighborhood or club is 404 and without a session 401
    [Fact]
    public async Task Leaderboards_OpenWeekUnknownNeighborhoodOrNoSession_AreRefused()
    {
        var current = GameCalendar.DayOf(WeekStart(_app.Clock.GetUtcNow())).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);

        var open = await SendAsync(_a, $"{_url}/history?period=week&start={current}");
        var unknown = await SendAsync(_a, $"{_url}?scope=neighborhood&ref={Guid.NewGuid()}");
        var unknownClub = await SendAsync(_a, $"{_url}?scope=club&ref={Guid.NewGuid()}");
        var anonymous = await _app.Client.GetAsync(_url, Ct);

        Assert.Equal(HttpStatusCode.BadRequest, open.StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, unknown.StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, unknownClub.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, anonymous.StatusCode);
    }

    private Task<Activity> RunAsync(Runner runner, TestZone zone, int? hoursAgo = null) =>
        TerritoryTestKit.RunAsync(_app, runner.Token, zone.Centers, hoursAgo ?? (_hours -= 2), TestZone.AllSubCells);

    private async Task RunJobAsync()
    {
        await using var scope = _app.Services.CreateAsyncScope();
        await scope.ServiceProvider.GetServices<IScheduledJob>().OfType<LeaderboardSnapshotJob>().Single().RunAsync(Ct);
    }

    private void MoveClockTo(DateTimeOffset instant) => _app.Clock.Advance(instant - _app.Clock.GetUtcNow());

    // Monday 00:00 AST of the week of an instant
    private static DateTimeOffset WeekStart(DateTimeOffset instant)
    {
        var day = GameCalendar.DayOf(instant);
        var monday = day.AddDays(-(((int)day.DayOfWeek + 6) % 7));
        return new DateTimeOffset(monday.ToDateTime(TimeOnly.MinValue), TimeSpan.FromHours(-4)).ToUniversalTime();
    }

    private static DateTimeOffset NextWednesdayNoon(DateTimeOffset now) => WeekStart(now).AddDays(7 + 2).AddHours(12);

    private static List<(int Rank, Guid Id, decimal Value)> Entries(JsonElement board) =>
        [.. board.GetProperty("items").EnumerateArray().Select(i => (
            i.GetProperty("rank").GetInt32(), i.GetProperty("runner").GetProperty("id").GetGuid(), i.GetProperty("value").GetDecimal()))];

    private static (int Rank, decimal Value)? Me(JsonElement board) =>
        board.GetProperty("me") is { ValueKind: JsonValueKind.Object } me ? (me.GetProperty("rank").GetInt32(), me.GetProperty("value").GetDecimal()) : null;

    private async Task<JsonElement> GetAsync(Runner runner, string url)
    {
        var response = await SendAsync(runner, url);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return await response.Content.ReadFromJsonAsync<JsonElement>(Ct);
    }

    private async Task<HttpResponseMessage> SendAsync(Runner runner, string url, HttpMethod? method = null, HttpContent? content = null)
    {
        var request = new HttpRequestMessage(method ?? HttpMethod.Get, url) { Content = content };
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", runner.Token);
        return await _app.Client.SendAsync(request, Ct);
    }

    // An open club created by the runner, who is its admin
    private async Task<Guid> CreateClubAsync(Runner admin)
    {
        var response = await SendAsync(admin, "/api/v1/clubs", HttpMethod.Post, JsonContent.Create(new { name = $"Club {Guid.NewGuid():N}"[..20] }));
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<JsonElement>(Ct)).GetProperty("id").GetGuid();
    }

    private async Task JoinAsync(Runner runner, Guid club) =>
        Assert.True((await SendAsync(runner, $"/api/v1/clubs/{club}/members", HttpMethod.Post)).IsSuccessStatusCode);

    private async Task<Runner> RegisterAsync()
    {
        var session = await _app.RegisterOkAsync(AuthTestApp.NewEmail());
        var user = session.GetProperty("user");
        return new Runner(user.GetProperty("id").GetGuid(), user.GetProperty("handle").GetString()!, session.GetProperty("accessToken").GetString()!);
    }

    private sealed record Runner(Guid Id, string Handle, string Token);
}
