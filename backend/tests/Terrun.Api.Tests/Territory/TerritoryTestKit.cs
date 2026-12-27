using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using H3;
using H3.Extensions;
using H3.Model;
using Microsoft.EntityFrameworkCore;
using NetTopologySuite.Geometries;
using Terrun.Api.Tests.Identity;
using Terrun.Domain.Activities;

namespace Terrun.Api.Tests.Territory;

// A zone of its own for each test, so the dominion of a shared zone never depends on what other tests ran. Its sub-cell
// centers come from the H3 library (the reference cases MT-06..MT-08 use the fixed zone Z with h3-py values instead)
internal sealed record TestZone(long H3, string Hex, (double Lat, double Lon)[] Centers)
{
    // Every sub-cell, going out from and back to the center: 7 visits (7 points) per activity
    public static readonly int[] AllSubCells = [1, 0, 2, 0, 3, 0, 4, 0, 5, 0, 6];

    // Somewhere in the Atlantic, far from the fixed zones of the other tests. About 2 km apart, wider than a zone
    private static readonly TestPlaces _places = new(South: 12, West: -55, Step: 0.02, Columns: 250);

    public static TestZone Fresh()
    {
        var (lat, lon) = _places.Next();
        return At(lat, lon);
    }

    // The zone that contains the point (the neighborhoods of CTZ-94 group several of them)
    public static TestZone At(double lat, double lon)
    {
        var zone = H3Index.FromLatLng(LatLng.FromCoordinate(new Coordinate(lon, lat)), 9);
        var centers = Enumerable.Range(0, 7)
            .Select(position => zone.ChildPosToCell(position, 10).ToLatLng())
            .Select(c => (c.LatitudeDegrees, c.LongitudeDegrees))
            .ToArray();
        var h3 = (long)(ulong)zone;
        return new TestZone(h3, h3.ToString("x", System.Globalization.CultureInfo.InvariantCulture), centers);
    }
}

// Hands out places on a grid, each one once per run: at random, two tests sometimes landed on top of each other and a
// zone went to the neighborhood of the other test
internal sealed record TestPlaces(double South, double West, double Step, int Columns)
{
    private int _taken = -1;

    public (double Lat, double Lon) Next()
    {
        var (row, column) = Math.DivRem(Interlocked.Increment(ref _taken), Columns);
        return (South + (row * Step), West + (column * Step));
    }
}

internal static class TerritoryTestKit
{
    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    // Uploads a route through the given sub-cell centers at 2 m/s and returns the activity id
    public static Task<Guid> UploadAsync(AuthTestApp app, string token, (double Lat, double Lon)[] centers, int hoursAgo, int[] positions) =>
        UploadAtAsync(app, token, centers, new DateTimeOffset(app.Clock.GetUtcNow().UtcDateTime, TimeSpan.Zero).AddHours(-hoursAgo), positions);

    public static async Task<Guid> UploadAtAsync(AuthTestApp app, string token, (double Lat, double Lon)[] centers, DateTimeOffset startedAt, int[] positions)
    {
        var seconds = new double[positions.Length];
        for (var i = 1; i < positions.Length; i++)
        {
            var (a, b) = (centers[positions[i - 1]], centers[positions[i]]);
            seconds[i] = seconds[i - 1] + (Terrun.Engine.Tracks.Geo.HaversineM(a.Lat, a.Lon, b.Lat, b.Lon) / 2);
        }

        var body = new
        {
            clientId = Guid.NewGuid(),
            type = "run",
            startedAt,
            endedAt = startedAt.AddSeconds(seconds[^1] + 1),
            points = positions.Select((position, i) => new
            {
                seq = i,
                segment = 0,
                recordedAt = startedAt.AddSeconds(seconds[i]),
                lat = centers[position].Lat,
                lon = centers[position].Lon,
                accuracyM = 5,
            }),
        };
        var request = new HttpRequestMessage(HttpMethod.Post, "/api/v1/activities") { Content = JsonContent.Create(body) };
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        var response = await app.Client.SendAsync(request, Ct);
        Assert.Equal(HttpStatusCode.Accepted, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<JsonElement>(Ct)).GetProperty("id").GetGuid();
    }

    public static async Task<Activity> WaitProcessedAsync(AuthTestApp app, Guid id)
    {
        var deadline = DateTimeOffset.UtcNow.AddSeconds(15);
        while (true)
        {
            var activity = await app.QueryAsync(db => db.Activities.AsNoTracking().SingleAsync(a => a.Id == id, Ct));
            if (activity.Status != ActivityStatus.Pending)
            {
                Assert.Equal(ActivityStatus.Processed, activity.Status);
                return activity;
            }

            Assert.True(DateTimeOffset.UtcNow < deadline, "The activity was not processed in 15 s.");
            await Task.Delay(TimeSpan.FromMilliseconds(100), Ct);
        }
    }

    public static async Task<Activity> RunAsync(AuthTestApp app, string token, (double Lat, double Lon)[] centers, int hoursAgo, params int[] positions) =>
        await WaitProcessedAsync(app, await UploadAsync(app, token, centers, hoursAgo, positions));
}
