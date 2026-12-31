using System.IO.Compression;
using System.Net;
using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.Json.Serialization;
using Microsoft.EntityFrameworkCore;
using Terrun.Api.Modules.Activities.Services;
using Terrun.Domain.Activities;
using Terrun.Engine.Territory;
using Terrun.Infrastructure.Persistence;

namespace Terrun.Api.Modules.Identity.Services;

// CTZ-76 (LLD §3.2): everything Terrun keeps about the runner, in a ZIP: datos.json and one GPX per activity. Neither the
// password hash nor any token goes in it
public sealed class DataExportService(TerrunDbContext db, TimeProvider clock)
{
    public const string ContentType = "application/zip";
    private const int _bufferBytes = 81920;

    private static readonly JsonSerializerOptions _json = new(JsonSerializerDefaults.Web)
    {
        WriteIndented = true,
        Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping,
        Converters = { new JsonStringEnumConverter(JsonNamingPolicy.SnakeCaseLower) },
    };

    // Written to a temporary file that disappears when the response closes it: years of points do not fit in memory
    public async Task<(Stream Content, string FileName)> ExportAsync(Guid userId, IPAddress? ip, CancellationToken cancellationToken)
    {
        var path = Path.Combine(Path.GetTempPath(), $"terrun-export-{Guid.NewGuid():N}.zip");
        var file = new FileStream(path, FileMode.CreateNew, FileAccess.ReadWrite, FileShare.None, _bufferBytes, FileOptions.DeleteOnClose | FileOptions.Asynchronous);
        try
        {
            using (var zip = new ZipArchive(file, ZipArchiveMode.Create, leaveOpen: true))
            {
                await WriteAsync(zip, "datos.json", JsonSerializer.SerializeToUtf8Bytes(await DataAsync(userId, cancellationToken), _json), cancellationToken);
                var activities = await db.Activities.AsNoTracking().Where(a => a.UserId == userId).OrderBy(a => a.StartedAt).ToListAsync(cancellationToken);
                foreach (var activity in activities)
                {
                    var points = await db.GpsPoints.AsNoTracking().Where(p => p.ActivityId == activity.Id).ToListAsync(cancellationToken);
                    await WriteAsync(zip, $"carreras/{activity.StartedAt.UtcDateTime:yyyy-MM-dd}-{activity.Id:N}.gpx", GpxExporter.Write(activity, points), cancellationToken);
                }
            }

            db.Record(AuditTrail.DataExported, userId, ip);
            await db.SaveChangesAsync(cancellationToken);
            file.Position = 0;
            return (file, $"terrun-datos-{clock.GetUtcNow():yyyy-MM-dd}.zip");
        }
        catch
        {
            await file.DisposeAsync();
            throw;
        }
    }

    private static async Task WriteAsync(ZipArchive zip, string name, byte[] content, CancellationToken cancellationToken)
    {
        await using var entry = await zip.CreateEntry(name).OpenAsync(cancellationToken);
        await entry.WriteAsync(content, cancellationToken);
    }

