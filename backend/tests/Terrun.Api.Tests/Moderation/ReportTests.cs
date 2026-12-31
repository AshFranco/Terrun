using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Terrun.Api.Tests.Identity;
using Terrun.Api.Tests.Persistence;
using Terrun.Api.Tests.Territory;
using Terrun.Domain.Identity;

namespace Terrun.Api.Tests.Moderation;

// CTZ-77 (LLD §3.2 M12, §7.2): reports, suspensions, roles and the audit log
[Collection(MigratedDatabaseCollection.Name)]
public sealed class ReportTests(MigratedDatabaseFixture database) : IAsyncLifetime
{
    private AuthTestApp _app = null!;
    private Account _reporter = null!;
    private Account _reported = null!;
    private Account _moderator = null!;

    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    public async ValueTask InitializeAsync()
    {
        _app = new AuthTestApp(database);
        _reporter = await AccountAsync();
        _reported = await AccountAsync();
        _moderator = await AccountAsync(UserRole.Moderator);
    }

    public ValueTask DisposeAsync() => _app.DisposeAsync();

    [Fact]
    public async Task Report_CommentHidden_DisappearsAndIsAudited()
    {
        var activityId = await RunAsync(_reporter);
        var commentId = (await SendAsync(_reported, HttpMethod.Post, $"/activities/{activityId}/comments", HttpStatusCode.Created, new { body = "Insulto" })).GetProperty("id").GetGuid();

        var id = await ReportAsync("comment", commentId);
        Assert.Equal(id, await ReportAsync("comment", commentId));

        var listed = await FindAsync(id, "open");
        Assert.Equal("Insulto", listed.GetProperty("target").GetProperty("text").GetString());
        Assert.Equal(_reported.Id, listed.GetProperty("target").GetProperty("userId").GetGuid());

        await SendAsync(_moderator, HttpMethod.Post, $"/admin/reports/{id}/resolve", HttpStatusCode.OK, new { decision = "take_in_review" });
        var resolved = await SendAsync(_moderator, HttpMethod.Post, $"/admin/reports/{id}/resolve", HttpStatusCode.OK, new { decision = "resolve", action = "hide_content", note = "Insulto" });
        Assert.Equal("resolved", resolved.GetProperty("status").GetString());
        await SendAsync(_moderator, HttpMethod.Post, $"/admin/reports/{id}/resolve", HttpStatusCode.Conflict, new { decision = "dismiss" });

        Assert.Equal(0, (await SendAsync(_reporter, HttpMethod.Get, $"/activities/{activityId}/comments", HttpStatusCode.OK)).GetProperty("items").GetArrayLength());
        Assert.Equal(2, await _app.QueryAsync(db => db.AuditLogs.CountAsync(a => a.Action == "report_updated" && a.EntityId == id.ToString(), Ct)));
    }

    [Fact]
    public async Task Report_ActivityHidden_IsOnlyForItsOwner()
    {
        var activityId = await RunAsync(_reported);
        var id = await ReportAsync("activity", activityId);

        await SendAsync(_moderator, HttpMethod.Post, $"/admin/reports/{id}/resolve", HttpStatusCode.OK, new { decision = "resolve", action = "hide_content" });

        await SendAsync(_reporter, HttpMethod.Get, $"/activities/{activityId}", HttpStatusCode.NotFound);
        await SendAsync(_reported, HttpMethod.Get, $"/activities/{activityId}", HttpStatusCode.OK);
    }

    [Fact]
    public async Task Report_InvalidOnes_AreRejected()
    {
        var hidden = await RunAsync(_reported, "private");

        await SendAsync(_reporter, HttpMethod.Post, "/reports", HttpStatusCode.NotFound, new { targetType = "activity", targetId = hidden, reason = "spam" });
        await SendAsync(_reporter, HttpMethod.Post, "/reports", HttpStatusCode.NotFound, new { targetType = "club", targetId = Guid.NewGuid(), reason = "spam" });
        await SendAsync(_reporter, HttpMethod.Post, "/reports", HttpStatusCode.UnprocessableEntity, new { targetType = "user", targetId = _reporter.Id, reason = "spam" });
        await SendAsync(_reporter, HttpMethod.Post, "/reports", HttpStatusCode.BadRequest, new { targetType = "user", targetId = _reported.Id });

        var id = await ReportAsync("user", _reported.Id);
        await SendAsync(_moderator, HttpMethod.Post, $"/admin/reports/{id}/resolve", HttpStatusCode.UnprocessableEntity, new { decision = "resolve", action = "hide_content" });
        await SendAsync(_moderator, HttpMethod.Post, $"/admin/reports/{id}/resolve", HttpStatusCode.BadRequest, new { decision = "dismiss", action = "suspend_user" });
        await FindAsync(id, "open");
    }

