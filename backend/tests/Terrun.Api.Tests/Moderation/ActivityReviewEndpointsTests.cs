using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Terrun.Api.Tests.Identity;
using Terrun.Api.Tests.Persistence;
using Terrun.Domain.Activities;
using Terrun.Domain.Identity;
using Terrun.Domain.Moderation;

namespace Terrun.Api.Tests.Moderation;

// CTZ-77a (D-70, issue #142): a moderator lists the activities the anti-cheat left in review and approves them (the
// activity is processed again and adds territory) or rejects them. Only moderator and admin reach /admin/reviews
[Collection(MigratedDatabaseCollection.Name)]
public sealed class ActivityReviewEndpointsTests(MigratedDatabaseFixture database) : IAsyncLifetime
{
    private const double _earthRadiusM = 6_371_008.8;

    // 2:26 min/km: faster than anticheat.min_pace_s_per_km (150 s/km), so the anti-cheat sends it to review (MT-04)
    private const double _cheatSpeedMps = 1000.0 / 146;

    private AuthTestApp _app = null!;
    private string _runnerToken = null!;
    private string _moderatorToken = null!;
    private Guid _moderatorId;

    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    public async ValueTask InitializeAsync()
    {
        _app = new AuthTestApp(database);
        _runnerToken = (await _app.RegisterOkAsync(AuthTestApp.NewEmail())).GetProperty("accessToken").GetString()!;
        (_moderatorId, _moderatorToken) = await StaffAsync(UserRole.Moderator);
    }

    public ValueTask DisposeAsync() => _app.DisposeAsync();

    [Fact]
    public async Task Reviews_AsRunner_Returns403()
    {
        var id = await UploadInReviewAsync(hoursAgo: 60);
        var reviewId = await ReviewIdAsync(id);

        var list = await SendAsync(HttpMethod.Get, "/api/v1/admin/reviews", _runnerToken);
        var resolve = await SendAsync(HttpMethod.Post, $"/api/v1/admin/reviews/{reviewId}/resolve", _runnerToken, new { decision = "approve" });

        Assert.Equal(HttpStatusCode.Forbidden, list.StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, resolve.StatusCode);
        Assert.Equal(ReviewStatus.Pending, (await LoadReviewAsync(reviewId)).Status);
    }

