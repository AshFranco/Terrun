using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Terrun.Api.Modules.Identity.Jobs;
using Terrun.Api.Modules.Identity.Services;
using Terrun.Api.Modules.Profiles.Photos;
using Terrun.Api.Tests.Infrastructure;
using Terrun.Api.Tests.Persistence;
using Terrun.Api.Tests.Territory;
using Terrun.Domain.Clubs;
using Terrun.Domain.Identity;
using Terrun.Domain.Notifications;
using Terrun.Domain.Territory;
using Terrun.Infrastructure.Persistence;

namespace Terrun.Api.Tests.Identity;

// #219 (LLD §4.5, D-73): an admin deletes the account that asked for it by email. The request blocks it at once; the
// hourly AccountDeletionJob purges its data, hands its zones and crown to the next runner and anonymizes the row, keeping
// only the consents and the audit log (Privacy Policy v1.0 §6.3)
[Collection(MigratedDatabaseCollection.Name)]
public sealed class AccountDeletionTests(MigratedDatabaseFixture database, S3Fixture s3) : IAsyncLifetime, IClassFixture<S3Fixture>
{
    private const string _url = "/api/v1/admin/account-deletions";
    private static readonly byte[] _jpeg = [0xFF, 0xD8, 0xFF, 0xE0, 1, 2, 3, 4, 5, 6, 0xFF, 0xD9];
    private static readonly HttpClient _bucket = new();

    private AuthTestApp _app = null!;
    private string _adminToken = null!;

    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    public async ValueTask InitializeAsync()
    {
        _app = new AuthTestApp(database, settings: s3.Settings);
        (_, _adminToken) = await AccountAsync(UserRole.Admin);
    }

    public ValueTask DisposeAsync() => _app.DisposeAsync();

    [Theory]
    [InlineData(UserRole.Runner)]
    [InlineData(UserRole.Moderator)]
    public async Task Request_NotAnAdmin_Returns403(UserRole role)
    {
        var (_, token) = await AccountAsync(role);
        var target = await RunnerAsync();

        var response = await PostAsync(token, new { email = target.Email });

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
        Assert.Equal(UserStatus.Active, (await UserAsync(target.Id)).Status);
    }

