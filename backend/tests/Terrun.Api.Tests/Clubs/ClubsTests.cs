using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using NetTopologySuite;
using NetTopologySuite.Geometries;
using Terrun.Api.Tests.Identity;
using Terrun.Api.Tests.Persistence;
using Terrun.Domain.Territory;
using Terrun.Engine.Territory;

namespace Terrun.Api.Tests.Clubs;

// CTZ-69 (M7, RF-29): clubs CRUD, invite-code join, last-admin invariant, authorization and club owned-zone sum
[Collection(MigratedDatabaseCollection.Name)]
public sealed class ClubsTests(MigratedDatabaseFixture database) : IAsyncLifetime
{
    private static readonly GeometryFactory _geometry = NtsGeometryServices.Instance.CreateGeometryFactory(4326);
    private AuthTestApp _app = null!;

    public ValueTask InitializeAsync()
    {
        _app = new AuthTestApp(database);
        return ValueTask.CompletedTask;
    }

    public ValueTask DisposeAsync() => _app.DisposeAsync();

    [Fact]
    public async Task CreateSearchAndJoinByCode_WorksAndHidesInviteCodeFromNonMembers()
    {
        var (adminId, adminToken) = await RegisterAsync();
        var (_, runnerToken) = await RegisterAsync();

        var createResponse = await SendAsync(HttpMethod.Post, "/api/v1/clubs", adminToken, """
            {
              "name": "Corredores del Mirador",
              "description": "Salidas matutinas en el Mirador Sur",
              "city": "Santo Domingo",
              "privacy": "approval_required"
            }
            """);

        Assert.Equal(HttpStatusCode.Created, createResponse.StatusCode);
        var created = await createResponse.Content.ReadFromJsonAsync<JsonElement>(AuthTestApp.Ct);
        var clubId = created.GetProperty("id").GetGuid();
        var inviteCode = created.GetProperty("inviteCode").GetString();
        Assert.False(string.IsNullOrWhiteSpace(inviteCode));
        Assert.Equal("admin", created.GetProperty("myRole").GetString());
        Assert.Equal("active", created.GetProperty("myStatus").GetString());
        Assert.Equal(1, created.GetProperty("memberCount").GetInt32());

        // Non-member viewing detail does NOT receive inviteCode
        var outsiderView = await (await SendAsync(HttpMethod.Get, $"/api/v1/clubs/{clubId}", runnerToken))
            .Content.ReadFromJsonAsync<JsonElement>(AuthTestApp.Ct);
        Assert.Equal(JsonValueKind.Null, outsiderView.GetProperty("inviteCode").ValueKind);

        // Search finds club by name and city
        var found = await (await SendAsync(HttpMethod.Get, "/api/v1/clubs?search=Mirador&city=Santo", runnerToken))
            .Content.ReadFromJsonAsync<JsonElement>(AuthTestApp.Ct);
        Assert.Contains(found.EnumerateArray(), c => c.GetProperty("id").GetGuid() == clubId);

        // Joining by invite code (case-insensitive) grants active membership even on approval_required club
        var joinResponse = await SendAsync(HttpMethod.Post, "/api/v1/clubs/join", runnerToken, $$"""{ "code": "{{inviteCode!.ToLowerInvariant()}}" }""");
        Assert.Equal(HttpStatusCode.OK, joinResponse.StatusCode);
        var joined = await joinResponse.Content.ReadFromJsonAsync<JsonElement>(AuthTestApp.Ct);
        Assert.Equal("member", joined.GetProperty("myRole").GetString());
        Assert.Equal("active", joined.GetProperty("myStatus").GetString());
        Assert.Equal(2, joined.GetProperty("memberCount").GetInt32());
        Assert.Equal(inviteCode, joined.GetProperty("inviteCode").GetString());

        // Appears in GET /me/clubs for both users
        var myClubs = await (await SendAsync(HttpMethod.Get, "/api/v1/me/clubs", runnerToken))
            .Content.ReadFromJsonAsync<JsonElement>(AuthTestApp.Ct);
        Assert.Contains(myClubs.EnumerateArray(), c => c.GetProperty("id").GetGuid() == clubId);
        Assert.NotEqual(Guid.Empty, adminId);
    }

