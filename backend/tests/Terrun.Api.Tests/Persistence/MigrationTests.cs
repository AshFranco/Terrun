using Microsoft.EntityFrameworkCore;
using Terrun.Domain.Identity;

namespace Terrun.Api.Tests.Persistence;

// CTZ-13: the initial migration applies from scratch and leaves the LLD §2.4 settings in place
[Collection(MigratedDatabaseCollection.Name)]
public sealed class MigrationTests(MigratedDatabaseFixture database)
{
    private const string _repositoryBlobUrl = "https://github.com/AshFranco/Terrun/blob/HEAD/";

    private static readonly string[] _expectedTables =
    [
        "achievement", "activity", "activity_review", "app_user", "audit_log", "cell_visit", "challenge",
        "challenge_participant", "club", "club_member", "comment", "conquest", "consent", "external_login", "follow", "gps_point", "job_run", "kudos", "leaderboard_snapshot", "legal_document",
        "neighborhood", "neighborhood_ruler", "notification", "personal_record", "privacy_zone", "profile", "push_device",
        "push_ticket", "refresh_token", "report",
        "shoe", "split", "system_setting", "user_achievement", "user_block", "user_preference", "user_stats", "verification_token",
        "xp_transaction", "zone", "zone_event", "zone_ownership", "zone_progress",
    ];

    private static readonly string[] _publicSettings =
    [
        "activity.auto_pause_delay_s", "activity.auto_pause_speed_mps", "activity.auto_resume_speed_mps", "activity.max_duration_h",
        "activity.max_points", "anticheat.max_accuracy_m", "privacy.route_trim_m", "territory.conquest_threshold",
        "territory.ownership_window_days", "territory.zone_resolution", "xp.level_curve",
    ];

    [Fact]
    public async Task Migrate_EmptyDatabase_CreatesTheTablesOfTheMvpModules()
    {
        await using var scope = database.CreateScope();
        var db = MigratedDatabaseFixture.Db(scope);

        var tables = await db.Database.SqlQuery<string>($"""
            SELECT table_name AS "Value" FROM information_schema.tables
            WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
              AND table_name NOT IN ('spatial_ref_sys', '__EFMigrationsHistory')
            ORDER BY table_name
            """).ToListAsync(TestContext.Current.CancellationToken);

        Assert.Equal(_expectedTables, tables);
    }

    [Fact]
    public async Task Migrate_EmptyDatabase_InstallsTheExtensionsOfLld21()
    {
        await using var scope = database.CreateScope();
        var db = MigratedDatabaseFixture.Db(scope);

        var extensions = await db.Database.SqlQuery<string>($"""SELECT extname AS "Value" FROM pg_extension""")
            .ToListAsync(TestContext.Current.CancellationToken);

        Assert.Subset(extensions.ToHashSet(), new HashSet<string> { "postgis", "citext", "pgcrypto", "btree_gist" });
    }

    [Fact]
    public async Task Migrate_EmptyDatabase_SeedsTheTwentyNineSystemSettings()
    {
        await using var scope = database.CreateScope();
        var db = MigratedDatabaseFixture.Db(scope);

        var settings = await db.SystemSettings.AsNoTracking().ToListAsync(TestContext.Current.CancellationToken);

        Assert.Equal(29, settings.Count);
        Assert.Equal("0.0", settings.Single(s => s.Key == "activity.distance_smoothing_m2s3").Value);
        Assert.Equal(("7", "2"), (settings.Single(s => s.Key == "territory.at_risk_days").Value, settings.Single(s => s.Key == "territory.at_risk_margin").Value));
        Assert.Equal("24", settings.Single(s => s.Key == "activity.max_duration_h").Value);
        Assert.Equal("5", settings.Single(s => s.Key == "territory.conquest_threshold").Value);
        Assert.Equal("200", settings.Single(s => s.Key == "privacy.route_trim_m").Value);
        Assert.Equal("30", settings.Single(s => s.Key == "territory.ownership_window_days").Value);
        Assert.Equal(("10", "1.0"), (settings.Single(s => s.Key == "activity.auto_pause_delay_s").Value, settings.Single(s => s.Key == "activity.auto_resume_speed_mps").Value));
        Assert.Equal(_publicSettings, settings.Where(s => s.IsPublic).Select(s => s.Key).Order());
    }

    [Fact]
    public async Task Migrate_EmptyDatabase_SeedsTheLegalVersions()
    {
        await using var scope = database.CreateScope();
        var db = MigratedDatabaseFixture.Db(scope);

        var documents = await db.LegalDocuments.AsNoTracking()
            .OrderBy(d => d.Version).ThenBy(d => d.Url)
            .Select(d => new { d.Type, d.Version })
            .ToListAsync(TestContext.Current.CancellationToken);

        Assert.Equal(4, documents.Count);
        Assert.Contains(documents, d => d.Type == LegalDocumentType.Terms && d.Version == "1.0");
        Assert.Contains(documents, d => d.Type == LegalDocumentType.Terms && d.Version == "1.1");
        Assert.Contains(documents, d => d.Type == LegalDocumentType.Privacy && d.Version == "1.0");
        Assert.Contains(documents, d => d.Type == LegalDocumentType.Privacy && d.Version == "1.1");
    }

    // CTZ-27: the runner accepts the texts the seed points to, so each URL must match a file of the repository
    [Fact]
    public async Task Migrate_EmptyDatabase_SeedsLegalDocumentsThatExistInTheRepository()
    {
        await using var scope = database.CreateScope();
        var db = MigratedDatabaseFixture.Db(scope);

        var documents = await db.LegalDocuments.AsNoTracking().ToListAsync(TestContext.Current.CancellationToken);

        var repositoryRoot = FindRepositoryRoot();
        Assert.All(documents, d =>
        {
            Assert.StartsWith(_repositoryBlobUrl, d.Url, StringComparison.Ordinal);
            var relativePath = d.Url[_repositoryBlobUrl.Length..];
            Assert.True(File.Exists(Path.Combine(repositoryRoot, relativePath)), $"{d.Url} has no file at {relativePath}");
            var effectiveFrom = (d.Type, d.Version) switch
            {
                (LegalDocumentType.Terms, "1.1") => new DateTime(2027, 1, 4),
                (LegalDocumentType.Privacy, "1.1") => new DateTime(2026, 12, 28),
                _ => new DateTime(2026, 11, 17),
            };
            Assert.Equal(new DateTimeOffset(effectiveFrom, TimeSpan.Zero), d.EffectiveFrom);
        });
    }

    [Fact]
    public async Task Model_ComparedWithTheMigrations_HasNoPendingChanges()
    {
        await using var scope = database.CreateScope();
        var db = MigratedDatabaseFixture.Db(scope);

        Assert.False(db.Database.HasPendingModelChanges(), "Run dotnet ef migrations add: the model changed without a migration.");
    }

    private static string FindRepositoryRoot()
    {
        var directory = new DirectoryInfo(AppContext.BaseDirectory);
        while (directory is not null && !File.Exists(Path.Combine(directory.FullName, "backend", "Terrun.slnx")))
        {
            directory = directory.Parent;
        }

        return directory?.FullName ?? throw new InvalidOperationException("Repository root not found.");
    }
}
