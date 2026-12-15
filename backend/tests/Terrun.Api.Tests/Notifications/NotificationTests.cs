using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Terrun.Api.Modules.Notifications.Push;
using Terrun.Api.Modules.Notifications.Services;
using Terrun.Api.Tests.Activities;
using Terrun.Api.Tests.Identity;
using Terrun.Api.Tests.Persistence;
using Terrun.Api.Tests.Territory;
using Terrun.Domain.Notifications;

namespace Terrun.Api.Tests.Notifications;

// CTZ-62 (LLD §2.3 M10, §3.2, §6, RF-10, D-45): the alert of a stolen zone, the inbox, the push tokens and the push
// dispatch through Expo (replaced by CapturingPushSender: no test talks to Expo)
[Collection(MigratedDatabaseCollection.Name)]
public sealed class NotificationTests(MigratedDatabaseFixture database) : IAsyncLifetime
{
    private AuthTestApp _app = null!;
    private (Guid Id, string Token) _a;
    private (Guid Id, string Token) _b;

    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    public async ValueTask InitializeAsync()
    {
        // Without the queue worker, so the test decides when the push goes out
        _app = new AuthTestApp(database, ActivityTestServices.RemoveQueueWorker);
        _a = await RegisterAsync();
        _b = await RegisterAsync();
    }

    public ValueTask DisposeAsync() => _app.DisposeAsync();

    // MT-10: A loses the zone to B -> A gets "zone_stolen" in the inbox and on the phone, with the zone to open P-13
    [Fact]
    [Trait("Case", "MT-10")]
    public async Task Steal_OwnerLosesTheZone_GetsTheAlertInTheInboxAndOnThePhone()
    {
        var tokenA = NewToken();
        await RegisterDeviceAsync(_a.Token, tokenA);
        var zone = TestZone.Fresh();
        await RunAsync(_a.Token, zone, 40, TestZone.AllSubCells);
        await RunAsync(_b.Token, zone, 38, TestZone.AllSubCells);
        await RunAsync(_b.Token, zone, 36, TestZone.AllSubCells);

        var inbox = await GetAsync(_a.Token, "/api/v1/me/notifications");
        // Only the steal: the medals of the first run (CTZ-70) are checked in GamificationTests
        var alert = Assert.Single(inbox.GetProperty("items").EnumerateArray(), n => n.GetProperty("type").GetString() == "zone_stolen");
        await DispatchAsync();
        var push = Assert.Single(_app.Push.Messages, m => m.To == tokenA && m.Data["type"] == "zone_stolen");

        Assert.Equal("zone_stolen", alert.GetProperty("type").GetString());
        Assert.Equal(NotificationTexts.ZoneStolenTitle, alert.GetProperty("title").GetString());
        Assert.Equal(zone.Hex, alert.GetProperty("data").GetProperty("h3").GetString());
        Assert.Equal(inbox.GetProperty("items").GetArrayLength(), (await GetAsync(_a.Token, "/api/v1/me/notifications/unread-count")).GetProperty("count").GetInt32());
        Assert.DoesNotContain((await GetAsync(_b.Token, "/api/v1/me/notifications")).GetProperty("items").EnumerateArray(), n => n.GetProperty("type").GetString() == "zone_stolen");
        Assert.Equal((NotificationTexts.ZoneStolenTitle, zone.Hex), (push.Title, push.Data["h3"]));
        Assert.Equal(alert.GetProperty("id").GetString(), push.Data["notificationId"]);
        Assert.NotNull(await PushSentAtAsync(Guid.Parse(alert.GetProperty("id").GetString()!)));
    }