    [Fact]
    public async Task LastActiveAdmin_CannotLeaveOrDemoteSelf_UntilAnotherAdminIsPromoted()
    {
        var (adminId, adminToken) = await RegisterAsync();
        var (memberId, memberToken) = await RegisterAsync();

        var created = await (await SendAsync(HttpMethod.Post, "/api/v1/clubs", adminToken, """{ "name": "Club Naco Runners" }"""))
            .Content.ReadFromJsonAsync<JsonElement>(AuthTestApp.Ct);
        var clubId = created.GetProperty("id").GetGuid();
        (await SendAsync(HttpMethod.Post, $"/api/v1/clubs/{clubId}/members", memberToken)).EnsureSuccessStatusCode();

        // Sole admin cannot leave
        var leaveBlocked = await SendAsync(HttpMethod.Delete, $"/api/v1/clubs/{clubId}/members/me", adminToken);
        Assert.Equal(HttpStatusCode.UnprocessableEntity, leaveBlocked.StatusCode);
        var problem = await leaveBlocked.Content.ReadFromJsonAsync<JsonElement>(AuthTestApp.Ct);
        Assert.Equal("BUSINESS_RULE_VIOLATION", problem.GetProperty("code").GetString());

        // Sole admin cannot demote self
        var demoteBlocked = await SendAsync(HttpMethod.Patch, $"/api/v1/clubs/{clubId}/members/{adminId}", adminToken, """{ "role": "member" }""");
        Assert.Equal(HttpStatusCode.UnprocessableEntity, demoteBlocked.StatusCode);

        // Non-admin cannot edit club or promote self
        Assert.Equal(HttpStatusCode.Forbidden, (await SendAsync(HttpMethod.Patch, $"/api/v1/clubs/{clubId}", memberToken, """{ "city": "Santiago" }""")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await SendAsync(HttpMethod.Patch, $"/api/v1/clubs/{clubId}/members/{memberId}", memberToken, """{ "role": "admin" }""")).StatusCode);

        // Promote member to admin -> original admin can now leave
        var promoted = await SendAsync(HttpMethod.Patch, $"/api/v1/clubs/{clubId}/members/{memberId}", adminToken, """{ "role": "admin" }""");
        Assert.Equal(HttpStatusCode.OK, promoted.StatusCode);

        var leaveOk = await SendAsync(HttpMethod.Delete, $"/api/v1/clubs/{clubId}/members/me", adminToken);
        Assert.Equal(HttpStatusCode.NoContent, leaveOk.StatusCode);

        var afterLeave = await (await SendAsync(HttpMethod.Get, $"/api/v1/clubs/{clubId}", memberToken))
            .Content.ReadFromJsonAsync<JsonElement>(AuthTestApp.Ct);
        Assert.Equal(1, afterLeave.GetProperty("memberCount").GetInt32());
        Assert.Equal("admin", afterLeave.GetProperty("myRole").GetString());
    }

    [Fact]
    public async Task ClubTerritory_CountsOnlyActiveMembersOwnedZonesAndUpdatesWhenMemberLeaves()
    {
        var (adminId, adminToken) = await RegisterAsync();
        var (memberId, memberToken) = await RegisterAsync();
        var (outsiderId, _) = await RegisterAsync();

        var created = await (await SendAsync(HttpMethod.Post, "/api/v1/clubs", adminToken, """{ "name": "Club Piantini" }"""))
            .Content.ReadFromJsonAsync<JsonElement>(AuthTestApp.Ct);
        var clubId = created.GetProperty("id").GetGuid();
        (await SendAsync(HttpMethod.Post, $"/api/v1/clubs/{clubId}/members", memberToken)).EnsureSuccessStatusCode();

        // Seed 3 distinct owned zones: one for admin, one for active member, one for outsider
        var h3Admin = H3Grid.Locate(18.4700, -69.9300, 9).ZoneH3;
        var h3Member = H3Grid.Locate(18.4760, -69.9360, 9).ZoneH3;
        var h3Outsider = H3Grid.Locate(18.4820, -69.9420, 9).ZoneH3;

        await SeedOwnedZoneAsync(h3Admin, adminId, 12);
        await SeedOwnedZoneAsync(h3Member, memberId, 9);
        await SeedOwnedZoneAsync(h3Outsider, outsiderId, 20);

        var detail = await (await SendAsync(HttpMethod.Get, $"/api/v1/clubs/{clubId}", adminToken))
            .Content.ReadFromJsonAsync<JsonElement>(AuthTestApp.Ct);
        Assert.Equal(2, detail.GetProperty("ownedZonesCount").GetInt32());

        var territory = await (await SendAsync(HttpMethod.Get, $"/api/v1/clubs/{clubId}/territory", adminToken))
            .Content.ReadFromJsonAsync<JsonElement>(AuthTestApp.Ct);
        Assert.Equal("FeatureCollection", territory.GetProperty("type").GetString());
        Assert.Equal(2, territory.GetProperty("ownedZonesCount").GetInt32());
        Assert.Equal(2, territory.GetProperty("features").GetArrayLength());

        // When member leaves, club owned zones immediately drops to 1
        Assert.Equal(HttpStatusCode.NoContent, (await SendAsync(HttpMethod.Delete, $"/api/v1/clubs/{clubId}/members/me", memberToken)).StatusCode);

        var afterLeave = await (await SendAsync(HttpMethod.Get, $"/api/v1/clubs/{clubId}", adminToken))
            .Content.ReadFromJsonAsync<JsonElement>(AuthTestApp.Ct);
        Assert.Equal(1, afterLeave.GetProperty("ownedZonesCount").GetInt32());
    }

