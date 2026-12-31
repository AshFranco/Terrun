using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Terrun.Api.Modules.Identity.Services;
using Terrun.Api.Tests.Identity;
using Terrun.Api.Tests.Persistence;
using Terrun.Api.Tests.Territory;
using Terrun.Domain.Notifications;

namespace Terrun.Api.Tests.Social;

// #221 (LLD §3.2 M6, §7.2): following, kudos, comments, blocks and the profile of others, with the visibility matrix
[Collection(MigratedDatabaseCollection.Name)]
public sealed class SocialTests(MigratedDatabaseFixture database) : IAsyncLifetime
{
    private AuthTestApp _app = null!;
    private Runner _owner = null!;
    private Runner _other = null!;

    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    public async ValueTask InitializeAsync()
    {
        _app = new AuthTestApp(database);
        _owner = await RunnerAsync();
        _other = await RunnerAsync();
    }

    public ValueTask DisposeAsync() => _app.DisposeAsync();

    // LLD §7.2, row by row: profile × visibility × relation
    [Theory]
    [InlineData(false, "public", "none", true)]
    [InlineData(false, "public", "accepted", true)]
    [InlineData(false, "public", "blocked", false)]
    [InlineData(false, "public", "blocked_by", false)]
    [InlineData(false, "followers", "none", false)]
    [InlineData(false, "followers", "accepted", true)]
    [InlineData(false, "private", "accepted", false)]
    [InlineData(true, "public", "none", false)]
    [InlineData(true, "public", "pending", false)]
    [InlineData(true, "public", "accepted", true)]
    [InlineData(true, "followers", "pending", false)]
    [InlineData(true, "followers", "accepted", true)]
    [InlineData(true, "private", "accepted", false)]
    public async Task Activity_IsVisibleOnlyAsTheMatrixSays(bool isPrivate, string visibility, string relation, bool isVisible)
    {
        var id = await RunAsync(_owner, visibility);
        if (isPrivate)
        {
            await SendAsync(_owner, HttpMethod.Patch, "/me/profile", HttpStatusCode.OK, new { isPrivate = true });
        }

        await RelateAsync(relation);

        var expected = isVisible ? HttpStatusCode.OK : HttpStatusCode.NotFound;
        foreach (var path in new[] { $"/activities/{id}", $"/activities/{id}/route", $"/activities/{id}/splits", $"/activities/{id}/kudos", $"/activities/{id}/comments" })
        {
            await SendAsync(_other, HttpMethod.Get, path, expected);
        }

        var isBlocked = relation.StartsWith("blocked", StringComparison.Ordinal);
        var list = await SendAsync(_other, HttpMethod.Get, $"/users/{_owner.Id}/activities", isBlocked ? HttpStatusCode.NotFound : HttpStatusCode.OK);
        if (!isBlocked)
        {
            Assert.Equal(isVisible ? 1 : 0, list.GetProperty("items").GetArrayLength());
        }

        Assert.Equal(isVisible, await IsInFeedAsync(_other, id, "community"));
        Assert.Equal(isVisible && relation == "accepted", await IsInFeedAsync(_other, id, "following"));
        await SendAsync(_other, HttpMethod.Post, $"/activities/{id}/kudos", isVisible ? HttpStatusCode.NoContent : HttpStatusCode.NotFound);
        await SendAsync(_other, HttpMethod.Post, $"/activities/{id}/comments", isVisible ? HttpStatusCode.Created : HttpStatusCode.NotFound, new { body = "¡Buena!" });
    }