    // P-27: newest first with a cursor, read one (idempotent), unread counter, read all; someone else's answers 404
    [Fact]
    public async Task Inbox_ListReadAndReadAll_WorkOnlyOnTheRunnersOwnNotifications()
    {
        var ids = new List<Guid>();
        for (var i = 0; i < 3; i++)
        {
            ids.Add(await AddNotificationAsync(_a.Id, minutesAgo: 30 - i));
        }

        var page1 = await GetAsync(_a.Token, "/api/v1/me/notifications?limit=2");
        var page2 = await GetAsync(_a.Token, $"/api/v1/me/notifications?limit=2&cursor={page1.GetProperty("nextCursor").GetString()}");
        Assert.Equal([ids[2], ids[1]], page1.GetProperty("items").EnumerateArray().Select(n => n.GetProperty("id").GetGuid()));
        Assert.Equal([ids[0]], page2.GetProperty("items").EnumerateArray().Select(n => n.GetProperty("id").GetGuid()));
        Assert.Equal(JsonValueKind.Null, page2.GetProperty("nextCursor").ValueKind);

        Assert.Equal(HttpStatusCode.NoContent, (await SendAsync(_a.Token, HttpMethod.Post, $"/api/v1/me/notifications/{ids[0]}/read")).StatusCode);
        var firstRead = await ReadAtAsync(ids[0]);
        _app.Clock.Advance(TimeSpan.FromMinutes(5));
        Assert.Equal(HttpStatusCode.NoContent, (await SendAsync(_a.Token, HttpMethod.Post, $"/api/v1/me/notifications/{ids[0]}/read")).StatusCode);
        Assert.Equal(firstRead, await ReadAtAsync(ids[0]));
        Assert.Equal(2, (await GetAsync(_a.Token, "/api/v1/me/notifications/unread-count")).GetProperty("count").GetInt32());

        var foreign = await SendAsync(_b.Token, HttpMethod.Post, $"/api/v1/me/notifications/{ids[1]}/read");
        Assert.Equal(HttpStatusCode.NotFound, foreign.StatusCode);
        Assert.Null(await ReadAtAsync(ids[1]));

        Assert.Equal(HttpStatusCode.NoContent, (await SendAsync(_b.Token, HttpMethod.Post, "/api/v1/me/notifications/read-all")).StatusCode);
        Assert.Null(await ReadAtAsync(ids[1]));
        Assert.Equal(HttpStatusCode.NoContent, (await SendAsync(_a.Token, HttpMethod.Post, "/api/v1/me/notifications/read-all")).StatusCode);
        Assert.Equal(0, (await GetAsync(_a.Token, "/api/v1/me/notifications/unread-count")).GetProperty("count").GetInt32());
    }

    [Theory]
    [InlineData("limit=0")]
    [InlineData("limit=51")]
    [InlineData("cursor=not-a-cursor")]
    public async Task Inbox_InvalidQuery_Returns400(string query)
    {
        Assert.Equal(HttpStatusCode.BadRequest, (await SendAsync(_a.Token, HttpMethod.Get, $"/api/v1/me/notifications?{query}")).StatusCode);
    }

    // P-06: a token is one phone; if another account registers it, it moves; logout removes only the runner's own token
    [Fact]
    public async Task Devices_RegisterMoveAndUnregister_KeepOneOwnerPerToken()
    {
        var token = NewToken();
        Assert.Equal(HttpStatusCode.NoContent, (await RegisterDeviceAsync(_a.Token, token)).StatusCode);
        await DeactivateAsync(token);

        Assert.Equal(HttpStatusCode.NoContent, (await RegisterDeviceAsync(_b.Token, token, "ios")).StatusCode);
        var device = await DeviceAsync(token);
        Assert.Equal((_b.Id, DevicePlatform.Ios, true), (device!.UserId, device.Platform, device.IsActive));

        Assert.Equal(HttpStatusCode.NoContent, (await SendAsync(_a.Token, HttpMethod.Delete, $"/api/v1/me/devices/{Uri.EscapeDataString(token)}")).StatusCode);
        Assert.NotNull(await DeviceAsync(token));
        Assert.Equal(HttpStatusCode.NoContent, (await SendAsync(_b.Token, HttpMethod.Delete, $"/api/v1/me/devices/{Uri.EscapeDataString(token)}")).StatusCode);
        Assert.Null(await DeviceAsync(token));
    }

    [Theory]
    [InlineData("not-a-token", "android")]
    [InlineData("ExponentPushToken[]", "android")]
    [InlineData("ExponentPushToken[abc]", "windows")]
    public async Task Devices_InvalidTokenOrPlatform_Returns400(string token, string platform)
    {
        Assert.Equal(HttpStatusCode.BadRequest, (await RegisterDeviceAsync(_a.Token, token, platform)).StatusCode);
    }

