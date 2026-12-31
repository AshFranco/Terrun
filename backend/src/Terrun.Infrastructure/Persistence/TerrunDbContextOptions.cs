using Microsoft.EntityFrameworkCore;
using Npgsql;
using Terrun.Domain.Activities;
using Terrun.Domain.Clubs;
using Terrun.Domain.Common;
using Terrun.Domain.Identity;
using Terrun.Domain.Leaderboards;
using Terrun.Domain.Moderation;
using Terrun.Domain.Notifications;
using Terrun.Domain.Profiles;
using Terrun.Domain.Progression;
using Terrun.Domain.Social;
using Terrun.Domain.Territory;

namespace Terrun.Infrastructure.Persistence;

// Shared by the running app and by the design-time factory, so migrations see the same model
internal static class TerrunDbContextOptions
{
    public static DbContextOptionsBuilder Configure(DbContextOptionsBuilder options, string connectionString) => options
        .UseNpgsql(WithoutKerberos(connectionString), npgsql => npgsql
            .UseNetTopologySuite()
            .MapEnum<UserRole>("user_role")
            .MapEnum<UserStatus>("user_status")
            .MapEnum<LoginProvider>("login_provider")
            .MapEnum<TokenType>("token_type")
            .MapEnum<LegalDocumentType>("legal_document_type")
            .MapEnum<ConsentMethod>("consent_method")
            .MapEnum<Sex>("sex")
            .MapEnum<UnitSystem>("unit_system")
            .MapEnum<Visibility>("visibility")
            .MapEnum<ActivityType>("activity_type")
            .MapEnum<ActivityStatus>("activity_status")
            .MapEnum<DiscardReason>("discard_reason")
            .MapEnum<RecordType>("record_type")
            .MapEnum<ReviewStatus>("review_status")
            .MapEnum<ReportTarget>("report_target")
            .MapEnum<ReportReason>("report_reason")
            .MapEnum<ReportStatus>("report_status")
            .MapEnum<ZoneEventType>("zone_event_type")
            .MapEnum<NeighborhoodSource>("neighborhood_source")
            .MapEnum<XpReason>("xp_reason")
            .MapEnum<DevicePlatform>("device_platform")
            .MapEnum<NotificationType>("notification_type")
            .MapEnum<AchievementCategory>("achievement_category")
            .MapEnum<ChallengeMetric>("challenge_metric")
            .MapEnum<LeaderboardPeriod>("leaderboard_period")
            .MapEnum<LeaderboardMetric>("leaderboard_metric")
            .MapEnum<LeaderboardScope>("leaderboard_scope")
            .MapEnum<ClubPrivacy>("club_privacy")
            .MapEnum<ClubRole>("club_role")
            .MapEnum<ClubMemberStatus>("member_status")
            .MapEnum<FollowStatus>("follow_status"))
        .UseSnakeCaseNamingConvention();

    // No environment uses Kerberos, and the runtime image lacks libgssapi: skip the GSS negotiation on every connection
    private static string WithoutKerberos(string connectionString) =>
        new NpgsqlConnectionStringBuilder(connectionString) { GssEncryptionMode = GssEncryptionMode.Disable }.ConnectionString;
}
