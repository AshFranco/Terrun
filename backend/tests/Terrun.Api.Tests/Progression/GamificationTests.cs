using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Terrun.Api.Modules.Progression.Jobs;
using Terrun.Api.Tests.Identity;
using Terrun.Api.Tests.Persistence;
using Terrun.Api.Tests.Territory;
using Terrun.Domain.Notifications;
using Terrun.Domain.Progression;
using Terrun.Engine.Progression;

namespace Terrun.Api.Tests.Progression;

// CTZ-70 (LLD §4.4, §6, RF-25, RF-26, D-47): medals, weekly streak and challenges, with their XP, alerts and feed items.
// Criterion: the medals and challenges of CTZ-37 loaded, tested and emitting a feed item and an alert when unlocked
[Collection(MigratedDatabaseCollection.Name)]
public sealed class GamificationTests(MigratedDatabaseFixture database) : IAsyncLifetime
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

    // CTZ-37 catalog in the database: 20 medals whose rules the engine understands, and 3 recurring global challenges
    [Fact]
    public async Task Seed_CatalogOfCtz37_IsLoadedAndValid()
    {
        var medals = await _app.QueryAsync(db => db.Achievements.AsNoTracking().OrderBy(a => a.SortOrder).ToListAsync(Ct));
        var challenges = await _app.QueryAsync(db => db.Challenges.AsNoTracking()
            .Where(c => c.Id == Guid.Parse("7e70a000-0000-4000-8000-100000000001") || c.Id == Guid.Parse("7e70a000-0000-4000-8000-100000000002")
                || c.Id == Guid.Parse("7e70a000-0000-4000-8000-100000000003"))
            .OrderBy(c => c.Id).ToListAsync(Ct));

        Assert.Equal(20, medals.Count);
        Assert.Equal(("first_footprint", "rising_legend"), (medals[0].Code, medals[^1].Code));
        Assert.All(medals, m => Assert.True(AchievementMetric.All.Contains(AchievementRule.Parse(m.Rule).Metric)));
        Assert.Equal(
            [(ChallengeMetric.Activities, 4m, (short?)14, 200), (ChallengeMetric.ZonesConquered, 5m, (short?)30, 300), (ChallengeMetric.DistanceM, 25000m, (short?)30, 350)],
            challenges.Select(c => (c.Metric, c.Goal, c.RecurrenceDays, c.Xp)));
        Assert.All(challenges, c => Assert.Null(c.ClubId));
    }

    // The first run that conquers and owns a zone unlocks "Primera huella", "Bandera plantada" and "Cancha propia": each
    // pays its XP once, sends its alert and appears in the feed; activity.xp_earned includes them
    [Fact]
    public async Task Run_FirstConquest_UnlocksMedalsWithXpAlertAndFeedItem()
    {
        var activity = await RunAtNoonAsync(_a.Token, daysAgo: 2);

        var earned = await EarnedCodesAsync(_a.Id);
        var medalXp = await _app.QueryAsync(db => db.XpTransactions.Where(t => t.UserId == _a.Id && t.Reason == XpReason.Achievement).SumAsync(t => t.Amount, Ct));
        var alerts = await _app.QueryAsync(db => db.Notifications.CountAsync(n => n.UserId == _a.Id && n.Type == NotificationType.Achievement, Ct));
        var feed = await FeedMedalsAsync(_b.Token, _a.Id);
        var processed = await _app.QueryAsync(db => db.Activities.AsNoTracking().SingleAsync(a => a.Id == activity.Id, Ct));

        Assert.Equal(["first_footprint", "first_territory", "home_turf"], earned);
        Assert.Equal(50 + 50 + 75, medalXp);
        Assert.Equal(3, alerts);
        Assert.Equal(["first_footprint", "first_territory", "home_turf"], feed.Order());
        Assert.Equal(await _app.QueryAsync(db => db.XpTransactions.Where(t => t.ActivityId == activity.Id).SumAsync(t => t.Amount, Ct)), processed.XpEarned);
        Assert.True(processed.XpEarned > 175);

        // Another activity does not pay the same medals again. Same day, two hours later: a day in another ISO week (a
        // Tuesday run puts "two days ago" on Sunday and "yesterday" on Monday) would also unlock the two-week streak
        await RunAtNoonAsync(_a.Token, daysAgo: 2, hourAst: 14);
        Assert.Equal(175, await _app.QueryAsync(db => db.XpTransactions.Where(t => t.UserId == _a.Id && t.Reason == XpReason.Achievement).SumAsync(t => t.Amount, Ct)));
        Assert.Single(await _app.QueryAsync(db => db.UserAchievements.Where(u => u.UserId == _a.Id && u.AchievementId == Guid.Parse("7e70a000-0000-4000-8000-000000000001")).ToListAsync(Ct)));
    }

    // Two activities of the same runner processed at once (the queue and the hourly job): each medal and each challenge is
    // paid and alerted once. Short activities (no territory) so the lock of the territory stage does not serialize them
    [Fact]
    public async Task Process_TwoActivitiesAtOnce_UnlockAndCompleteOnlyOnce()
    {
        await using var app = new AuthTestApp(database, Activities.ActivityTestServices.RemoveQueueWorker);

        // Everyone registers before the clock moves: tokens are issued with the test clock but validated with the real one
        var runners = new List<(Guid, string)>();
        for (var i = 0; i < 4; i++)
        {
            var session = await app.RegisterOkAsync(AuthTestApp.NewEmail());
            runners.Add((session.GetProperty("user").GetProperty("id").GetGuid(), session.GetProperty("accessToken").GetString()!));
        }

        // Noon (AST) of yesterday, not the real time: before 07:00 AST the activities would also unlock "Al alba" and the
        // runner would get two medals. Yesterday is inside the challenge, which started three days ago, and the enrollment
        // is moved before it because a challenge only counts activities that started after joining
        var yesterday = Terrun.Api.Modules.Platform.GameCalendar.DayOf(app.Clock.GetUtcNow()).AddDays(-1);
        var noonAst = new DateTimeOffset(yesterday.Year, yesterday.Month, yesterday.Day, 12, 0, 0, TimeSpan.FromHours(-4));

        foreach (var (userId, token) in runners)
        {
            var challenge = await AddChallengeAsync(ChallengeMetric.Activities, goal: 1, app);
            var enroll = new HttpRequestMessage(HttpMethod.Post, $"/api/v1/challenges/{challenge}/enrollment");
            enroll.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
            await app.Client.SendAsync(enroll, Ct);
            await app.QueryAsync(db => db.ChallengeParticipants
                .Where(p => p.ChallengeId == challenge && p.UserId == userId)
                .ExecuteUpdateAsync(p => p.SetProperty(x => x.JoinedAt, noonAst.AddHours(-1).ToUniversalTime()), Ct));

            // Small clock steps: the access token lives 15 minutes of the test clock
            app.Clock.Advance(TimeSpan.FromMinutes(1));
            var first = await TerritoryTestKit.UploadAtAsync(app, token, TestZone.Fresh().Centers, noonAst, [1, 0]);
            app.Clock.Advance(TimeSpan.FromMinutes(2));
            var second = await TerritoryTestKit.UploadAtAsync(app, token, TestZone.Fresh().Centers, noonAst.AddHours(1), [1, 0]);
            await Task.WhenAll(ProcessAsync(app, first), ProcessAsync(app, second));

            Assert.Equal(1, await app.QueryAsync(db => db.Notifications.CountAsync(n => n.UserId == userId && n.Type == NotificationType.Achievement, Ct)));
            Assert.Equal(1, await app.QueryAsync(db => db.Notifications.CountAsync(n => n.UserId == userId && n.Type == NotificationType.ChallengeCompleted, Ct)));
            Assert.Equal(50 + 123, await app.QueryAsync(db => db.XpTransactions
                .Where(t => t.UserId == userId && (t.Reason == XpReason.Achievement || t.Reason == XpReason.Challenge)).SumAsync(t => t.Amount, Ct)));
        }
    }

    // "Al alba": an activity that started before 07:00 in the game calendar (06:00 AST = 10:00 UTC)
    [Fact]
    public async Task Run_StartedAtSixInTheMorning_UnlocksDawnPatrol()
    {
        var yesterday = Terrun.Api.Modules.Platform.GameCalendar.DayOf(_app.Clock.GetUtcNow()).AddDays(-1);
        var sixAst = new DateTimeOffset(yesterday.Year, yesterday.Month, yesterday.Day, 6, 0, 0, TimeSpan.FromHours(-4));
        await TerritoryTestKit.WaitProcessedAsync(_app, await TerritoryTestKit.UploadAtAsync(_app, _a.Token, TestZone.Fresh().Centers, sixAst, TestZone.AllSubCells));

        Assert.Contains("dawn_patrol", await EarnedCodesAsync(_a.Id));
    }

    // RF-25: runs in three consecutive weeks -> streak 3 and "Doble semana activa"; the weekly job breaks it after a whole
    // empty week. The clock goes to the next Wednesday 12:00 AST so the weeks do not depend on the day the test runs
    [Fact]
    public async Task Streak_ThreeWeeksThenAnEmptyWeek_CountsAndBreaks()
    {
        var today = Terrun.Api.Modules.Platform.GameCalendar.DayOf(_app.Clock.GetUtcNow());
        var wednesday = StreakCalculator.WeekOf(today).AddDays(9);
        var noon = new DateTimeOffset(wednesday.Year, wednesday.Month, wednesday.Day, 12, 0, 0, TimeSpan.FromHours(-4));
        _app.Clock.Advance(noon - _app.Clock.GetUtcNow());

        foreach (var startedAt in new[] { noon.AddDays(-14), noon.AddDays(-7), noon.AddHours(-2) })
        {
            await TerritoryTestKit.WaitProcessedAsync(_app, await TerritoryTestKit.UploadAtAsync(_app, _a.Token, TestZone.Fresh().Centers, startedAt, TestZone.AllSubCells));
        }

        Assert.Equal((3, 3), await StreakAsync(_a.Id));
        Assert.Contains("two_week_spark", await EarnedCodesAsync(_a.Id));

        _app.Clock.Advance(TimeSpan.FromDays(15));
        await RunJobAsync<StreakJob>();

        Assert.Equal((0, 3), await StreakAsync(_a.Id));
    }

    // RF-26: enroll, progress only with activities after joining, completion pays the XP and alerts once
    [Fact]
    public async Task Challenge_EnrollAndRunUntilTheGoal_CompletesOnceWithXpAndAlert()
    {
        // A run before joining does not count
        await TerritoryTestKit.RunAsync(_app, _a.Token, TestZone.Fresh().Centers, 1, 1, 0, 2, 0, 3);
        var challenge = await AddChallengeAsync(ChallengeMetric.Activities, goal: 2);

        var enrolled = await SendAsync(_a.Token, HttpMethod.Post, $"/api/v1/challenges/{challenge}/enrollment");
        Assert.Equal(HttpStatusCode.OK, enrolled.StatusCode);
        await RunAfterJoiningAsync(_a.Token);
        var halfway = await GetAsync(_a.Token, $"/api/v1/challenges/{challenge}");
        Assert.Equal((1m, JsonValueKind.Null), (halfway.GetProperty("mine").GetProperty("progress").GetDecimal(), halfway.GetProperty("mine").GetProperty("completedAt").ValueKind));

        await RunAfterJoiningAsync(_a.Token);
        var done = await GetAsync(_a.Token, $"/api/v1/challenges/{challenge}");

        Assert.Equal(2m, done.GetProperty("mine").GetProperty("progress").GetDecimal());
        Assert.Equal(JsonValueKind.String, done.GetProperty("mine").GetProperty("completedAt").ValueKind);
        Assert.Equal(123, await _app.QueryAsync(db => db.XpTransactions.Where(t => t.UserId == _a.Id && t.Reason == XpReason.Challenge).SumAsync(t => t.Amount, Ct)));
        Assert.Equal(1, await _app.QueryAsync(db => db.Notifications.CountAsync(n => n.UserId == _a.Id && n.Type == NotificationType.ChallengeCompleted, Ct)));
        Assert.Equal(HttpStatusCode.UnprocessableEntity, (await SendAsync(_a.Token, HttpMethod.Delete, $"/api/v1/challenges/{challenge}/enrollment")).StatusCode);
    }

    // Deleting an activity lowers the progress of an open challenge; leaving before completing is allowed
    [Fact]
    public async Task Challenge_DeleteActivityThenLeave_RecalculatesAndLeaves()
    {
        var challenge = await AddChallengeAsync(ChallengeMetric.Activities, goal: 3);
        await SendAsync(_a.Token, HttpMethod.Post, $"/api/v1/challenges/{challenge}/enrollment");
        var first = await RunAfterJoiningAsync(_a.Token);
        await RunAfterJoiningAsync(_a.Token);

        Assert.Equal(HttpStatusCode.NoContent, (await SendAsync(_a.Token, HttpMethod.Delete, $"/api/v1/activities/{first.Id}")).StatusCode);
        Assert.Equal(1m, (await GetAsync(_a.Token, $"/api/v1/challenges/{challenge}")).GetProperty("mine").GetProperty("progress").GetDecimal());

        Assert.Equal(HttpStatusCode.NoContent, (await SendAsync(_a.Token, HttpMethod.Delete, $"/api/v1/challenges/{challenge}/enrollment")).StatusCode);
        Assert.Equal(JsonValueKind.Null, (await GetAsync(_a.Token, $"/api/v1/challenges/{challenge}")).GetProperty("mine").ValueKind);
    }

    // P-26: completed first; a private profile appears only to itself; unknown -> 404; finished -> 422
    [Fact]
    public async Task Challenge_StandingsAndErrors_FollowTheRules()
    {
        var challenge = await AddChallengeAsync(ChallengeMetric.Activities, goal: 1);
        await SendAsync(_a.Token, HttpMethod.Post, $"/api/v1/challenges/{challenge}/enrollment");
        await SendAsync(_b.Token, HttpMethod.Post, $"/api/v1/challenges/{challenge}/enrollment");
        await RunAfterJoiningAsync(_b.Token);

        var standings = (await GetAsync(_a.Token, $"/api/v1/challenges/{challenge}/standings")).EnumerateArray().ToList();
        Assert.Equal([_b.Id, _a.Id], standings.Select(s => s.GetProperty("runnerId").GetGuid()));
        Assert.Equal(1, standings[0].GetProperty("rank").GetInt32());

        var patch = new HttpRequestMessage(HttpMethod.Patch, "/api/v1/me/profile") { Content = JsonContent.Create(new { isPrivate = true }) };
        patch.Headers.Authorization = new AuthenticationHeaderValue("Bearer", _b.Token);
        await _app.Client.SendAsync(patch, Ct);
        Assert.Equal([_a.Id], (await GetAsync(_a.Token, $"/api/v1/challenges/{challenge}/standings")).EnumerateArray().Select(s => s.GetProperty("runnerId").GetGuid()));

        Assert.Equal(HttpStatusCode.NotFound, (await SendAsync(_a.Token, HttpMethod.Get, $"/api/v1/challenges/{Guid.NewGuid()}")).StatusCode);
        var finished = await AddChallengeAsync(ChallengeMetric.Activities, goal: 1, endedDaysAgo: 1);
        Assert.Equal(HttpStatusCode.UnprocessableEntity, (await SendAsync(_a.Token, HttpMethod.Post, $"/api/v1/challenges/{finished}/enrollment")).StatusCode);
    }

    // D-47: an ended recurring challenge is closed and its next edition opens (containing now); its participants are told
    [Fact]
    public async Task CloseJob_RecurringChallengeEnded_OpensTheNextEditionAndTellsTheParticipants()
    {
        var title = $"Reto de prueba {Guid.NewGuid():N}";
        var ended = await AddChallengeAsync(ChallengeMetric.DistanceM, goal: 5000, endedDaysAgo: 20, days: 14, title: title);
        await _app.QueryAsync(db => db.Database.ExecuteSqlAsync(
            $"INSERT INTO challenge_participant (challenge_id, user_id, progress, joined_at) VALUES ({ended}, {_a.Id}, 0, now())", Ct));

        await RunJobAsync<ChallengeCloseJob>();
        await RunJobAsync<ChallengeCloseJob>();

        var editions = await _app.QueryAsync(db => db.Challenges.AsNoTracking().Where(c => c.Title == title).OrderBy(c => c.StartsAt).ToListAsync(Ct));
        var now = _app.Clock.GetUtcNow();
        Assert.Equal(2, editions.Count);
        Assert.False(editions[0].IsActive);
        Assert.True(editions[1].IsActive && editions[1].StartsAt <= now && editions[1].EndsAt > now);
        Assert.Equal(TimeSpan.FromDays(14), editions[1].EndsAt - editions[1].StartsAt);
        Assert.Equal(1, await _app.QueryAsync(db => db.Notifications.CountAsync(n => n.UserId == _a.Id && n.Type == NotificationType.ChallengeNew, Ct)));
        Assert.Contains((await GetAsync(_a.Token, "/api/v1/challenges?status=active")).EnumerateArray(), c => c.GetProperty("id").GetGuid() == editions[1].Id);
        Assert.Contains((await GetAsync(_a.Token, "/api/v1/challenges?status=finished")).EnumerateArray(), c => c.GetProperty("id").GetGuid() == ended);
    }

    // P-24: the whole catalog with the runner's state and progress; P-16: another runner's medals, hidden if private
    [Fact]
    public async Task Achievements_CatalogAndAnotherRunner_ShowStateAndRespectPrivacy()
    {
        await RunAtNoonAsync(_a.Token, daysAgo: 2);

        var catalog = (await GetAsync(_a.Token, "/api/v1/achievements")).EnumerateArray().ToList();
        var footprint = catalog.Single(c => c.GetProperty("code").GetString() == "first_footprint");
        var habit = catalog.Single(c => c.GetProperty("code").GetString() == "steady_pulse");
        Assert.Equal(20, catalog.Count);
        Assert.True(footprint.GetProperty("isEarned").GetBoolean());
        Assert.Equal((1.0, 5.0, false), (habit.GetProperty("progress").GetDouble(), habit.GetProperty("target").GetDouble(), habit.GetProperty("isEarned").GetBoolean()));

        Assert.Equal(3, (await GetAsync(_b.Token, $"/api/v1/users/{_a.Id}/achievements")).GetArrayLength());
        var patch = new HttpRequestMessage(HttpMethod.Patch, "/api/v1/me/profile") { Content = JsonContent.Create(new { isPrivate = true }) };
        patch.Headers.Authorization = new AuthenticationHeaderValue("Bearer", _a.Token);
        await _app.Client.SendAsync(patch, Ct);
        Assert.Equal(0, (await GetAsync(_b.Token, $"/api/v1/users/{_a.Id}/achievements")).GetArrayLength());
        Assert.Equal(3, (await GetAsync(_a.Token, $"/api/v1/users/{_a.Id}/achievements")).GetArrayLength());
        Assert.Equal(HttpStatusCode.NotFound, (await SendAsync(_b.Token, HttpMethod.Get, $"/api/v1/users/{Guid.NewGuid()}/achievements")).StatusCode);
    }

    // A short run (4 sub-cells) that starts after the runner joined: the clock moves 10 minutes ahead first
    private Task<Terrun.Domain.Activities.Activity> RunAfterJoiningAsync(string token)
    {
        _app.Clock.Advance(TimeSpan.FromMinutes(10));
        return TerritoryTestKit.RunAsync(_app, token, TestZone.Fresh().Centers, 0, 1, 0, 2, 0, 3);
    }

    // A run through every sub-cell of a new zone, started at 12:00 AST (or another daytime hour) some days ago, so
    // "Al alba" never unlocks by chance
    // The medals of a runner in the feed. Other tests share the database and write items too (some in a later week, which
    // go first), so it walks the pages instead of trusting the first one
    private async Task<List<string?>> FeedMedalsAsync(string token, Guid runnerId)
    {
        var medals = new List<string?>();
        string? cursor = null;
        for (var page = 0; page < 40; page++)
        {
            var feed = await GetAsync(token, cursor is null ? "/api/v1/feed?limit=50" : $"/api/v1/feed?limit=50&cursor={Uri.EscapeDataString(cursor)}");
            medals.AddRange(feed.GetProperty("items").EnumerateArray()
                .Where(i => i.GetProperty("kind").GetString() == "achievement" && i.GetProperty("runner").GetProperty("id").GetGuid() == runnerId)
                .Select(i => i.GetProperty("achievement").GetProperty("code").GetString()));
            cursor = feed.GetProperty("nextCursor").GetString();
            if (cursor is null)
            {
                break;
            }
        }

        return medals;
    }

    private async Task<Terrun.Domain.Activities.Activity> RunAtNoonAsync(string token, int daysAgo, int hourAst = 12)
    {
        var day = Terrun.Api.Modules.Platform.GameCalendar.DayOf(_app.Clock.GetUtcNow()).AddDays(-daysAgo);
        var noon = new DateTimeOffset(day.Year, day.Month, day.Day, hourAst, 0, 0, TimeSpan.FromHours(-4));
        return await TerritoryTestKit.WaitProcessedAsync(_app, await TerritoryTestKit.UploadAtAsync(_app, token, TestZone.Fresh().Centers, noon, TestZone.AllSubCells));
    }

    // A challenge of its own for each test, active around the test clock
    private Task<Guid> AddChallengeAsync(ChallengeMetric metric, decimal goal, AuthTestApp app) => AddChallengeAsync(metric, goal, app: app, endedDaysAgo: -1);

    private Task<Guid> AddChallengeAsync(ChallengeMetric metric, decimal goal, int endedDaysAgo = -1, short days = 7, string? title = null, AuthTestApp? app = null) =>
        (app ?? _app).QueryAsync(async db =>
        {
            var now = (app ?? _app).Clock.GetUtcNow();
            var challenge = new Challenge
            {
                Id = Guid.CreateVersion7(),
                Title = title ?? $"Reto de prueba {Guid.NewGuid():N}",
                Description = "Prueba",
                Metric = metric,
                Goal = goal,
                StartsAt = endedDaysAgo >= 0 ? now.AddDays(-endedDaysAgo - days) : now.AddDays(-3),
                EndsAt = endedDaysAgo >= 0 ? now.AddDays(-endedDaysAgo) : now.AddDays(days),
                Xp = 123,
                RecurrenceDays = endedDaysAgo >= 0 ? days : null,
            };
            db.Challenges.Add(challenge);
            await db.SaveChangesAsync(Ct);
            return challenge.Id;
        });

    private static async Task ProcessAsync(AuthTestApp app, Guid activityId)
    {
        await using var scope = app.Services.CreateAsyncScope();
        Assert.True(await scope.ServiceProvider.GetRequiredService<Terrun.Api.Modules.Activities.Processing.ActivityProcessor>().ProcessAsync(activityId, Ct));
    }

    private async Task RunJobAsync<T>()
        where T : Terrun.Api.Jobs.IScheduledJob
    {
        await using var scope = _app.Services.CreateAsyncScope();
        await scope.ServiceProvider.GetServices<Terrun.Api.Jobs.IScheduledJob>().OfType<T>().Single().RunAsync(Ct);
    }

    private Task<List<string>> EarnedCodesAsync(Guid userId) =>
        _app.QueryAsync(db => (
            from u in db.UserAchievements
            join a in db.Achievements on u.AchievementId equals a.Id
            where u.UserId == userId
            orderby a.SortOrder
            select a.Code).ToListAsync(Ct));

    private async Task<(int, int)> StreakAsync(Guid userId)
    {
        var stats = await _app.QueryAsync(db => db.UserStats.AsNoTracking().SingleAsync(s => s.UserId == userId, Ct));
        return (stats.CurrentStreakWeeks, stats.LongestStreakWeeks);
    }

    private async Task<JsonElement> GetAsync(string token, string url)
    {
        var response = await SendAsync(token, HttpMethod.Get, url);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return await response.Content.ReadFromJsonAsync<JsonElement>(Ct);
    }

    private Task<HttpResponseMessage> SendAsync(string token, HttpMethod method, string url)
    {
        var request = new HttpRequestMessage(method, url);
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        return _app.Client.SendAsync(request, Ct);
    }

    private async Task<(Guid, string)> RegisterAsync()
    {
        var session = await _app.RegisterOkAsync(AuthTestApp.NewEmail());
        return (session.GetProperty("user").GetProperty("id").GetGuid(), session.GetProperty("accessToken").GetString()!);
    }
}