    // Criterion of CTZ-62: a token Expo reports as no longer registered is deactivated and the notification is done
    [Fact]
    public async Task Dispatch_DeviceNotRegistered_DeactivatesTheTokenAndFinishes()
    {
        var token = NewToken();
        await RegisterDeviceAsync(_a.Token, token);
        _app.Push.Ticket = m => m.To == token ? PushTicketStatus.DeviceNotRegistered : PushTicketStatus.Ok;
        var id = await AddNotificationAsync(_a.Id);

        await DispatchAsync();

        Assert.False((await DeviceAsync(token))!.IsActive);
        Assert.NotNull(await PushSentAtAsync(id));
    }

    // Most dead tokens show up in the receipt, minutes later: the hourly run checks it and deactivates the device
    [Fact]
    public async Task Receipts_DeviceNotRegisteredInTheReceipt_DeactivatesTheTokenAfterTheDelay()
    {
        var token = NewToken();
        await RegisterDeviceAsync(_a.Token, token);
        _app.Push.Receipt = t => t == token ? PushTicketStatus.DeviceNotRegistered : PushTicketStatus.Ok;
        await AddNotificationAsync(_a.Id);
        await DispatchAsync();

        await CheckReceiptsAsync();
        Assert.True((await DeviceAsync(token))!.IsActive);

        _app.Clock.Advance(PushDispatcher.ReceiptDelay);
        await CheckReceiptsAsync();

        var device = (await DeviceAsync(token))!;
        Assert.False(device.IsActive);
        Assert.False(await _app.QueryAsync(db => db.PushTickets.AnyAsync(t => t.DeviceId == device.Id, Ct)));
    }

    // Expo down: an attempt is counted and the next run sends it; after 5 failed attempts it stops trying
    [Fact]
    public async Task Dispatch_ExpoFailsThenRecovers_RetriesAndStopsAfterFiveAttempts()
    {
        var token = NewToken();
        await RegisterDeviceAsync(_a.Token, token);
        var recovered = await AddNotificationAsync(_a.Id);

        _app.Push.FailNextCalls = 1;
        await DispatchAsync();
        Assert.Equal((null, (short)1), (await PushSentAtAsync(recovered), await AttemptsAsync(recovered)));
        await DispatchAsync();
        Assert.NotNull(await PushSentAtAsync(recovered));

        var failing = await AddNotificationAsync(_a.Id);
        _app.Push.Ticket = m => m.To == token ? PushTicketStatus.Failed : PushTicketStatus.Ok;
        for (var i = 0; i < PushDispatcher.MaxAttempts + 2; i++)
        {
            await DispatchAsync();
        }

        Assert.Equal((null, (short)PushDispatcher.MaxAttempts), (await PushSentAtAsync(failing), await AttemptsAsync(failing)));
        Assert.Equal(PushDispatcher.MaxAttempts, _app.Push.Messages.Count(m => m.Data["notificationId"] == failing.ToString()));
    }

    // D-45: the switch notify_zone_stolen (P-30) silences the push, not the inbox; a runner without a phone is not retried
    [Fact]
    public async Task Dispatch_AlertTurnedOffOrNoDevice_FinishesWithoutSending()
    {
        var token = NewToken();
        await RegisterDeviceAsync(_a.Token, token);
        await _app.QueryAsync(db => db.UserPreferences.Where(p => p.UserId == _a.Id)
            .ExecuteUpdateAsync(set => set.SetProperty(p => p.NotifyZoneStolen, false), Ct));
        var silenced = await AddNotificationAsync(_a.Id);
        var withoutPhone = await AddNotificationAsync(_b.Id);

        await DispatchAsync();

        Assert.DoesNotContain(_app.Push.Messages, m => m.To == token);
        Assert.NotNull(await PushSentAtAsync(silenced));
        Assert.NotNull(await PushSentAtAsync(withoutPhone));
        Assert.Equal(2, (await GetAsync(_a.Token, "/api/v1/me/notifications")).GetProperty("items").GetArrayLength() + (await GetAsync(_b.Token, "/api/v1/me/notifications")).GetProperty("items").GetArrayLength());
    }

    // Two dispatchers at once (the worker after an activity and the hourly job): each notification goes out once
    [Fact]
    public async Task Dispatch_TwoDispatchersAtOnce_SendEachNotificationOnce()
    {
        var token = NewToken();
        await RegisterDeviceAsync(_a.Token, token);
        var ids = new List<Guid>();
        for (var i = 0; i < 20; i++)
        {
            ids.Add(await AddNotificationAsync(_a.Id));
        }

        await Task.WhenAll(DispatchAsync(), DispatchAsync(), DispatchAsync());

        var sent = _app.Push.Messages.Where(m => m.To == token).Select(m => m.Data["notificationId"]).ToList();
        Assert.Equal(ids.Select(i => i.ToString()).Order(), sent.Order());
    }