    [Fact]
    public async Task Reviews_WithoutToken_Returns401()
    {
        var response = await _app.Client.GetAsync("/api/v1/admin/reviews", Ct);

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task List_AsModerator_ShowsThePendingReviewWithItsRulesAndActivity()
    {
        var id = await UploadInReviewAsync(hoursAgo: 61);
        var reviewId = await ReviewIdAsync(id);

        var response = await SendAsync(HttpMethod.Get, "/api/v1/admin/reviews?limit=100", _moderatorToken);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var reviews = (await response.Content.ReadFromJsonAsync<JsonElement>(Ct)).EnumerateArray().ToList();
        var review = reviews.Single(r => r.GetProperty("id").GetGuid() == reviewId);
        var rule = review.GetProperty("violatedRules").EnumerateArray().Single();
        var activity = review.GetProperty("activity");

        Assert.All(reviews, r => Assert.Equal("pending", r.GetProperty("status").GetString()));
        Assert.Equal("min_pace", rule.GetProperty("rule").GetString());
        Assert.Equal(150, rule.GetProperty("limit").GetDouble());
        Assert.Equal(id, activity.GetProperty("id").GetGuid());
        Assert.Equal("in_review", activity.GetProperty("status").GetString());
        Assert.False(string.IsNullOrEmpty(activity.GetProperty("handle").GetString()));
        Assert.True(activity.GetProperty("distanceM").GetDouble() > 0);
    }

    [Fact]
    public async Task Approve_ProcessesTheActivityAgainAndItAddsTerritoryAndXp()
    {
        var id = await UploadInReviewAsync(hoursAgo: 62);
        var reviewId = await ReviewIdAsync(id);

        var response = await SendAsync(HttpMethod.Post, $"/api/v1/admin/reviews/{reviewId}/resolve", _moderatorToken,
            new { decision = "approve", note = "Corredor de élite, ritmo verificado" });
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = await response.Content.ReadFromJsonAsync<JsonElement>(Ct);
        await WaitUntilProcessedAsync(id);
        var activity = await LoadActivityAsync(id);
        var review = await LoadReviewAsync(reviewId);

        Assert.Equal("approved", body.GetProperty("status").GetString());
        Assert.Equal(ActivityStatus.Processed, activity.Status);
        Assert.Null(activity.StatusReason);
        Assert.True(activity.XpEarned > 0);
        Assert.True(await _app.QueryAsync(db => db.CellVisits.AnyAsync(v => v.ActivityId == id, Ct)));
        Assert.Equal(ReviewStatus.Approved, review.Status);
        Assert.Equal(_moderatorId, review.ReviewerId);
        Assert.Equal("Corredor de élite, ritmo verificado", review.Note);
        Assert.NotNull(review.ResolvedAt);
        Assert.True(await AuditedAsync("activity_review_approved", reviewId));
    }

    [Fact]
    public async Task Reject_LeavesTheActivityRejectedWithoutTerritory()
    {
        var id = await UploadInReviewAsync(hoursAgo: 63);
        var reviewId = await ReviewIdAsync(id);

        var response = await SendAsync(HttpMethod.Post, $"/api/v1/admin/reviews/{reviewId}/resolve", _moderatorToken, new { decision = "reject" });
        var activity = await LoadActivityAsync(id);
        var review = await LoadReviewAsync(reviewId);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(ActivityStatus.Rejected, activity.Status);
        Assert.Equal(0, activity.XpEarned);
        Assert.False(await _app.QueryAsync(db => db.CellVisits.AnyAsync(v => v.ActivityId == id, Ct)));
        Assert.Equal(ReviewStatus.Rejected, review.Status);
        Assert.Equal(_moderatorId, review.ReviewerId);
        Assert.True(await AuditedAsync("activity_review_rejected", reviewId));
    }

    [Fact]
    public async Task Resolve_AlreadyResolved_Returns409AndKeepsTheFirstDecision()
    {
        var id = await UploadInReviewAsync(hoursAgo: 64);
        var reviewId = await ReviewIdAsync(id);
        await SendAsync(HttpMethod.Post, $"/api/v1/admin/reviews/{reviewId}/resolve", _moderatorToken, new { decision = "reject" });

        var again = await SendAsync(HttpMethod.Post, $"/api/v1/admin/reviews/{reviewId}/resolve", _moderatorToken, new { decision = "approve" });

        Assert.Equal(HttpStatusCode.Conflict, again.StatusCode);
        Assert.Equal("REVIEW_ALREADY_RESOLVED", await AuthTestApp.CodeOfAsync(again));
        Assert.Equal(ActivityStatus.Rejected, (await LoadActivityAsync(id)).Status);
    }

    [Fact]
    public async Task Resolve_UnknownReview_Returns404()
    {
        var response = await SendAsync(HttpMethod.Post, $"/api/v1/admin/reviews/{Guid.NewGuid()}/resolve", _moderatorToken, new { decision = "approve" });

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    // Lesson of #199: a body without the decision is a 400, never a silent default
    [Theory]
    [InlineData("{}")]
    [InlineData("{\"decision\":\"maybe\"}")]
    [InlineData("{\"decision\":\"approve\",\"note\":\"" + "x" + "\"}")]
    public async Task Resolve_InvalidBody_Returns400(string json)
    {
        var id = await UploadInReviewAsync(hoursAgo: 65 + json.Length);
        var reviewId = await ReviewIdAsync(id);
        var body = json.Replace("\"x\"", $"\"{new string('x', 501)}\"", StringComparison.Ordinal);
        var request = new HttpRequestMessage(HttpMethod.Post, $"/api/v1/admin/reviews/{reviewId}/resolve")
        {
            Content = new StringContent(body, System.Text.Encoding.UTF8, "application/json"),
        };
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", _moderatorToken);

        var response = await _app.Client.SendAsync(request, Ct);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal(ReviewStatus.Pending, (await LoadReviewAsync(reviewId)).Status);
    }

    [Fact]
    public async Task Resolve_AsAdmin_IsAllowed()
    {
        var (_, adminToken) = await StaffAsync(UserRole.Admin);
        var id = await UploadInReviewAsync(hoursAgo: 90);
        var reviewId = await ReviewIdAsync(id);

        var response = await SendAsync(HttpMethod.Post, $"/api/v1/admin/reviews/{reviewId}/resolve", adminToken, new { decision = "reject" });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    // The role goes in the token (claim role), so the staff member logs in again after the change
    private async Task<(Guid Id, string Token)> StaffAsync(UserRole role)
    {
        var email = AuthTestApp.NewEmail();
        var registered = await _app.RegisterOkAsync(email);
        var userId = registered.GetProperty("user").GetProperty("id").GetGuid();
        await _app.QueryAsync(db => db.Users.Where(u => u.Id == userId)
            .ExecuteUpdateAsync(set => set.SetProperty(u => u.Role, role), Ct));
        var login = await _app.LoginAsync(email);
        Assert.Equal(HttpStatusCode.OK, login.StatusCode);
        var token = (await login.Content.ReadFromJsonAsync<JsonElement>(Ct)).GetProperty("accessToken").GetString()!;
        return (userId, token);
    }

    private async Task<Guid> UploadInReviewAsync(int hoursAgo)
    {
        var startedAt = new DateTimeOffset(_app.Clock.GetUtcNow().UtcDateTime, TimeSpan.Zero).AddHours(-hoursAgo);
        const int intervalS = 5;
        var body = new
        {
            clientId = Guid.NewGuid(),
            type = "run",
            startedAt,
            endedAt = startedAt.AddSeconds((240 * intervalS) + 1),
            points = Enumerable.Range(0, 241).Select(i => new
            {
                seq = i,
                segment = 0,
                recordedAt = startedAt.AddSeconds(i * intervalS),
                lat = 10.0 + (i * _cheatSpeedMps * intervalS / _earthRadiusM * 180 / Math.PI),
                lon = -61.0,
                accuracyM = 5,
            }),
        };
        var response = await SendAsync(HttpMethod.Post, "/api/v1/activities", _runnerToken, body);
        Assert.Equal(HttpStatusCode.Accepted, response.StatusCode);
        var id = (await response.Content.ReadFromJsonAsync<JsonElement>(Ct)).GetProperty("id").GetGuid();
        await WaitUntilProcessedAsync(id);
        Assert.Equal(ActivityStatus.InReview, (await LoadActivityAsync(id)).Status);
        return id;
    }

    private async Task<HttpResponseMessage> SendAsync(HttpMethod method, string url, string token, object? body = null)
    {
        var request = new HttpRequestMessage(method, url);
        if (body is not null)
        {
            request.Content = JsonContent.Create(body);
        }

        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        return await _app.Client.SendAsync(request, Ct);
    }

    // The queue processes an upload (and an approved activity) right away (D-36)
    private async Task WaitUntilProcessedAsync(Guid id)
    {
        var deadline = DateTimeOffset.UtcNow.AddSeconds(15);
        while (await _app.QueryAsync(db => db.Activities.AnyAsync(a => a.Id == id && (a.Status == ActivityStatus.Pending || a.Status == ActivityStatus.Processing), Ct)))
        {
            Assert.True(DateTimeOffset.UtcNow < deadline, "The activity was not processed in 15 s.");
            await Task.Delay(TimeSpan.FromMilliseconds(100), Ct);
        }
    }

    private Task<Guid> ReviewIdAsync(Guid activityId) =>
        _app.QueryAsync(db => db.ActivityReviews.Where(r => r.ActivityId == activityId).Select(r => r.Id).SingleAsync(Ct));

    private Task<ActivityReview> LoadReviewAsync(Guid id) =>
        _app.QueryAsync(db => db.ActivityReviews.AsNoTracking().SingleAsync(r => r.Id == id, Ct));

    private Task<Activity> LoadActivityAsync(Guid id) =>
        _app.QueryAsync(db => db.Activities.AsNoTracking().SingleAsync(a => a.Id == id, Ct));

    private Task<bool> AuditedAsync(string action, Guid reviewId) =>
        _app.QueryAsync(db => db.AuditLogs.AnyAsync(l => l.Action == action && l.EntityId == reviewId.ToString() && l.UserId == _moderatorId, Ct));
}
