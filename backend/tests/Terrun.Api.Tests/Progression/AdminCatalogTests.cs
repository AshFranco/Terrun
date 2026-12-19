using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Nodes;
using Microsoft.EntityFrameworkCore;
using Terrun.Api.Tests.Identity;
using Terrun.Api.Tests.Persistence;
using Terrun.Domain.Identity;
using Terrun.Domain.Progression;
using Terrun.Infrastructure.Persistence;

namespace Terrun.Api.Tests.Progression;

// LLD §3.3 (M8, D-77): admins manage the global challenges and the medals. The database is shared with the other tests,
// so every medal here has a threshold nobody reaches and everything a test creates is removed at the end
[Collection(MigratedDatabaseCollection.Name)]
public sealed class AdminCatalogTests(MigratedDatabaseFixture database) : IAsyncLifetime
{
    private const string _challenges = "/api/v1/admin/challenges";
    private const string _achievements = "/api/v1/admin/achievements";

    private readonly List<Guid> _createdChallenges = [];
    private readonly List<Guid> _createdAchievements = [];
    private AuthTestApp _app = null!;
    private (Guid Id, string Token) _admin;
    private (Guid Id, string Token) _runner;

    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    public async ValueTask InitializeAsync()
    {
        _app = new AuthTestApp(database);
        _admin = await AccountAsync(UserRole.Admin);
        _runner = await AccountAsync(UserRole.Runner);
    }

    public async ValueTask DisposeAsync()
    {
        await _app.QueryAsync(async db =>
        {
            await db.ChallengeParticipants.Where(p => _createdChallenges.Contains(p.ChallengeId)).ExecuteDeleteAsync(Ct);
            await db.Challenges.Where(c => _createdChallenges.Contains(c.Id)).ExecuteDeleteAsync(Ct);
            await db.UserAchievements.Where(u => _createdAchievements.Contains(u.AchievementId)).ExecuteDeleteAsync(Ct);
            return await db.Achievements.Where(a => _createdAchievements.Contains(a.Id)).ExecuteDeleteAsync(Ct);
        });
        await _app.DisposeAsync();
    }

    // A challenge created by an admin is the one the runners see and can join (CTZ-73), with its author and audit
    [Fact]
    public async Task CreateChallenge_IsActiveForTheRunners()
    {
        var created = await CreateChallengeAsync(startsInDays: -1);
        var id = created.GetProperty("id").GetGuid();

        var active = await GetAsync(_runner.Token, "/api/v1/challenges?status=active");
        var join = await SendAsync(HttpMethod.Post, $"/api/v1/challenges/{id}/enrollment", _runner.Token);

        Assert.Equal((_admin.Id, true, 0), (created.GetProperty("createdBy").GetGuid(), created.GetProperty("isActive").GetBoolean(), created.GetProperty("participants").GetInt32()));
        Assert.Equal("distance_m", created.GetProperty("metric").GetString());
        Assert.Contains(active.EnumerateArray(), c => c.GetProperty("id").GetGuid() == id);
        Assert.True(join.IsSuccessStatusCode);
        Assert.Equal(1, (await GetAsync(_admin.Token, $"{_challenges}/{id}")).GetProperty("participants").GetInt32());
        Assert.True(await _app.QueryAsync(db => db.AuditLogs.AnyAsync(a => a.Action == AuditTrail.ChallengeCreated && a.EntityId == id.ToString(), Ct)));
    }