    private async Task DispatchAsync()
    {
        await using var scope = _app.Services.CreateAsyncScope();
        await scope.ServiceProvider.GetRequiredService<PushDispatcher>().DispatchPendingAsync(Ct);
    }

    private async Task CheckReceiptsAsync()
    {
        await using var scope = _app.Services.CreateAsyncScope();
        await scope.ServiceProvider.GetRequiredService<PushDispatcher>().CheckReceiptsAsync(Ct);
    }

    private async Task RunAsync(string token, TestZone zone, int hoursAgo, int[] positions)
    {
        var id = await TerritoryTestKit.UploadAsync(_app, token, zone.Centers, hoursAgo, positions);
        await using var scope = _app.Services.CreateAsyncScope();
        Assert.True(await scope.ServiceProvider.GetRequiredService<Terrun.Api.Modules.Activities.Processing.ActivityProcessor>().ProcessAsync(id, Ct));
    }

    private Task<Guid> AddNotificationAsync(Guid userId, int minutesAgo = 0) =>
        _app.QueryAsync(async db =>
        {
            var notification = new Notification
            {
                Id = Guid.CreateVersion7(),
                UserId = userId,
                Type = NotificationType.ZoneStolen,
                Title = NotificationTexts.ZoneStolenTitle,
                Body = "test",
                Data = """{"type":"zone_stolen","h3":"895f5e716bbffff"}""",
                CreatedAt = _app.Clock.GetUtcNow().AddMinutes(-minutesAgo),
            };
            db.Notifications.Add(notification);
            await db.SaveChangesAsync(Ct);
            return notification.Id;
        });

    private Task<HttpResponseMessage> RegisterDeviceAsync(string accessToken, string expoToken, string platform = "android")
    {
        var request = new HttpRequestMessage(HttpMethod.Post, "/api/v1/me/devices") { Content = JsonContent.Create(new { expoToken, platform }) };
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", accessToken);
        return _app.Client.SendAsync(request, Ct);
    }

    private Task<int> DeactivateAsync(string token) =>
        _app.QueryAsync(db => db.PushDevices.Where(d => d.ExpoToken == token).ExecuteUpdateAsync(set => set.SetProperty(d => d.IsActive, false), Ct));

    private Task<PushDevice?> DeviceAsync(string token) =>
        _app.QueryAsync(db => db.PushDevices.AsNoTracking().SingleOrDefaultAsync(d => d.ExpoToken == token, Ct));

    private Task<DateTimeOffset?> PushSentAtAsync(Guid id) =>
        _app.QueryAsync(db => db.Notifications.Where(n => n.Id == id).Select(n => n.PushSentAt).SingleAsync(Ct));

    private Task<short> AttemptsAsync(Guid id) =>
        _app.QueryAsync(db => db.Notifications.Where(n => n.Id == id).Select(n => n.PushAttempts).SingleAsync(Ct));

    private Task<DateTimeOffset?> ReadAtAsync(Guid id) =>
        _app.QueryAsync(db => db.Notifications.Where(n => n.Id == id).Select(n => n.ReadAt).SingleAsync(Ct));

    private async Task<JsonElement> GetAsync(string accessToken, string url)
    {
        var response = await SendAsync(accessToken, HttpMethod.Get, url);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return await response.Content.ReadFromJsonAsync<JsonElement>(Ct);
    }

    private Task<HttpResponseMessage> SendAsync(string accessToken, HttpMethod method, string url)
    {
        var request = new HttpRequestMessage(method, url);
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", accessToken);
        return _app.Client.SendAsync(request, Ct);
    }

    private static string NewToken() => $"ExponentPushToken[test-{Guid.NewGuid():N}]";

    private async Task<(Guid, string)> RegisterAsync()
    {
        var session = await _app.RegisterOkAsync(AuthTestApp.NewEmail());
        return (session.GetProperty("user").GetProperty("id").GetGuid(), session.GetProperty("accessToken").GetString()!);
    }
}