    [Fact]
    public async Task ApprovalRequiredClub_HidesPendingFromNonAdminsAndApprovesProperly()
    {
        var (_, adminToken) = await RegisterAsync();
        var (requesterId, requesterToken) = await RegisterAsync();

        var created = await (await SendAsync(HttpMethod.Post, "/api/v1/clubs", adminToken, """
            { "name": "Club Privado SD", "privacy": "approval_required" }
            """)).Content.ReadFromJsonAsync<JsonElement>(AuthTestApp.Ct);
        var clubId = created.GetProperty("id").GetGuid();

        var requested = await (await SendAsync(HttpMethod.Post, $"/api/v1/clubs/{clubId}/members", requesterToken))
            .Content.ReadFromJsonAsync<JsonElement>(AuthTestApp.Ct);
        Assert.Equal("pending", requested.GetProperty("myStatus").GetString());
        Assert.Equal(1, requested.GetProperty("memberCount").GetInt32());

        // Requester (not admin) sees only active members
        var nonAdminList = await (await SendAsync(HttpMethod.Get, $"/api/v1/clubs/{clubId}/members", requesterToken))
            .Content.ReadFromJsonAsync<JsonElement>(AuthTestApp.Ct);
        Assert.Single(nonAdminList.EnumerateArray());

        // Admin sees both active and pending
        var adminList = await (await SendAsync(HttpMethod.Get, $"/api/v1/clubs/{clubId}/members", adminToken))
            .Content.ReadFromJsonAsync<JsonElement>(AuthTestApp.Ct);
        Assert.Equal(2, adminList.GetArrayLength());

        // Admin approves requester -> status becomes active and memberCount becomes 2
        var approved = await SendAsync(HttpMethod.Patch, $"/api/v1/clubs/{clubId}/members/{requesterId}", adminToken, """{ "status": "active" }""");
        Assert.Equal(HttpStatusCode.OK, approved.StatusCode);

        var afterApproval = await (await SendAsync(HttpMethod.Get, $"/api/v1/clubs/{clubId}", requesterToken))
            .Content.ReadFromJsonAsync<JsonElement>(AuthTestApp.Ct);
        Assert.Equal("active", afterApproval.GetProperty("myStatus").GetString());
        Assert.Equal(2, afterApproval.GetProperty("memberCount").GetInt32());
    }