    private async Task<Dictionary<string, object?>> DataAsync(Guid userId, CancellationToken cancellationToken)
    {
        var activityIds = db.Activities.Where(a => a.UserId == userId).Select(a => a.Id);
        var zones = await db.PrivacyZones.AsNoTracking().Where(z => z.UserId == userId).ToListAsync(cancellationToken);
        var conquests = await db.Conquests.AsNoTracking().Where(c => c.UserId == userId).OrderBy(c => c.ConqueredAt).ToListAsync(cancellationToken);
        var owned = await db.ZoneOwnerships.AsNoTracking().Where(o => o.OwnerId == userId).ToListAsync(cancellationToken);
        var notifications = await db.Notifications.AsNoTracking().Where(n => n.UserId == userId).OrderBy(n => n.CreatedAt).ToListAsync(cancellationToken);
        var consents = await (
            from c in db.Consents.AsNoTracking()
            join d in db.LegalDocuments.AsNoTracking() on c.LegalDocumentId equals d.Id
            where c.UserId == userId
            orderby c.AcceptedAt
            select new { d.Type, d.Version, c.AcceptedAt, c.Method, c.AppVersion, c.Ip })
            .ToListAsync(cancellationToken);

        return new Dictionary<string, object?>
        {
            ["exportedAt"] = clock.GetUtcNow(),
            ["account"] = await db.Users.AsNoTracking().Where(u => u.Id == userId)
                .Select(u => new { u.Id, u.Email, u.IsEmailVerified, u.Role, u.CreatedAt, u.LastLoginAt }).SingleAsync(cancellationToken),
            ["externalLogins"] = await db.ExternalLogins.AsNoTracking().Where(l => l.UserId == userId)
                .Select(l => new { l.Provider, l.Email, l.CreatedAt }).ToListAsync(cancellationToken),
            ["consents"] = consents.Select(c => new { c.Type, c.Version, c.AcceptedAt, c.Method, c.AppVersion, Ip = c.Ip?.ToString() }),
            ["profile"] = await db.Profiles.AsNoTracking().SingleAsync(p => p.UserId == userId, cancellationToken),
            ["preferences"] = await db.UserPreferences.AsNoTracking().SingleOrDefaultAsync(p => p.UserId == userId, cancellationToken),
            ["stats"] = await db.UserStats.AsNoTracking().SingleOrDefaultAsync(s => s.UserId == userId, cancellationToken),
            ["devices"] = await db.PushDevices.AsNoTracking().Where(d => d.UserId == userId)
                .Select(d => new { d.Platform, d.IsActive, d.CreatedAt, d.LastUsedAt }).ToListAsync(cancellationToken),
            ["activities"] = await db.Activities.AsNoTracking().Where(a => a.UserId == userId).OrderBy(a => a.StartedAt)
                .Select(a => new
                {
                    a.Id,
                    a.Type,
                    a.Title,
                    a.Description,
                    a.Visibility,
                    a.Status,
                    a.StatusReason,
                    a.StartedAt,
                    a.EndedAt,
                    a.ElapsedTimeS,
                    a.MovingTimeS,
                    a.DistanceM,
                    a.AvgPaceSPerKm,
                    a.MaxSpeedMps,
                    a.ElevationGainM,
                    a.ElevationLossM,
                    a.Calories,
                    a.NewZones,
                    a.XpEarned,
                    a.ShoeId,
                    a.Device,
                    a.AppVersion,
                    a.CreatedAt,
                }).ToListAsync(cancellationToken),
            ["splits"] = await db.Splits.AsNoTracking().Where(s => activityIds.Contains(s.ActivityId)).OrderBy(s => s.ActivityId).ThenBy(s => s.Number)
                .ToListAsync(cancellationToken),
            ["personalRecords"] = await db.PersonalRecords.AsNoTracking().Where(r => r.UserId == userId)
                .Select(r => new { r.Type, r.Value, r.ActivityId, r.AchievedAt }).ToListAsync(cancellationToken),
            ["shoes"] = await db.Shoes.AsNoTracking().Where(s => s.UserId == userId).ToListAsync(cancellationToken),
            ["privacyZones"] = zones.Select(z => new { z.Name, Lat = z.Center.Y, Lon = z.Center.X, z.RadiusM, z.CreatedAt }),
            ["conquests"] = conquests.Select(c => new { Zone = H3Grid.ToHex(c.ZoneH3), c.ActivityId, c.ConqueredAt }),
            ["ownedZones"] = owned.Select(o => new { Zone = H3Grid.ToHex(o.ZoneH3), Points = o.OwnerPoints, o.OwnedSince }),
            ["xp"] = await db.XpTransactions.AsNoTracking().Where(x => x.UserId == userId).OrderBy(x => x.Id)
                .Select(x => new { x.Reason, x.Amount, x.ActivityId, x.CreatedAt }).ToListAsync(cancellationToken),
            ["achievements"] = await db.UserAchievements.AsNoTracking().Where(u => u.UserId == userId)
                .Join(db.Achievements, u => u.AchievementId, a => a.Id, (u, a) => new { a.Code, a.Name, u.EarnedAt }).ToListAsync(cancellationToken),
            ["challenges"] = await db.ChallengeParticipants.AsNoTracking().Where(p => p.UserId == userId)
                .Join(db.Challenges, p => p.ChallengeId, c => c.Id, (p, c) => new { c.Title, p.Progress, p.JoinedAt, p.CompletedAt }).ToListAsync(cancellationToken),
            ["clubs"] = await db.ClubMembers.AsNoTracking().Where(m => m.UserId == userId)
                .Join(db.Clubs, m => m.ClubId, c => c.Id, (m, c) => new { c.Name, m.Role, m.Status, m.JoinedAt }).ToListAsync(cancellationToken),
            ["following"] = await db.Follows.AsNoTracking().Where(f => f.FollowerId == userId)
                .Join(db.Profiles, f => f.FolloweeId, p => p.UserId, (f, p) => new { p.Handle, f.Status, f.CreatedAt }).ToListAsync(cancellationToken),
            ["followers"] = await db.Follows.AsNoTracking().Where(f => f.FolloweeId == userId)
                .Join(db.Profiles, f => f.FollowerId, p => p.UserId, (f, p) => new { p.Handle, f.Status, f.CreatedAt }).ToListAsync(cancellationToken),
            ["blockedUsers"] = await db.UserBlocks.AsNoTracking().Where(b => b.BlockerId == userId)
                .Join(db.Profiles, b => b.BlockedId, p => p.UserId, (b, p) => new { p.Handle, b.CreatedAt }).ToListAsync(cancellationToken),
            ["kudos"] = await db.Kudos.AsNoTracking().Where(k => k.UserId == userId).Select(k => new { k.ActivityId, k.CreatedAt }).ToListAsync(cancellationToken),
            ["reports"] = await db.Reports.AsNoTracking().Where(r => r.ReporterId == userId)
                .Select(r => new { r.TargetType, r.Reason, r.Details, r.Status, r.CreatedAt }).ToListAsync(cancellationToken),
            ["comments"] = await db.Comments.AsNoTracking().Where(c => c.UserId == userId).OrderBy(c => c.CreatedAt)
                .Select(c => new { c.ActivityId, c.Body, c.CreatedAt, c.DeletedAt }).ToListAsync(cancellationToken),
            ["notifications"] = notifications.Select(n => new { n.Type, n.Title, n.Body, Data = JsonNode.Parse(n.Data), n.CreatedAt, n.ReadAt }),
        };
    }
}
