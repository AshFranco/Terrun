using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Terrun.Api.Modules.Activities.Processing;
using Terrun.Api.Tests.Identity;
using Terrun.Api.Tests.Persistence;
using Terrun.Domain.Activities;

namespace Terrun.Api.Tests.Activities;

// CTZ-40 (LLD §4.2, §4.5, RF-20, D-40): the production pipeline turns a processed route into sub-cell visits, the
// runner's mask of each zone and permanent conquests (5 of 7). Routes go through the centers of the sub-cells of zone Z
// (docs/qa/04-CASOS/MT-06.md, values from h3-py); zone Z is shared with other tests, so its counter is read as a delta
[Collection(MigratedDatabaseCollection.Name)]
public sealed class TerritoryStepTests(MigratedDatabaseFixture database) : IAsyncLifetime
{
    private const long _zoneZ = 618670896700981247;

    private static readonly (double Lat, double Lon)[] _center =
    [
        (10.0007234, -59.9996572),
        (10.0015740, -60.0003750),
        (10.0009840, -59.9985118),
        (10.0018347, -59.9992296),
        (9.9996121, -60.0000847),
        (10.0004628, -60.0008025),
        (9.9998727, -59.9989394),
    ];

    private AuthTestApp _app = null!;
    private string _token = null!;
    private Guid _userId;

    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    public async ValueTask InitializeAsync()
    {
        _app = new AuthTestApp(database);
        var session = await _app.RegisterOkAsync(AuthTestApp.NewEmail());
        _token = session.GetProperty("accessToken").GetString()!;
        _userId = session.GetProperty("user").GetProperty("id").GetGuid();
    }

    public ValueTask DisposeAsync() => _app.DisposeAsync();

    // MT-06 -> MT-07 -> MT-08 on the same runner: 4/7 in progress, then 5/7 conquers, then repeating changes nothing
    [Fact]
    [Trait("Case", "MT-06")]
    [Trait("Case", "MT-07")]
    [Trait("Case", "MT-08")]
    public async Task Upload_Mt06ThenMt07ThenMt08_ConquersZoneZOnceAtFiveOfSeven()
    {
        var conquerorsBefore = await ConquerorsOfZAsync();

        var mt06 = await WaitProcessedAsync(await UploadAsync(hoursAgo: 30, 1, 0, 2, 0, 3));
        var afterMt06 = await ProgressOfZAsync();
        var visits = await _app.QueryAsync(db => db.CellVisits.AsNoTracking().Where(v => v.ActivityId == mt06.Id).ToListAsync(Ct));

        Assert.Equal(ActivityStatus.Processed, mt06.Status);
        Assert.Equal((0b0001111, 4), afterMt06);
        Assert.Equal(0, mt06.NewZones);
        Assert.Equal([0, 1, 2, 3], visits.Select(v => (int)v.Position).Order());
        Assert.All(visits, v => Assert.Equal(_zoneZ, v.ZoneH3));
        Assert.Equal(DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(mt06.StartedAt, TimeZoneInfo.FindSystemTimeZoneById("America/Santo_Domingo")).DateTime), visits[0].VisitDate);
        Assert.Empty(await ConquestsAsync());

        var mt07 = await WaitProcessedAsync(await UploadAsync(hoursAgo: 28, 0, 4, 0, 4));
        var conquest = Assert.Single(await ConquestsAsync());

        Assert.Equal((0b0011111, 5), await ProgressOfZAsync());
        Assert.Equal((_zoneZ, mt07.Id, mt07.EndedAt), (conquest.ZoneH3, conquest.ActivityId, conquest.ConqueredAt));
        Assert.Equal(1, mt07.NewZones);
        Assert.Equal(1, await ZonesConqueredAsync());
        Assert.Equal(conquerorsBefore + 1, await ConquerorsOfZAsync());

        var mt08 = await WaitProcessedAsync(await UploadAsync(hoursAgo: 26, 0, 4, 0, 4));

