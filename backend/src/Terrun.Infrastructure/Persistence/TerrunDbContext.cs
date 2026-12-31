using Microsoft.EntityFrameworkCore;
using Terrun.Domain.Activities;
using Terrun.Domain.Clubs;
using Terrun.Domain.Equipment;
using Terrun.Domain.Identity;
using Terrun.Domain.Leaderboards;
using Terrun.Domain.Moderation;
using Terrun.Domain.Notifications;
using Terrun.Domain.Platform;
using Terrun.Domain.Profiles;
using Terrun.Domain.Progression;
using Terrun.Domain.Social;
using Terrun.Domain.Territory;

namespace Terrun.Infrastructure.Persistence;

public sealed class TerrunDbContext(DbContextOptions<TerrunDbContext> options) : DbContext(options)
{
    public DbSet<AppUser> Users => Set<AppUser>();

    public DbSet<ExternalLogin> ExternalLogins => Set<ExternalLogin>();

    public DbSet<RefreshToken> RefreshTokens => Set<RefreshToken>();

    public DbSet<VerificationToken> VerificationTokens => Set<VerificationToken>();

    public DbSet<LegalDocument> LegalDocuments => Set<LegalDocument>();

    public DbSet<Consent> Consents => Set<Consent>();

    public DbSet<Profile> Profiles => Set<Profile>();

    public DbSet<UserPreference> UserPreferences => Set<UserPreference>();

    public DbSet<PrivacyZone> PrivacyZones => Set<PrivacyZone>();

    public DbSet<UserStats> UserStats => Set<UserStats>();

    public DbSet<Activity> Activities => Set<Activity>();

    public DbSet<GpsPoint> GpsPoints => Set<GpsPoint>();

    public DbSet<Split> Splits => Set<Split>();

    public DbSet<PersonalRecord> PersonalRecords => Set<PersonalRecord>();

    public DbSet<Shoe> Shoes => Set<Shoe>();

    public DbSet<SystemSetting> SystemSettings => Set<SystemSetting>();

    public DbSet<JobRun> JobRuns => Set<JobRun>();

    public DbSet<AuditLog> AuditLogs => Set<AuditLog>();

    public DbSet<ActivityReview> ActivityReviews => Set<ActivityReview>();

    public DbSet<Zone> Zones => Set<Zone>();

    public DbSet<CellVisit> CellVisits => Set<CellVisit>();

    public DbSet<ZoneProgress> ZoneProgress => Set<ZoneProgress>();

    public DbSet<Conquest> Conquests => Set<Conquest>();

    public DbSet<ZoneOwnership> ZoneOwnerships => Set<ZoneOwnership>();

    public DbSet<ZoneEvent> ZoneEvents => Set<ZoneEvent>();

    public DbSet<Neighborhood> Neighborhoods => Set<Neighborhood>();

    public DbSet<NeighborhoodRuler> NeighborhoodRulers => Set<NeighborhoodRuler>();

    public DbSet<XpTransaction> XpTransactions => Set<XpTransaction>();

    public DbSet<PushDevice> PushDevices => Set<PushDevice>();

    public DbSet<Notification> Notifications => Set<Notification>();

    public DbSet<PushTicket> PushTickets => Set<PushTicket>();

    public DbSet<Achievement> Achievements => Set<Achievement>();

    public DbSet<UserAchievement> UserAchievements => Set<UserAchievement>();

    public DbSet<Challenge> Challenges => Set<Challenge>();

    public DbSet<ChallengeParticipant> ChallengeParticipants => Set<ChallengeParticipant>();

    public DbSet<Club> Clubs => Set<Club>();

    public DbSet<ClubMember> ClubMembers => Set<ClubMember>();

    public DbSet<Report> Reports => Set<Report>();

    public DbSet<Follow> Follows => Set<Follow>();

    public DbSet<Kudos> Kudos => Set<Kudos>();

    public DbSet<Comment> Comments => Set<Comment>();

    public DbSet<UserBlock> UserBlocks => Set<UserBlock>();

    public DbSet<LeaderboardSnapshot> LeaderboardSnapshots => Set<LeaderboardSnapshot>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        // LLD §2.1
        modelBuilder.HasPostgresExtension("postgis");
        modelBuilder.HasPostgresExtension("citext");
        modelBuilder.HasPostgresExtension("pgcrypto");

        // D-34: lets the EXCLUDE constraint of activity compare user_id (=) together with the time range (&&)
        modelBuilder.HasPostgresExtension("btree_gist");

        modelBuilder.ApplyConfigurationsFromAssembly(typeof(TerrunDbContext).Assembly);
    }
}