    [Fact]
    public async Task Suspension_CutsTheSessionHidesTheRunnerAndCanBeUndone()
    {
        var activityId = await RunAsync(_reported);
        var id = await ReportAsync("user", _reported.Id);
        await SendAsync(_moderator, HttpMethod.Post, $"/admin/reports/{id}/resolve", HttpStatusCode.OK, new { decision = "resolve", action = "suspend_user" });

        await SendAsync(_reported, HttpMethod.Get, "/me", HttpStatusCode.Unauthorized);
        var login = await _app.LoginAsync(_reported.Email);
        Assert.Equal(HttpStatusCode.Forbidden, login.StatusCode);
        Assert.Contains("USER_SUSPENDED", await login.Content.ReadAsStringAsync(Ct), StringComparison.Ordinal);
        await SendAsync(_reporter, HttpMethod.Get, $"/users/{_reported.Id}", HttpStatusCode.NotFound);
        await SendAsync(_reporter, HttpMethod.Get, $"/activities/{activityId}", HttpStatusCode.NotFound);

        await SendAsync(_moderator, HttpMethod.Post, $"/admin/users/{_reported.Id}/suspend", HttpStatusCode.OK, new { isSuspended = false });

        Assert.Equal(HttpStatusCode.OK, (await _app.LoginAsync(_reported.Email)).StatusCode);
        await SendAsync(_reporter, HttpMethod.Get, $"/activities/{activityId}", HttpStatusCode.OK);
    }

    [Fact]
    public async Task AdminEndpoints_RespectTheRoles()
    {
        var admin = await AccountAsync(UserRole.Admin);
        foreach (var path in new[] { "/admin/reports", "/admin/audit-log" })
        {
            await SendAsync(_reporter, HttpMethod.Get, path, HttpStatusCode.Forbidden);
        }

        await SendAsync(_reporter, HttpMethod.Post, $"/admin/users/{_reported.Id}/suspend", HttpStatusCode.Forbidden, new { isSuspended = true });
        await SendAsync(_moderator, HttpMethod.Get, "/admin/audit-log", HttpStatusCode.Forbidden);
        await SendAsync(_moderator, HttpMethod.Put, $"/admin/users/{_reported.Id}/role", HttpStatusCode.Forbidden, new { role = "admin" });
        await SendAsync(_moderator, HttpMethod.Post, $"/admin/users/{admin.Id}/suspend", HttpStatusCode.Forbidden, new { isSuspended = true });
        await SendAsync(admin, HttpMethod.Post, $"/admin/users/{admin.Id}/suspend", HttpStatusCode.UnprocessableEntity, new { isSuspended = true });

        // The new role needs a new session: the old token stops working
        var changed = await SendAsync(admin, HttpMethod.Put, $"/admin/users/{_reported.Id}/role", HttpStatusCode.OK, new { role = "moderator" });
        Assert.Equal("moderator", changed.GetProperty("role").GetString());
        await SendAsync(_reported, HttpMethod.Get, "/me", HttpStatusCode.Unauthorized);
        var log = await SendAsync(admin, HttpMethod.Get, $"/admin/audit-log?userId={admin.Id}&action=role_changed&from=2026-01-01T00:00:00-04:00", HttpStatusCode.OK);
        Assert.Equal(_reported.Id.ToString(), log.EnumerateArray().Single().GetProperty("entityId").GetString());
    }

    private sealed record Account(Guid Id, string Email, string Token);

    private async Task<Account> AccountAsync(UserRole role = UserRole.Runner)
    {
        var email = AuthTestApp.NewEmail();
        var session = await _app.RegisterOkAsync(email);
        var id = session.GetProperty("user").GetProperty("id").GetGuid();
        if (role != UserRole.Runner)
        {
            await _app.QueryAsync(db => db.Users.Where(u => u.Id == id).ExecuteUpdateAsync(set => set.SetProperty(u => u.Role, role), Ct));
            session = await (await _app.LoginAsync(email)).Content.ReadFromJsonAsync<JsonElement>(Ct);
        }

        return new Account(id, email, session.GetProperty("accessToken").GetString()!);
    }

    private async Task<Guid> RunAsync(Account account, string visibility = "public")
    {
        var activity = await TerritoryTestKit.RunAsync(_app, account.Token, TestZone.Fresh().Centers, 3, TestZone.AllSubCells);
        await SendAsync(account, HttpMethod.Patch, $"/activities/{activity.Id}", HttpStatusCode.OK, new { visibility });
        return activity.Id;
    }

    private async Task<Guid> ReportAsync(string targetType, Guid targetId) =>
        (await SendAsync(_reporter, HttpMethod.Post, "/reports", HttpStatusCode.Created, new { targetType, targetId, reason = "harassment", details = "Detalle" })).GetProperty("id").GetGuid();

    private async Task<JsonElement> FindAsync(Guid reportId, string status) =>
        (await SendAsync(_moderator, HttpMethod.Get, $"/admin/reports?status={status}&limit=100", HttpStatusCode.OK))
            .EnumerateArray().Single(r => r.GetProperty("id").GetGuid() == reportId);

    private async Task<JsonElement> SendAsync(Account account, HttpMethod method, string path, HttpStatusCode expected, object? body = null)
    {
        var request = new HttpRequestMessage(method, $"/api/v1{path}");
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", account.Token);
        if (body is not null)
        {
            request.Content = JsonContent.Create(body);
        }

        var response = await _app.Client.SendAsync(request, Ct);
        var text = await response.Content.ReadAsStringAsync(Ct);
        Assert.True(expected == response.StatusCode, $"{method} {path}: {response.StatusCode} {text}");
        return text.Length == 0 ? default : JsonSerializer.Deserialize<JsonElement>(text);
    }
}