    // Before it starts everything can change; once started, its metric, goal and start stay (the progress already counted
    // depends on them) but the texts, the end and the XP can change
    [Fact]
    public async Task UpdateChallenge_StartedChallengeKeepsMetricGoalAndStart()
    {
        var upcoming = await CreateChallengeAsync(startsInDays: 2);
        var started = await CreateChallengeAsync(startsInDays: -1);

        var goalBefore = await SendAsync(HttpMethod.Put, $"{_challenges}/{upcoming.GetProperty("id").GetGuid()}", _admin.Token, ChallengeBody(upcoming, goal: 20000));
        var goalAfter = await SendAsync(HttpMethod.Put, $"{_challenges}/{started.GetProperty("id").GetGuid()}", _admin.Token, ChallengeBody(started, goal: 20000));
        var titleAfter = await SendAsync(HttpMethod.Put, $"{_challenges}/{started.GetProperty("id").GetGuid()}", _admin.Token, ChallengeBody(started, title: "Reto corregido"));

        Assert.Equal(HttpStatusCode.OK, goalBefore.StatusCode);
        Assert.Equal(20000m, (await goalBefore.Content.ReadFromJsonAsync<JsonElement>(Ct)).GetProperty("goal").GetDecimal());
        Assert.Equal(HttpStatusCode.UnprocessableEntity, goalAfter.StatusCode);
        Assert.Equal(HttpStatusCode.OK, titleAfter.StatusCode);
        Assert.Equal("Reto corregido", (await titleAfter.Content.ReadFromJsonAsync<JsonElement>(Ct)).GetProperty("title").GetString());
    }

    // With participants a challenge is cancelled, not deleted: it leaves the active list and nobody can join it
    [Fact]
    public async Task DeleteChallenge_WithoutParticipantsDeletesAndWithThemCancels()
    {
        var unused = (await CreateChallengeAsync(startsInDays: -1)).GetProperty("id").GetGuid();
        var joined = (await CreateChallengeAsync(startsInDays: -1)).GetProperty("id").GetGuid();
        await SendAsync(HttpMethod.Post, $"/api/v1/challenges/{joined}/enrollment", _runner.Token);

        Assert.Equal(HttpStatusCode.NoContent, (await SendAsync(HttpMethod.Delete, $"{_challenges}/{unused}", _admin.Token)).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await SendAsync(HttpMethod.Delete, $"{_challenges}/{joined}", _admin.Token)).StatusCode);