    [Fact]
    public async Task Request_WithoutToken_Returns401()
    {
        var response = await _app.Client.PostAsJsonAsync(_url, new { email = AuthTestApp.NewEmail() }, Ct);

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task Request_UnknownEmail_Returns404()
    {
        var response = await PostAsync(_adminToken, new { email = AuthTestApp.NewEmail() });

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task Request_EmptyEmail_Returns400()
    {
        var response = await PostAsync(_adminToken, new { email = "" });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    // Blocked at once: the access token, the refresh token and the password stop working and push stops; asking twice
    // changes nothing
    [Fact]
    public async Task Request_BlocksTheAccountAtOnce()
    {
        var target = await RunnerAsync();
        var device = await SendAsync(HttpMethod.Post, "/api/v1/me/devices", target.Token,
            new { expoToken = $"ExponentPushToken[{Guid.NewGuid():N}]", platform = "android" });
        Assert.Equal(HttpStatusCode.NoContent, device.StatusCode);

        var response = await PostAsync(_adminToken, new { email = target.Email.ToUpperInvariant() });
        var again = await PostAsync(_adminToken, new { email = target.Email });

        Assert.Equal(HttpStatusCode.Accepted, response.StatusCode);
        Assert.Equal(HttpStatusCode.Accepted, again.StatusCode);
        var body = await response.Content.ReadFromJsonAsync<JsonElement>(Ct);
        var requestedAt = body.GetProperty("requestedAt").GetDateTimeOffset();
        Assert.Equal(target.Id, body.GetProperty("userId").GetGuid());
        Assert.Equal(requestedAt.AddHours(24), body.GetProperty("purgeBy").GetDateTimeOffset());
        Assert.Equal(requestedAt, (await (await PostAsync(_adminToken, new { email = target.Email })).Content.ReadFromJsonAsync<JsonElement>(Ct)).GetProperty("requestedAt").GetDateTimeOffset());

        Assert.Equal(HttpStatusCode.Unauthorized, (await SendAsync(HttpMethod.Get, "/api/v1/me", target.Token)).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await _app.RefreshAsync(target.RefreshToken)).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await _app.LoginAsync(target.Email)).StatusCode);

        var user = await UserAsync(target.Id);
        Assert.Equal((UserStatus.Deleted, target.Email), (user.Status, user.Email));
        Assert.Equal(0, await _app.QueryAsync(db => db.PushDevices.CountAsync(d => d.UserId == target.Id, Ct)));
        Assert.Equal(1, await AuditCountAsync(target.Id, AuditTrail.AccountDeletionRequested));
    }

    // A rules the neighborhood with 4 zones; B ties A in three of them. Once A is purged, B gains those three zones (not
    // stolen: nobody stole them) and the crown, the zone A held alone is left without owner, and nothing of A remains but
    // the anonymized row, the consents and the audit log. The job runs twice: the second run changes nothing
    [Fact]
    public async Task Purge_HandsTheTerritoryOnAndAnonymizesTheAccount()
    {
        var hood = await TestNeighborhood.CreateAsync(_app);
        var a = await RunnerAsync();
        var b = await RunnerAsync();
        for (var i = 0; i < 4; i++)
        {
            await TerritoryTestKit.RunAsync(_app, a.Token, hood.Zones[i].Centers, 200 - (i * 2), TestZone.AllSubCells);
        }

        for (var i = 1; i < 4; i++)
        {
            await TerritoryTestKit.RunAsync(_app, b.Token, hood.Zones[i].Centers, 100 - (i * 2), TestZone.AllSubCells);
        }

        Assert.Equal(a.Id, (await RulerAsync(hood)).RulerId);
        Assert.Equal(HttpStatusCode.Accepted, (await PostAsync(_adminToken, new { email = a.Email })).StatusCode);

        await RunJobAsync();
        await RunJobAsync();

        var zones = hood.Zones.Take(4).Select(z => z.H3).ToArray();
        var owners = await _app.QueryAsync(db => db.ZoneOwnerships.AsNoTracking().Where(o => zones.Contains(o.ZoneH3)).ToDictionaryAsync(o => o.ZoneH3, o => o.OwnerId, Ct));
        var conquerors = await _app.QueryAsync(db => db.Zones.AsNoTracking().Where(z => zones.Contains(z.H3)).ToDictionaryAsync(z => z.H3, z => z.TotalConquerors, Ct));
        Assert.Null(owners[zones[0]]);
        Assert.All(zones.Skip(1), zone => Assert.Equal(b.Id, owners[zone]));
        Assert.Equal([0, 1, 1, 1], zones.Select(z => conquerors[z]));

        var ruler = await RulerAsync(hood);
        Assert.Equal((b.Id, 3), (ruler.RulerId, ruler.ZonesOwned));
        var events = await _app.QueryAsync(db => db.ZoneEvents.AsNoTracking()
            .Where(e => (e.ZoneH3 != null && zones.Contains(e.ZoneH3.Value)) || e.NeighborhoodId == hood.Id).ToListAsync(Ct));
        Assert.DoesNotContain(events, e => e.UserId == a.Id || e.PreviousOwnerId == a.Id);
        Assert.DoesNotContain(events, e => e.Type == ZoneEventType.Stolen);
        Assert.Equal(3, events.Count(e => e.Type == ZoneEventType.OwnershipGained && e.UserId == b.Id));
        Assert.Single(events, e => e.Type == ZoneEventType.RulerGained && e.UserId == b.Id);
        var statsB = await _app.QueryAsync(db => db.UserStats.AsNoTracking().SingleAsync(s => s.UserId == b.Id, Ct));
        Assert.Equal((3, 0), (statsB.ZonesOwned, statsB.TotalSteals));
        Assert.Equal(1, await _app.QueryAsync(db => db.Notifications.CountAsync(n => n.UserId == b.Id && n.Type == NotificationType.NeighborhoodRulerGained, Ct)));

        var left = await _app.QueryAsync(async db => new[]
        {
            await db.Activities.CountAsync(x => x.UserId == a.Id, Ct),
            await db.CellVisits.CountAsync(x => x.UserId == a.Id, Ct),
            await db.ZoneProgress.CountAsync(x => x.UserId == a.Id, Ct),
            await db.Conquests.CountAsync(x => x.UserId == a.Id, Ct),
            await db.XpTransactions.CountAsync(x => x.UserId == a.Id, Ct),
            await db.UserAchievements.CountAsync(x => x.UserId == a.Id, Ct),
            await db.Notifications.CountAsync(x => x.UserId == a.Id, Ct),
            await db.RefreshTokens.CountAsync(x => x.UserId == a.Id, Ct),
            await db.VerificationTokens.CountAsync(x => x.UserId == a.Id, Ct),
            await db.UserPreferences.CountAsync(x => x.UserId == a.Id, Ct),
            await db.UserStats.CountAsync(x => x.UserId == a.Id, Ct),
            await db.Profiles.CountAsync(x => x.UserId == a.Id, Ct),
        });
        Assert.All(left, count => Assert.Equal(0, count));

        var user = await UserAsync(a.Id);
        Assert.Equal(AccountDeletionService.AnonymousEmail(a.Id, a.Email), user.Email);
        Assert.EndsWith(AccountDeletionService.AnonymousEmailDomain, user.Email, StringComparison.Ordinal);
        Assert.Equal((UserStatus.Deleted, (string?)null, false), (user.Status, user.PasswordHash, user.IsEmailVerified));
        Assert.NotEqual(0, await _app.QueryAsync(db => db.Consents.CountAsync(c => c.UserId == a.Id, Ct)));
        Assert.Equal(1, await AuditCountAsync(a.Id, AuditTrail.AccountPurged));
    }

    // The photo leaves the bucket, and the same email can sign up again as a new account
    [Fact]
    public async Task Purge_DeletesThePhotoAndFreesTheEmail()
    {
        var target = await RunnerAsync();
        var key = await UploadPhotoAsync(target.Token);
        Assert.NotNull(await FindPhotoAsync(key));

        await PostAsync(_adminToken, new { email = target.Email });
        await RunJobAsync();

        Assert.Null(await FindPhotoAsync(key));
        var again = await _app.RegisterAsync(target.Email);
        Assert.Equal(HttpStatusCode.Created, again.StatusCode);
        var newId = (await again.Content.ReadFromJsonAsync<JsonElement>(Ct)).GetProperty("user").GetProperty("id").GetGuid();
        Assert.NotEqual(target.Id, newId);
    }

    // An account that was not deleted is never touched by the job
    [Fact]
    public async Task Job_LeavesActiveAccountsAlone()
    {
        var target = await RunnerAsync();

        await RunJobAsync();

        var user = await UserAsync(target.Id);
        Assert.Equal((UserStatus.Active, target.Email), (user.Status, user.Email));
        Assert.Equal(1, await _app.QueryAsync(db => db.Profiles.CountAsync(p => p.UserId == target.Id, Ct)));
    }

    // The only admin leaves: the active member who has been there the longest takes over (never a pending request, even if
    // older), and a club with nobody left goes away
    [Fact]
    public async Task Purge_TakesTheRunnerOutOfTheirClubs()
    {
        var admin = await RunnerAsync();
        var (pending, first, second) = (await RunnerAsync(), await RunnerAsync(), await RunnerAsync());
        var shared = await CreateClubAsync(admin);
        var alone = await CreateClubAsync(admin);
        foreach (var runner in new[] { pending, first, second })
        {
            Assert.Equal(HttpStatusCode.OK, (await SendAsync(HttpMethod.Post, $"/api/v1/clubs/{shared}/members", runner.Token)).StatusCode);
            _app.Clock.Advance(TimeSpan.FromSeconds(1));
        }

        await _app.QueryAsync(db => db.ClubMembers.Where(m => m.ClubId == shared && m.UserId == pending.Id)
            .ExecuteUpdateAsync(set => set.SetProperty(m => m.Status, ClubMemberStatus.Pending), Ct));

        Assert.Equal(HttpStatusCode.Accepted, (await PostAsync(_adminToken, new { email = admin.Email })).StatusCode);
        await RunJobAsync();

        var left = await _app.QueryAsync(db => db.ClubMembers.AsNoTracking().Where(m => m.ClubId == shared).ToListAsync(Ct));
        Assert.DoesNotContain(left, m => m.UserId == admin.Id);
        Assert.Equal(first.Id, left.Single(m => m.Role == ClubRole.Admin).UserId);
        Assert.Equal(2, await _app.QueryAsync(db => db.Clubs.Where(c => c.Id == shared).Select(c => c.MemberCount).SingleAsync(Ct)));
        Assert.False(await _app.QueryAsync(db => db.Clubs.AnyAsync(c => c.Id == alone, Ct)));
    }

    // A suspended account cannot manage the club, so the next active one takes over
    [Fact]
    public async Task Purge_GivesTheClubToAnActiveAccountBeforeAnOlderSuspendedOne()
    {
        var (admin, suspended, active) = (await RunnerAsync(), await RunnerAsync(), await RunnerAsync());
        var club = await CreateClubAsync(admin);
        foreach (var runner in new[] { suspended, active })
        {
            Assert.Equal(HttpStatusCode.OK, (await SendAsync(HttpMethod.Post, $"/api/v1/clubs/{club}/members", runner.Token)).StatusCode);
            _app.Clock.Advance(TimeSpan.FromSeconds(1));
        }

        await _app.QueryAsync(db => db.Users.Where(u => u.Id == suspended.Id)
            .ExecuteUpdateAsync(set => set.SetProperty(u => u.Status, UserStatus.Suspended), Ct));

        Assert.Equal(HttpStatusCode.Accepted, (await PostAsync(_adminToken, new { email = admin.Email })).StatusCode);
        await RunJobAsync();

        var left = await _app.QueryAsync(db => db.ClubMembers.AsNoTracking().Where(m => m.ClubId == club).ToListAsync(Ct));
        Assert.Equal(2, left.Count);
        Assert.Equal(active.Id, left.Single(m => m.Role == ClubRole.Admin).UserId);
    }

    private async Task<Guid> CreateClubAsync(Runner runner)
    {
        var response = await SendAsync(HttpMethod.Post, "/api/v1/clubs", runner.Token, new { name = $"Club {Guid.NewGuid():N}"[..20] });
        response.EnsureSuccessStatusCode();
        return (await response.Content.ReadFromJsonAsync<JsonElement>(Ct)).GetProperty("id").GetGuid();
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

    private async Task<Runner> RunnerAsync()
    {
        var email = AuthTestApp.NewEmail();
        var session = await _app.RegisterOkAsync(email);
        return new Runner(
            session.GetProperty("user").GetProperty("id").GetGuid(),
            email,
            session.GetProperty("accessToken").GetString()!,
            session.GetProperty("refreshToken").GetString()!);
    }

    private async Task RunJobAsync()
    {
        await using var scope = _app.Services.CreateAsyncScope();
        await scope.ServiceProvider.GetServices<Terrun.Api.Jobs.IScheduledJob>().OfType<AccountDeletionJob>().Single().RunAsync(Ct);
    }

    private Task<AppUser> UserAsync(Guid id) => _app.QueryAsync(db => db.Users.AsNoTracking().SingleAsync(u => u.Id == id, Ct));

    private Task<NeighborhoodRuler> RulerAsync(TestNeighborhood hood) =>
        _app.QueryAsync(db => db.NeighborhoodRulers.AsNoTracking().SingleAsync(r => r.NeighborhoodId == hood.Id, Ct));

    private Task<int> AuditCountAsync(Guid userId, string action) =>
        _app.QueryAsync(db => db.AuditLogs.CountAsync(l => l.EntityId == userId.ToString() && l.Action == action, Ct));

    private async Task<string> UploadPhotoAsync(string token)
    {
        var response = await SendAsync(HttpMethod.Post, "/api/v1/me/photo/upload-url", token, new { contentType = "image/jpeg", sizeBytes = _jpeg.Length });
        var target = await response.Content.ReadFromJsonAsync<JsonElement>(Ct);
        using var content = new ByteArrayContent(_jpeg);
        content.Headers.ContentType = new MediaTypeHeaderValue("image/jpeg");
        (await _bucket.PutAsync(new Uri(target.GetProperty("uploadUrl").GetString()!), content, Ct)).EnsureSuccessStatusCode();
        var key = target.GetProperty("key").GetString()!;
        (await SendAsync(HttpMethod.Put, "/api/v1/me/photo", token, new { key })).EnsureSuccessStatusCode();
        return key;
    }

    private async Task<StoredPhoto?> FindPhotoAsync(string key)
    {
        await using var scope = _app.Services.CreateAsyncScope();
        return await scope.ServiceProvider.GetRequiredService<IPhotoStorage>().FindAsync(key, Ct);
    }

    private Task<HttpResponseMessage> PostAsync(string token, object body) => SendAsync(HttpMethod.Post, _url, token, body);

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

    private sealed record Runner(Guid Id, string Email, string Token, string RefreshToken);
}