    [Fact]
    public async Task Follow_PublicProfile_IsAcceptedOnceAndNotifiesOnce()
    {
        for (var i = 0; i < 2; i++)
        {
            Assert.Equal("accepted", (await SendAsync(_other, HttpMethod.Post, $"/users/{_owner.Id}/follow", HttpStatusCode.OK)).GetProperty("status").GetString());
            await SendAsync(_other, HttpMethod.Delete, $"/users/{_owner.Id}/follow", HttpStatusCode.NoContent);
        }

        await SendAsync(_other, HttpMethod.Post, $"/users/{_owner.Id}/follow", HttpStatusCode.OK);

        Assert.Equal(1, await NotificationsAsync(_owner, NotificationType.NewFollower));
        Assert.Equal([_other.Id], await IdsAsync(_owner, $"/users/{_owner.Id}/followers"));
        Assert.Equal([_owner.Id], await IdsAsync(_owner, $"/users/{_other.Id}/following"));
        await SendAsync(_owner, HttpMethod.Post, $"/users/{_owner.Id}/follow", HttpStatusCode.UnprocessableEntity);
        await SendAsync(_owner, HttpMethod.Post, $"/users/{Guid.NewGuid()}/follow", HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task Follow_PrivateProfile_WaitsForItsOwner()
    {
        var third = await RunnerAsync();
        await SendAsync(_owner, HttpMethod.Patch, "/me/profile", HttpStatusCode.OK, new { isPrivate = true });
        Assert.Equal("pending", (await SendAsync(_other, HttpMethod.Post, $"/users/{_owner.Id}/follow", HttpStatusCode.OK)).GetProperty("status").GetString());
        await SendAsync(third, HttpMethod.Post, $"/users/{_owner.Id}/follow", HttpStatusCode.OK);
        Assert.Equal(2, await NotificationsAsync(_owner, NotificationType.FollowRequest));

        var before = await SendAsync(_other, HttpMethod.Get, $"/users/{_owner.Id}", HttpStatusCode.OK);
        Assert.Equal(JsonValueKind.Null, before.GetProperty("details").ValueKind);
        Assert.Equal("pending", before.GetProperty("runner").GetProperty("followStatus").GetString());
        Assert.Empty(await IdsAsync(_other, $"/users/{_owner.Id}/followers"));
        Assert.Equal([third.Id, _other.Id], await IdsAsync(_owner, "/me/follow-requests"));

        await SendAsync(_owner, HttpMethod.Post, $"/me/follow-requests/{_other.Id}/accept", HttpStatusCode.NoContent);
        await SendAsync(_owner, HttpMethod.Post, $"/me/follow-requests/{third.Id}/reject", HttpStatusCode.NoContent);
        await SendAsync(_owner, HttpMethod.Post, $"/me/follow-requests/{third.Id}/accept", HttpStatusCode.NotFound);

        var after = await SendAsync(_other, HttpMethod.Get, $"/users/{_owner.Id}", HttpStatusCode.OK);
        Assert.Equal(1, after.GetProperty("details").GetProperty("followers").GetInt32());
        Assert.Equal([_other.Id], await IdsAsync(_owner, $"/users/{_owner.Id}/followers"));

        // Opening the profile lets in whoever was waiting
        await SendAsync(third, HttpMethod.Post, $"/users/{_owner.Id}/follow", HttpStatusCode.OK);
        await SendAsync(_owner, HttpMethod.Patch, "/me/profile", HttpStatusCode.OK, new { isPrivate = false });
        Assert.Empty(await IdsAsync(_owner, "/me/follow-requests"));
        Assert.Equal(2, (await IdsAsync(_owner, $"/users/{_owner.Id}/followers")).Length);
    }

    [Fact]
    public async Task Followers_ArePagedNewestFirst()
    {
        var followers = new List<Guid>();
        for (var i = 0; i < 3; i++)
        {
            var follower = await RunnerAsync();
            await SendAsync(follower, HttpMethod.Post, $"/users/{_owner.Id}/follow", HttpStatusCode.OK);
            followers.Insert(0, follower.Id);
        }

        var first = await SendAsync(_other, HttpMethod.Get, $"/users/{_owner.Id}/followers?limit=2", HttpStatusCode.OK);
        var second = await SendAsync(_other, HttpMethod.Get, $"/users/{_owner.Id}/followers?limit=2&cursor={first.GetProperty("nextCursor").GetString()}", HttpStatusCode.OK);

        Assert.Equal(followers, [.. Ids(first), .. Ids(second)]);
        Assert.Equal(JsonValueKind.Null, second.GetProperty("nextCursor").ValueKind);
    }

    [Fact]
    public async Task Block_EndsTheFollowingAndHidesBothSides()
    {
        await SendAsync(_other, HttpMethod.Post, $"/users/{_owner.Id}/follow", HttpStatusCode.OK);
        await SendAsync(_owner, HttpMethod.Post, $"/users/{_other.Id}/follow", HttpStatusCode.OK);

        await SendAsync(_owner, HttpMethod.Post, $"/users/{_other.Id}/block", HttpStatusCode.NoContent);
        await SendAsync(_owner, HttpMethod.Post, $"/users/{_other.Id}/block", HttpStatusCode.NoContent);

        foreach (var (viewer, target) in new[] { (_owner, _other), (_other, _owner) })
        {
            foreach (var path in new[] { "", "/activities", "/territory", "/followers", "/achievements" })
            {
                await SendAsync(viewer, HttpMethod.Get, $"/users/{target.Id}{path}", HttpStatusCode.NotFound);
            }

            await SendAsync(viewer, HttpMethod.Post, $"/users/{target.Id}/follow", HttpStatusCode.NotFound);
            Assert.Empty(Ids(await SendAsync(viewer, HttpMethod.Get, $"/users?search={target.Handle}", HttpStatusCode.OK)));
        }

        Assert.Equal([_other.Id], await IdsAsync(_owner, "/me/blocked-users"));
        Assert.Empty(await IdsAsync(_other, "/me/blocked-users"));

        await SendAsync(_owner, HttpMethod.Delete, $"/users/{_other.Id}/block", HttpStatusCode.NoContent);
        var profile = await SendAsync(_owner, HttpMethod.Get, $"/users/{_other.Id}", HttpStatusCode.OK);
        Assert.Equal(JsonValueKind.Null, profile.GetProperty("runner").GetProperty("followStatus").ValueKind);
    }

    [Fact]
    public async Task Search_FindsByHandleAndNameButNotTheCallerNorWildcards()
    {
        var byHandle = Ids(await SendAsync(_owner, HttpMethod.Get, $"/users?search=%40{_other.Handle[..12].ToUpperInvariant()}", HttpStatusCode.OK));

        Assert.Equal([_other.Id], byHandle);
        Assert.Empty(Ids(await SendAsync(_owner, HttpMethod.Get, $"/users?search={_owner.Handle}", HttpStatusCode.OK)));
        Assert.Empty(Ids(await SendAsync(_owner, HttpMethod.Get, "/users?search=%25%25%25", HttpStatusCode.OK)));
        await SendAsync(_owner, HttpMethod.Get, "/users?search=a", HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task KudosAndComments_CountNotifyAndDelete()
    {
        var third = await RunnerAsync();
        var id = await RunAsync(_owner, "public");
        await SendAsync(_owner, HttpMethod.Post, $"/activities/{id}/kudos", HttpStatusCode.UnprocessableEntity);
        await SendAsync(_other, HttpMethod.Post, $"/activities/{id}/kudos", HttpStatusCode.NoContent);
        await SendAsync(_other, HttpMethod.Post, $"/activities/{id}/kudos", HttpStatusCode.NoContent);
        var long160 = new string('a', 119) + "🏃" + new string('b', 60);
        var first = await SendAsync(_other, HttpMethod.Post, $"/activities/{id}/comments", HttpStatusCode.Created, new { body = long160 });
        var second = await SendAsync(third, HttpMethod.Post, $"/activities/{id}/comments", HttpStatusCode.Created, new { body = "Dos" });
        await SendAsync(_owner, HttpMethod.Post, $"/activities/{id}/comments", HttpStatusCode.Created, new { body = "Gracias" });
        await SendAsync(_other, HttpMethod.Post, $"/activities/{id}/comments", HttpStatusCode.BadRequest, new { body = "  " });

        var detail = await SendAsync(_other, HttpMethod.Get, $"/activities/{id}", HttpStatusCode.OK);
        Assert.Equal((1, 3, true), (detail.GetProperty("kudosCount").GetInt32(), detail.GetProperty("commentCount").GetInt32(), detail.GetProperty("hasMyKudos").GetBoolean()));
        Assert.Equal(1, await NotificationsAsync(_owner, NotificationType.Kudos));
        Assert.Equal(2, await NotificationsAsync(_owner, NotificationType.Comment));

        // The author and the owner of the activity delete; anyone else does not
        var (firstId, secondId) = (first.GetProperty("id").GetGuid(), second.GetProperty("id").GetGuid());
        await SendAsync(third, HttpMethod.Delete, $"/comments/{firstId}", HttpStatusCode.Forbidden);
        await SendAsync(_other, HttpMethod.Delete, $"/comments/{firstId}", HttpStatusCode.NoContent);
        await SendAsync(_owner, HttpMethod.Delete, $"/comments/{secondId}", HttpStatusCode.NoContent);
        await SendAsync(_owner, HttpMethod.Delete, $"/comments/{secondId}", HttpStatusCode.NotFound);
        var left = await SendAsync(_other, HttpMethod.Get, $"/activities/{id}/comments", HttpStatusCode.OK);
        Assert.Equal("Gracias", left.GetProperty("items").EnumerateArray().Single().GetProperty("body").GetString());

        await SendAsync(_other, HttpMethod.Delete, $"/activities/{id}/kudos", HttpStatusCode.NoContent);
        Assert.Empty(await IdsAsync(_owner, $"/activities/{id}/kudos"));
    }

    // Two runners who blocked each other do not read each other on the activity of a third one
    [Fact]
    public async Task Comments_OfABlockedRunner_AreHiddenOnTheActivityOfAThirdOne()
    {
        var third = await RunnerAsync();
        var id = await RunAsync(_owner, "public");
        await SendAsync(_other, HttpMethod.Post, $"/activities/{id}/comments", HttpStatusCode.Created, new { body = "Hola" });
        await SendAsync(_other, HttpMethod.Post, $"/activities/{id}/kudos", HttpStatusCode.NoContent);

        await SendAsync(third, HttpMethod.Post, $"/users/{_other.Id}/block", HttpStatusCode.NoContent);

        Assert.Equal(0, (await SendAsync(third, HttpMethod.Get, $"/activities/{id}/comments", HttpStatusCode.OK)).GetProperty("items").GetArrayLength());
        Assert.Empty(await IdsAsync(third, $"/activities/{id}/kudos"));
        Assert.Equal(0, (await SendAsync(third, HttpMethod.Get, $"/activities/{id}", HttpStatusCode.OK)).GetProperty("commentCount").GetInt32());
        Assert.Equal(1, (await SendAsync(_owner, HttpMethod.Get, $"/activities/{id}", HttpStatusCode.OK)).GetProperty("commentCount").GetInt32());
    }

    [Fact]
    public async Task Territory_OfAnotherRunner_IsPublicEvenWithAPrivateProfile()
    {
        var zone = TestZone.Fresh();
        await TerritoryTestKit.RunAsync(_app, _owner.Token, zone.Centers, 3, TestZone.AllSubCells);
        await SendAsync(_owner, HttpMethod.Patch, "/me/profile", HttpStatusCode.OK, new { isPrivate = true });

        var territory = await SendAsync(_other, HttpMethod.Get, $"/users/{_owner.Id}/territory", HttpStatusCode.OK);

        Assert.Equal(1, territory.GetProperty("zonesOwned").GetInt32());
        Assert.Equal(zone.Hex, territory.GetProperty("zones")[0].GetProperty("h3").GetString());
    }

    [Fact]
    public async Task AccountPurge_RemovesItsSocialData()
    {
        var id = await RunAsync(_owner, "public");
        await SendAsync(_other, HttpMethod.Post, $"/users/{_owner.Id}/follow", HttpStatusCode.OK);
        await SendAsync(_other, HttpMethod.Post, $"/activities/{id}/kudos", HttpStatusCode.NoContent);
        await SendAsync(_other, HttpMethod.Post, $"/activities/{id}/comments", HttpStatusCode.Created, new { body = "Hola" });
        await SendAsync(_other, HttpMethod.Post, $"/users/{(await RunnerAsync()).Id}/block", HttpStatusCode.NoContent);

        await SendAsync(_other, HttpMethod.Delete, "/me", HttpStatusCode.Accepted, new { handle = _other.Handle, password = AuthTestApp.StrongPassword });
        await using (var scope = _app.Services.CreateAsyncScope())
        {
            await scope.ServiceProvider.GetRequiredService<AccountDeletionService>().PurgeAsync(_other.Id, Ct);
        }

        Assert.Equal(0, await _app.QueryAsync(async db =>
            await db.Follows.CountAsync(f => f.FollowerId == _other.Id, Ct) + await db.Kudos.CountAsync(k => k.UserId == _other.Id, Ct)
            + await db.Comments.CountAsync(c => c.UserId == _other.Id, Ct) + await db.UserBlocks.CountAsync(b => b.BlockerId == _other.Id, Ct)));
        await SendAsync(_owner, HttpMethod.Get, $"/users/{_other.Id}", HttpStatusCode.NotFound);
    }

    private sealed record Runner(Guid Id, string Handle, string Token);

    private async Task RelateAsync(string relation)
    {
        switch (relation)
        {
            case "pending":
                await SendAsync(_other, HttpMethod.Post, $"/users/{_owner.Id}/follow", HttpStatusCode.OK);
                break;
            case "accepted":
                var status = (await SendAsync(_other, HttpMethod.Post, $"/users/{_owner.Id}/follow", HttpStatusCode.OK)).GetProperty("status").GetString();
                if (status == "pending")
                {
                    await SendAsync(_owner, HttpMethod.Post, $"/me/follow-requests/{_other.Id}/accept", HttpStatusCode.NoContent);
                }

                break;
            case "blocked":
                await SendAsync(_owner, HttpMethod.Post, $"/users/{_other.Id}/block", HttpStatusCode.NoContent);
                break;
            case "blocked_by":
                await SendAsync(_other, HttpMethod.Post, $"/users/{_owner.Id}/block", HttpStatusCode.NoContent);
                break;
        }
    }

    private async Task<Runner> RunnerAsync()
    {
        var session = await _app.RegisterOkAsync(AuthTestApp.NewEmail());
        var user = session.GetProperty("user");
        return new Runner(user.GetProperty("id").GetGuid(), user.GetProperty("handle").GetString()!, session.GetProperty("accessToken").GetString()!);
    }

    private async Task<Guid> RunAsync(Runner runner, string visibility)
    {
        var activity = await TerritoryTestKit.RunAsync(_app, runner.Token, TestZone.Fresh().Centers, 3, TestZone.AllSubCells);
        await SendAsync(runner, HttpMethod.Patch, $"/activities/{activity.Id}", HttpStatusCode.OK, new { visibility });
        return activity.Id;
    }

    // The database is shared with the other tests, so the item can be on any page
    private async Task<bool> IsInFeedAsync(Runner viewer, Guid activityId, string scope)
    {
        string? cursor = null;
        do
        {
            var page = await SendAsync(viewer, HttpMethod.Get, $"/feed?limit=50&scope={scope}{(cursor is null ? "" : $"&cursor={cursor}")}", HttpStatusCode.OK);
            if (page.GetProperty("items").EnumerateArray().Any(i => i.GetProperty("id").GetString() == $"activity:{activityId:N}"))
            {
                return true;
            }

            cursor = page.GetProperty("nextCursor").GetString();
        }
        while (cursor is not null);

        return false;
    }

    private Task<int> NotificationsAsync(Runner runner, NotificationType type) =>
        _app.QueryAsync(db => db.Notifications.CountAsync(n => n.UserId == runner.Id && n.Type == type, Ct));

    private async Task<Guid[]> IdsAsync(Runner viewer, string path) => Ids(await SendAsync(viewer, HttpMethod.Get, path, HttpStatusCode.OK));

    private static Guid[] Ids(JsonElement body) =>
        [.. (body.ValueKind == JsonValueKind.Array ? body : body.GetProperty("items")).EnumerateArray().Select(r => r.GetProperty("id").GetGuid())];

    private async Task<JsonElement> SendAsync(Runner runner, HttpMethod method, string path, HttpStatusCode expected, object? body = null)
    {
        var request = new HttpRequestMessage(method, $"/api/v1{path}");
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", runner.Token);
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