        Assert.Equal(0, mt08.NewZones);
        Assert.Equal((0b0011111, 5), await ProgressOfZAsync());
        Assert.Equal(mt07.Id, Assert.Single(await ConquestsAsync()).ActivityId);
        Assert.Equal(1, await ZonesConqueredAsync());
        Assert.Equal(conquerorsBefore + 1, await ConquerorsOfZAsync());
    }

    // MT-09: the same clientId twice is one activity, with its visits counted once
    [Fact]
    [Trait("Case", "MT-09")]
    public async Task Upload_SameClientIdTwice_RecordsTheVisitsOnce()
    {
        var body = Body(hoursAgo: 24, clientId: Guid.NewGuid(), 1, 0, 2, 0, 3);
        var first = await PostAsync(body);
        await WaitProcessedAsync(first.Id);

        var second = await PostAsync(body);

        Assert.Equal(HttpStatusCode.OK, second.Status);
        Assert.Equal(first.Id, second.Id);
        Assert.Equal(4, await _app.QueryAsync(db => db.CellVisits.CountAsync(v => v.UserId == _userId, Ct)));
        Assert.Equal((0b0001111, 4), await ProgressOfZAsync());
    }

    // MT-05: shorter than anticheat.min_duration_s, processed but adds no territory
    [Fact]
    [Trait("Case", "MT-05")]
    public async Task Upload_ActivityTooShort_AddsNoTerritory()
    {
        var activity = await WaitProcessedAsync(await UploadAsync(hoursAgo: 22, 0, 4));

        Assert.Equal(MetricsStep.TooShortReason, activity.StatusReason);
        Assert.Equal(0, await _app.QueryAsync(db => db.CellVisits.CountAsync(v => v.UserId == _userId, Ct)));
    }

    // An activity in review (every leg faster than 25 km/h) adds no territory until a moderator approves it
    [Fact]
    public async Task Upload_ActivityInReview_AddsNoTerritory()
    {
        int[] backAndForth = [.. Enumerable.Range(0, 17).Select(i => i % 2 == 0 ? 1 : 0)];

        var activity = await WaitProcessedAsync(await UploadAsync(hoursAgo: 20, speedMps: 8.5, backAndForth));

        Assert.Equal(ActivityStatus.InReview, activity.Status);
        Assert.Equal(0, await _app.QueryAsync(db => db.CellVisits.CountAsync(v => v.UserId == _userId, Ct)));
        Assert.Null(await ProgressOfZOrNullAsync());
    }

    // LLD §4.5: deleting the activity that completed 5/7 takes the zone back to 4/7 and undoes the conquest
    [Fact]
    [Trait("Case", "MT-13")]
    public async Task Delete_ActivityThatConquered_RebuildsTheMaskAndUndoesTheConquest()
    {
        var conquerorsBefore = await ConquerorsOfZAsync();
        await WaitProcessedAsync(await UploadAsync(hoursAgo: 18, 1, 0, 2, 0, 3));
        var mt07 = await WaitProcessedAsync(await UploadAsync(hoursAgo: 16, 0, 4, 0, 4));
        Assert.Single(await ConquestsAsync());

        await DeleteAsync(mt07.Id);

        Assert.Equal((0b0001111, 4), await ProgressOfZAsync());
        Assert.Empty(await ConquestsAsync());
        Assert.Equal(0, await ZonesConqueredAsync());
        Assert.Equal(conquerorsBefore, await ConquerorsOfZAsync());
    }

    // If other activities still cover 5/7, the conquest stays (without the deleted activity)
    [Fact]
    public async Task Delete_ActivityThatConqueredButAnotherStillCovers_KeepsTheConquest()
    {
        await WaitProcessedAsync(await UploadAsync(hoursAgo: 14, 1, 0, 2, 0, 3));
        var mt07 = await WaitProcessedAsync(await UploadAsync(hoursAgo: 12, 0, 4, 0, 4));
        await WaitProcessedAsync(await UploadAsync(hoursAgo: 10, 0, 4, 0, 4));

        await DeleteAsync(mt07.Id);

        Assert.Equal((0b0011111, 5), await ProgressOfZAsync());
        Assert.Null(Assert.Single(await ConquestsAsync()).ActivityId);
        Assert.Equal(1, await ZonesConqueredAsync());
    }

    // Deleting the only activity in the zone removes the runner's progress there
    [Fact]
    public async Task Delete_OnlyActivityInTheZone_RemovesTheProgress()
    {
        var mt06 = await WaitProcessedAsync(await UploadAsync(hoursAgo: 8, 1, 0, 2, 0, 3));

        await DeleteAsync(mt06.Id);

        Assert.Null(await ProgressOfZOrNullAsync());
        Assert.Equal(0, await _app.QueryAsync(db => db.CellVisits.CountAsync(v => v.UserId == _userId, Ct)));
    }

    private Task<Guid> UploadAsync(int hoursAgo, params int[] positions) => UploadAsync(hoursAgo, speedMps: 2, positions);

    private async Task<Guid> UploadAsync(int hoursAgo, double speedMps, int[] positions)
    {
        var response = await PostAsync(Body(hoursAgo, Guid.NewGuid(), speedMps, positions));
        Assert.Equal(HttpStatusCode.Accepted, response.Status);
        return response.Id;
    }

    private object Body(int hoursAgo, Guid clientId, params int[] positions) => Body(hoursAgo, clientId, speedMps: 2, positions);

    // One point per sub-cell center, at a steady speed
    private object Body(int hoursAgo, Guid clientId, double speedMps, int[] positions)
    {
        var startedAt = new DateTimeOffset(_app.Clock.GetUtcNow().UtcDateTime, TimeSpan.Zero).AddHours(-hoursAgo);
        var seconds = new double[positions.Length];
        for (var i = 1; i < positions.Length; i++)
        {
            var (a, b) = (_center[positions[i - 1]], _center[positions[i]]);
            seconds[i] = seconds[i - 1] + (Terrun.Engine.Tracks.Geo.HaversineM(a.Lat, a.Lon, b.Lat, b.Lon) / speedMps);
        }

        return new
        {
            clientId,
            type = "run",
            startedAt,
            endedAt = startedAt.AddSeconds(seconds[^1] + 1),
            points = positions.Select((position, i) => new
            {
                seq = i,
                segment = 0,
                recordedAt = startedAt.AddSeconds(seconds[i]),
                lat = _center[position].Lat,
                lon = _center[position].Lon,
                accuracyM = 5,
            }),
        };
    }

    private async Task<(HttpStatusCode Status, Guid Id)> PostAsync(object body)
    {
        var request = new HttpRequestMessage(HttpMethod.Post, "/api/v1/activities") { Content = JsonContent.Create(body) };
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", _token);
        var response = await _app.Client.SendAsync(request, Ct);
        return (response.StatusCode, (await response.Content.ReadFromJsonAsync<JsonElement>(Ct)).GetProperty("id").GetGuid());
    }

    private async Task DeleteAsync(Guid activityId)
    {
        var request = new HttpRequestMessage(HttpMethod.Delete, $"/api/v1/activities/{activityId}");
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", _token);
        Assert.Equal(HttpStatusCode.NoContent, (await _app.Client.SendAsync(request, Ct)).StatusCode);
    }

    private async Task<(int Mask, int Visited)> ProgressOfZAsync() =>
        await ProgressOfZOrNullAsync() ?? throw new InvalidOperationException("The runner has no progress in zone Z.");

    private async Task<(int Mask, int Visited)?> ProgressOfZOrNullAsync()
    {
        var progress = await _app.QueryAsync(db => db.ZoneProgress.AsNoTracking()
            .Where(p => p.UserId == _userId && p.ZoneH3 == _zoneZ)
            .Select(p => new { p.CellMask, p.VisitedCells })
            .SingleOrDefaultAsync(Ct));
        return progress is null ? null : (progress.CellMask, progress.VisitedCells);
    }

    private Task<List<Terrun.Domain.Territory.Conquest>> ConquestsAsync() =>
        _app.QueryAsync(db => db.Conquests.AsNoTracking().Where(c => c.UserId == _userId).ToListAsync(Ct));

    private Task<int> ZonesConqueredAsync() =>
        _app.QueryAsync(db => db.UserStats.Where(s => s.UserId == _userId).Select(s => s.ZonesConquered).SingleAsync(Ct));

    private Task<int> ConquerorsOfZAsync() =>
        _app.QueryAsync(db => db.Zones.Where(z => z.H3 == _zoneZ).Select(z => z.TotalConquerors).SingleOrDefaultAsync(Ct));

    private async Task<Activity> WaitProcessedAsync(Guid id)
    {
        var deadline = DateTimeOffset.UtcNow.AddSeconds(15);
        while (true)
        {
            var activity = await _app.QueryAsync(db => db.Activities.AsNoTracking().SingleAsync(a => a.Id == id, Ct));
            if (activity.Status != ActivityStatus.Pending)
            {
                return activity;
            }

            Assert.True(DateTimeOffset.UtcNow < deadline, "The activity was not processed in 15 s.");
            await Task.Delay(TimeSpan.FromMilliseconds(100), Ct);
        }
    }
}