    [Fact]
    public async Task ClubsEndpoints_WithoutToken_Return401()
    {
        var response = await _app.Client.GetAsync("/api/v1/clubs", AuthTestApp.Ct);
        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task SecurityAndValidation_RejectsMissingFieldsInvalidCodeAndUnauthorizedAdminActions()
    {
        var (_, adminToken) = await RegisterAsync();
        var (memberId, memberToken) = await RegisterAsync();

        // Missing required name -> 400 VALIDATION_ERROR
        var missingName = await SendAsync(HttpMethod.Post, "/api/v1/clubs", adminToken, """{ "city": "Santo Domingo" }""");
        Assert.Equal(HttpStatusCode.BadRequest, missingName.StatusCode);

        // Invalid invite code -> 404 NOT_FOUND
        var badCode = await SendAsync(HttpMethod.Post, "/api/v1/clubs/join", memberToken, """{ "code": "ZZZZ9999" }""");
        Assert.Equal(HttpStatusCode.NotFound, badCode.StatusCode);

        var created = await (await SendAsync(HttpMethod.Post, "/api/v1/clubs", adminToken, """{ "name": "Club Seguro" }"""))
            .Content.ReadFromJsonAsync<JsonElement>(AuthTestApp.Ct);
        var clubId = created.GetProperty("id").GetGuid();
        (await SendAsync(HttpMethod.Post, $"/api/v1/clubs/{clubId}/members", memberToken)).EnsureSuccessStatusCode();

        // Non-admin cannot kick members or delete club
        Assert.Equal(HttpStatusCode.Forbidden, (await SendAsync(HttpMethod.Delete, $"/api/v1/clubs/{clubId}/members/{memberId}", memberToken)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await SendAsync(HttpMethod.Delete, $"/api/v1/clubs/{clubId}", memberToken)).StatusCode);

        // Admin can delete club and subsequent GET returns 404
        Assert.Equal(HttpStatusCode.NoContent, (await SendAsync(HttpMethod.Delete, $"/api/v1/clubs/{clubId}", adminToken)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await SendAsync(HttpMethod.Get, $"/api/v1/clubs/{clubId}", adminToken)).StatusCode);
    }

    [Fact]
    public async Task ExpelledMember_CannotRejoinWithOldInviteCode_WhileRotatedCodeWorksForNewMember()
    {
        var (_, adminToken) = await RegisterAsync();
        var (expelledId, expelledToken) = await RegisterAsync();
        var (_, newcomerToken) = await RegisterAsync();

        var created = await (await SendAsync(HttpMethod.Post, "/api/v1/clubs", adminToken, """
            { "name": "Club Rotacion Codigo", "privacy": "approval_required" }
            """)).Content.ReadFromJsonAsync<JsonElement>(AuthTestApp.Ct);
        var clubId = created.GetProperty("id").GetGuid();
        var oldCode = created.GetProperty("inviteCode").GetString()!;

        // Runner joins via invite code and sees it as an active member
        var firstJoin = await SendAsync(HttpMethod.Post, "/api/v1/clubs/join", expelledToken, $$"""{ "code": "{{oldCode}}" }""");
        Assert.Equal(HttpStatusCode.OK, firstJoin.StatusCode);

        // Admin expels the runner -> invite code rotates
        var kick = await SendAsync(HttpMethod.Delete, $"/api/v1/clubs/{clubId}/members/{expelledId}", adminToken);
        Assert.Equal(HttpStatusCode.NoContent, kick.StatusCode);

        // Expelled runner tries to come back with the old invite code -> 404
        var rejoinWithOldCode = await SendAsync(HttpMethod.Post, "/api/v1/clubs/join", expelledToken, $$"""{ "code": "{{oldCode}}" }""");
        Assert.Equal(HttpStatusCode.NotFound, rejoinWithOldCode.StatusCode);

        var detailForAdmin = await (await SendAsync(HttpMethod.Get, $"/api/v1/clubs/{clubId}", adminToken))
            .Content.ReadFromJsonAsync<JsonElement>(AuthTestApp.Ct);
        var newCode = detailForAdmin.GetProperty("inviteCode").GetString()!;
        Assert.NotEqual(oldCode, newCode);
        Assert.Equal(1, detailForAdmin.GetProperty("memberCount").GetInt32());

        // A new runner can join with the rotated invite code
        var newcomerJoin = await SendAsync(HttpMethod.Post, "/api/v1/clubs/join", newcomerToken, $$"""{ "code": "{{newCode}}" }""");
        Assert.Equal(HttpStatusCode.OK, newcomerJoin.StatusCode);
    }

    [Fact]
    public async Task PendingMember_CannotBeAssignedAdminRole_AndSearchEscapesLikeWildcards()
    {
        var (_, adminToken) = await RegisterAsync();
        var (requesterId, requesterToken) = await RegisterAsync();

        var literalClub = await (await SendAsync(HttpMethod.Post, "/api/v1/clubs", adminToken, """
            { "name": "Club 100% Velocidad", "city": "Santo_Domingo", "privacy": "approval_required" }
            """)).Content.ReadFromJsonAsync<JsonElement>(AuthTestApp.Ct);
        var literalClubId = literalClub.GetProperty("id").GetGuid();

        var decoyClub = await (await SendAsync(HttpMethod.Post, "/api/v1/clubs", adminToken, """
            { "name": "Club 1000 Metros", "city": "SantoXDomingo" }
            """)).Content.ReadFromJsonAsync<JsonElement>(AuthTestApp.Ct);
        var decoyClubId = decoyClub.GetProperty("id").GetGuid();

        // % and _ in search and city must match literally, not as SQL wildcards
        var byPercent = await (await SendAsync(HttpMethod.Get, "/api/v1/clubs?search=100%25", requesterToken))
            .Content.ReadFromJsonAsync<JsonElement>(AuthTestApp.Ct);
        Assert.Contains(byPercent.EnumerateArray(), c => c.GetProperty("id").GetGuid() == literalClubId);
        Assert.DoesNotContain(byPercent.EnumerateArray(), c => c.GetProperty("id").GetGuid() == decoyClubId);

        var byUnderscore = await (await SendAsync(HttpMethod.Get, "/api/v1/clubs?city=Santo_Domingo", requesterToken))
            .Content.ReadFromJsonAsync<JsonElement>(AuthTestApp.Ct);
        Assert.Contains(byUnderscore.EnumerateArray(), c => c.GetProperty("id").GetGuid() == literalClubId);
        Assert.DoesNotContain(byUnderscore.EnumerateArray(), c => c.GetProperty("id").GetGuid() == decoyClubId);

        // Requester submits join request (status = pending)
        (await SendAsync(HttpMethod.Post, $"/api/v1/clubs/{literalClubId}/members", requesterToken)).EnsureSuccessStatusCode();

        // Promoting a pending request to admin without approving status to active returns 400 VALIDATION_ERROR
        var promotePending = await SendAsync(
            HttpMethod.Patch,
            $"/api/v1/clubs/{literalClubId}/members/{requesterId}",
            adminToken,
            """{ "role": "admin" }""");
        Assert.Equal(HttpStatusCode.BadRequest, promotePending.StatusCode);
        var problem = await promotePending.Content.ReadFromJsonAsync<JsonElement>(AuthTestApp.Ct);
        Assert.Equal("VALIDATION_ERROR", problem.GetProperty("code").GetString());
        Assert.True(problem.GetProperty("errors").TryGetProperty("role", out _));
    }

    private async Task<(Guid UserId, string AccessToken)> RegisterAsync()
    {
        var response = await _app.RegisterAsync(AuthTestApp.NewEmail());
        response.EnsureSuccessStatusCode();
        var session = await response.Content.ReadFromJsonAsync<JsonElement>(AuthTestApp.Ct);
        return (
            session.GetProperty("user").GetProperty("id").GetGuid(),
            session.GetProperty("accessToken").GetString()!);
    }

    private async Task SeedOwnedZoneAsync(long h3, Guid ownerId, int points)
    {
        var boundary = H3Grid.ZoneBoundary(h3);
        var ring = _geometry.CreateLinearRing([.. boundary.Append(boundary[0]).Select(p => new Coordinate(p.Lon, p.Lat))]);
        var polygon = _geometry.CreatePolygon(ring);
        var center = H3Grid.ZoneCenter(h3);

        await _app.QueryAsync(async db =>
        {
            if (await db.Zones.FindAsync([h3], AuthTestApp.Ct) is null)
            {
                db.Zones.Add(new Zone
                {
                    H3 = h3,
                    Polygon = polygon,
                    Center = _geometry.CreatePoint(new Coordinate(center.Lon, center.Lat)),
                    TotalConquerors = 1,
                });
            }

            db.ZoneOwnerships.Add(new ZoneOwnership
            {
                ZoneH3 = h3,
                OwnerId = ownerId,
                OwnerPoints = points,
                OwnedSince = _app.Clock.GetUtcNow(),
            });
            await db.SaveChangesAsync(AuthTestApp.Ct);
            return 0;
        });
    }

    private Task<HttpResponseMessage> SendAsync(HttpMethod method, string path, string token, string? json = null)
    {
        var request = new HttpRequestMessage(method, path);
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        if (json is not null)
        {
            request.Content = new StringContent(json, Encoding.UTF8, "application/json");
        }

        return _app.Client.SendAsync(request, AuthTestApp.Ct);
    }
}