        var active = await GetAsync(_runner.Token, "/api/v1/challenges?status=active");
        Assert.Equal(HttpStatusCode.NotFound, (await SendAsync(HttpMethod.Get, $"{_challenges}/{unused}", _admin.Token)).StatusCode);
        Assert.False((await GetAsync(_admin.Token, $"{_challenges}/{joined}")).GetProperty("isActive").GetBoolean());
        Assert.DoesNotContain(active.EnumerateArray(), c => c.GetProperty("id").GetGuid() == joined);
        Assert.Equal(HttpStatusCode.UnprocessableEntity, (await SendAsync(HttpMethod.Post, $"/api/v1/challenges/{joined}/enrollment", _admin.Token)).StatusCode);
    }

    [Theory]
    [InlineData("endsBeforeStart", "endsAt")]
    [InlineData("over", "endsAt")]
    [InlineData("goal", "goal")]
    [InlineData("metric", "metric")]
    [InlineData("recurrence", "recurrenceDays")]
    public async Task CreateChallenge_InvalidBody_Returns400(string problem, string field)
    {
        var now = DateTimeOffset.UtcNow;
        var body = new JsonObject
        {
            ["title"] = "Reto inválido",
            ["description"] = "Prueba",
            ["metric"] = "distance_m",
            ["goal"] = 10000,
            ["startsAt"] = now.AddDays(-1),
            ["endsAt"] = now.AddDays(7),
            ["xp"] = 100,
        };
        switch (problem)
        {
            case "endsBeforeStart": body["endsAt"] = now.AddDays(-2); break;
            case "over": body["startsAt"] = now.AddDays(-9); body["endsAt"] = now.AddDays(-2); break;
            case "goal": body["goal"] = 0; break;
            case "metric": body.Remove("metric"); break;
            case "recurrence": body["recurrenceDays"] = 0; break;
        }

        var response = await SendAsync(HttpMethod.Post, _challenges, _admin.Token, body.ToJsonString());

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.True((await response.Content.ReadFromJsonAsync<JsonElement>(Ct)).GetProperty("errors").TryGetProperty(field, out _));
    }

    // A new medal appears in the runners' catalog; its code is unique and does not change
    [Fact]
    public async Task CreateAchievement_ShowsInTheCatalogWithAUniqueCode()
    {
        var created = await CreateAchievementAsync();
        var code = created.GetProperty("code").GetString()!;
        var id = created.GetProperty("id").GetGuid();

        var catalog = await GetAsync(_runner.Token, "/api/v1/achievements");
        var again = await SendAsync(HttpMethod.Post, _achievements, _admin.Token, AchievementBody(code).ToJsonString());
        var renamed = await SendAsync(HttpMethod.Put, $"{_achievements}/{id}", _admin.Token, AchievementBody(code + "_x").ToJsonString());
        var updated = await SendAsync(HttpMethod.Put, $"{_achievements}/{id}", _admin.Token, AchievementBody(code, threshold: 2e12).ToJsonString());

        Assert.Equal(("total_distance_m", 1e12, 0), (created.GetProperty("rule").GetProperty("metric").GetString(), created.GetProperty("rule").GetProperty("threshold").GetDouble(), created.GetProperty("earned").GetInt32()));
        Assert.Contains(catalog.EnumerateArray(), a => a.GetProperty("code").GetString() == code);
        Assert.Equal(HttpStatusCode.BadRequest, again.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, renamed.StatusCode);
        Assert.Equal(2e12, (await updated.Content.ReadFromJsonAsync<JsonElement>(Ct)).GetProperty("rule").GetProperty("threshold").GetDouble());
    }

    // Never earned: deleted. Earned by someone: deactivated, so it no longer unlocks, and the runner keeps it
    [Fact]
    public async Task DeleteAchievement_EarnedOneIsDeactivatedAndKept()
    {
        var unused = (await CreateAchievementAsync()).GetProperty("id").GetGuid();
        var earned = (await CreateAchievementAsync()).GetProperty("id").GetGuid();
        await _app.QueryAsync(db => db.Database.ExecuteSqlAsync(
            $"INSERT INTO user_achievement (user_id, achievement_id, earned_at) VALUES ({_runner.Id}, {earned}, now())", Ct));

        Assert.Equal(HttpStatusCode.NoContent, (await SendAsync(HttpMethod.Delete, $"{_achievements}/{unused}", _admin.Token)).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await SendAsync(HttpMethod.Delete, $"{_achievements}/{earned}", _admin.Token)).StatusCode);

        Assert.False(await _app.QueryAsync(db => db.Achievements.AnyAsync(a => a.Id == unused, Ct)));
        var kept = await _app.QueryAsync(db => db.Achievements.AsNoTracking().SingleAsync(a => a.Id == earned, Ct));
        Assert.False(kept.IsActive);
        Assert.True(await _app.QueryAsync(db => db.UserAchievements.AnyAsync(u => u.AchievementId == earned && u.UserId == _runner.Id, Ct)));
    }

    [Theory]
    [InlineData("code", "code")]
    [InlineData("metric", "rule.metric")]
    [InlineData("threshold", "rule.threshold")]
    [InlineData("hour", "rule.threshold")]
    [InlineData("icon", "icon")]
    public async Task CreateAchievement_InvalidBody_Returns400(string problem, string field)
    {
        var body = AchievementBody($"test_{Guid.NewGuid():N}"[..30]);
        switch (problem)
        {
            case "code": body["code"] = "Primer Paso"; break;
            case "metric": body["rule"]!["metric"] = "kudos"; break;
            case "threshold": body["rule"]!["threshold"] = 0; break;
            case "hour": body["rule"] = new JsonObject { ["metric"] = "started_before_hour", ["threshold"] = 25 }; break;
            case "icon": body["icon"] = "Trophy Outline"; break;
        }

        var response = await SendAsync(HttpMethod.Post, _achievements, _admin.Token, body.ToJsonString());

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.True((await response.Content.ReadFromJsonAsync<JsonElement>(Ct)).GetProperty("errors").TryGetProperty(field, out _));
    }

    [Fact]
    public async Task Catalog_ARunnerOrNoSession_IsRefused()
    {
        Assert.Equal(HttpStatusCode.Forbidden, (await SendAsync(HttpMethod.Get, _challenges, _runner.Token)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await SendAsync(HttpMethod.Post, _achievements, _runner.Token, AchievementBody("x_y").ToJsonString())).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await SendAsync(HttpMethod.Get, _achievements, null)).StatusCode);
    }

    private async Task<JsonElement> CreateChallengeAsync(int startsInDays)
    {
        var now = DateTimeOffset.UtcNow;
        var body = new JsonObject
        {
            ["title"] = $"Reto admin {Guid.NewGuid():N}"[..30],
            ["description"] = "Creado por la prueba",
            ["metric"] = "distance_m",
            ["goal"] = 10000,
            ["startsAt"] = now.AddDays(startsInDays),
            ["endsAt"] = now.AddDays(startsInDays + 7),
            ["xp"] = 100,
        };
        var response = await SendAsync(HttpMethod.Post, _challenges, _admin.Token, body.ToJsonString());
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var created = await response.Content.ReadFromJsonAsync<JsonElement>(Ct);
        _createdChallenges.Add(created.GetProperty("id").GetGuid());
        return created;
    }

    private static string ChallengeBody(JsonElement challenge, decimal? goal = null, string? title = null) =>
        new JsonObject
        {
            ["title"] = title ?? challenge.GetProperty("title").GetString(),
            ["description"] = challenge.GetProperty("description").GetString(),
            ["metric"] = challenge.GetProperty("metric").GetString(),
            ["goal"] = goal ?? challenge.GetProperty("goal").GetDecimal(),
            ["startsAt"] = challenge.GetProperty("startsAt").GetDateTimeOffset(),
            ["endsAt"] = challenge.GetProperty("endsAt").GetDateTimeOffset(),
            ["xp"] = challenge.GetProperty("xp").GetInt32(),
        }.ToJsonString();

    private async Task<JsonElement> CreateAchievementAsync()
    {
        var response = await SendAsync(HttpMethod.Post, _achievements, _admin.Token, AchievementBody($"test_{Guid.NewGuid():N}"[..30]).ToJsonString());
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var created = await response.Content.ReadFromJsonAsync<JsonElement>(Ct);
        _createdAchievements.Add(created.GetProperty("id").GetGuid());
        return created;
    }

    // A threshold nobody reaches, so the medal never unlocks in the other tests that share the database
    private static JsonObject AchievementBody(string code, double threshold = 1e12) => new()
    {
        ["code"] = code,
        ["name"] = "Medalla de prueba",
        ["description"] = "Creada por la prueba",
        ["icon"] = "trophy-outline",
        ["category"] = "special",
        ["rule"] = new JsonObject { ["metric"] = "total_distance_m", ["threshold"] = threshold },
        ["xp"] = 10,
        ["sortOrder"] = 999,
    };

    private async Task<JsonElement> GetAsync(string token, string url)
    {
        var response = await SendAsync(HttpMethod.Get, url, token);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return await response.Content.ReadFromJsonAsync<JsonElement>(Ct);
    }

    private async Task<HttpResponseMessage> SendAsync(HttpMethod method, string url, string? token, string? json = null)
    {
        var request = new HttpRequestMessage(method, url);
        if (json is not null)
        {
            request.Content = new StringContent(json, System.Text.Encoding.UTF8, "application/json");
        }

        if (token is not null)
        {
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        }

        return await _app.Client.SendAsync(request, Ct);
    }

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
}
