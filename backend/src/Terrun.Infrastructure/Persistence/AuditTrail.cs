using System.Net;
using System.Text.Json;
using System.Text.Json.Nodes;
using Terrun.Domain.Moderation;

namespace Terrun.Infrastructure.Persistence;

// LLD §7.3: security-relevant actions. Saved with the same SaveChanges as the change they describe, so both commit
// together. Never put emails, tokens, passwords or coordinates in it
public static class AuditTrail
{
    public const string UserRegistered = "user_registered";
    public const string EmailVerified = "email_verified";
    public const string LoginSucceeded = "login_succeeded";
    public const string LoginFailed = "login_failed";
    public const string RefreshTokenReused = "refresh_token_reused";
    public const string LoggedOut = "logged_out";
    public const string HandleChanged = "handle_changed";
    public const string PasswordResetRequested = "password_reset_requested";
    public const string PasswordReset = "password_reset";
    public const string PasswordChanged = "password_changed";
    public const string DataExported = "data_exported";
    public const string ActivityReviewApproved = "activity_review_approved";
    public const string ActivityReviewRejected = "activity_review_rejected";
    public const string ReportUpdated = "report_updated";
    public const string UserSuspended = "user_suspended";
    public const string UserReactivated = "user_reactivated";
    public const string RoleChanged = "role_changed";
    public const string AccountDeletionRequested = "account_deletion_requested";
    public const string AccountPurged = "account_purged";
    public const string NeighborhoodsImported = "neighborhoods_imported";
    public const string SettingChanged = "setting_changed";
    public const string ChallengeCreated = "challenge_created";
    public const string ChallengeUpdated = "challenge_updated";
    public const string ChallengeDeleted = "challenge_deleted";
    public const string AchievementCreated = "achievement_created";
    public const string AchievementUpdated = "achievement_updated";
    public const string AchievementDeleted = "achievement_deleted";

    private const string _userEntity = "app_user";
    private const string _reviewEntity = "activity_review";
    private const string _neighborhoodEntity = "neighborhood";
    private const string _settingEntity = "system_setting";

    public static void Record(this TerrunDbContext db, string action, Guid? userId, IPAddress? ip) =>
        db.AuditLogs.Add(new AuditLog
        {
            Action = action,
            Entity = _userEntity,
            EntityId = userId?.ToString(),
            UserId = userId,
            Ip = ip,
        });

    // CTZ-77a (D-70): who resolved which review; only ids, never the route
    public static void RecordReview(this TerrunDbContext db, string action, Guid moderatorId, Guid reviewId, Guid activityId, IPAddress? ip) =>
        db.AuditLogs.Add(new AuditLog
        {
            Action = action,
            Entity = _reviewEntity,
            EntityId = reviewId.ToString(),
            UserId = moderatorId,
            Data = JsonSerializer.Serialize(new { activityId }, JsonSerializerOptions.Web),
            Ip = ip,
        });

    // CTZ-77: who moved which report, to what state and with what action; never the text of the report
    public static void RecordReport(this TerrunDbContext db, Guid staffId, Report report, string action, IPAddress? ip) =>
        db.AuditLogs.Add(new AuditLog
        {
            Action = ReportUpdated,
            Entity = "report",
            EntityId = report.Id.ToString(),
            UserId = staffId,
            Data = JsonSerializer.Serialize(
                new { status = report.Status.ToString(), action, targetType = report.TargetType.ToString(), report.TargetId }, JsonSerializerOptions.Web),
            Ip = ip,
        });

    // CTZ-77: the suspended or promoted account is the entity; the one who did it is the user of the row
    public static void RecordUserModeration(this TerrunDbContext db, string action, Guid staffId, Guid userId, object data, IPAddress? ip) =>
        db.AuditLogs.Add(new AuditLog
        {
            Action = action,
            Entity = _userEntity,
            EntityId = userId.ToString(),
            UserId = staffId,
            Data = JsonSerializer.Serialize(data, JsonSerializerOptions.Web),
            Ip = ip,
        });

    // #219 (D-73): the deleted account is the entity; who asked for it goes in data (an admin, or the account itself)
    public static void RecordAccountDeletion(this TerrunDbContext db, string action, Guid userId, Guid? requestedBy, IPAddress? ip) =>
        db.AuditLogs.Add(new AuditLog
        {
            Action = action,
            Entity = _userEntity,
            EntityId = userId.ToString(),
            UserId = requestedBy ?? userId,
            Data = requestedBy is null ? null : JsonSerializer.Serialize(new { requestedBy }, JsonSerializerOptions.Web),
            Ip = ip,
        });

    // #217 (D-75): who imported which neighborhoods; only slugs and counts, never the boundaries
    public static void RecordNeighborhoodImport(
        this TerrunDbContext db, Guid adminId, IReadOnlyList<string> created, IReadOnlyList<string> updated, int zonesReassigned, IPAddress? ip) =>
        db.AuditLogs.Add(new AuditLog
        {
            Action = NeighborhoodsImported,
            Entity = _neighborhoodEntity,
            UserId = adminId,
            Data = JsonSerializer.Serialize(new { created, updated, zonesReassigned }, JsonSerializerOptions.Web),
            Ip = ip,
        });

    // D-76: who changed which parameter of the game, from what to what (raw JSON)
    public static void RecordSettingChange(this TerrunDbContext db, Guid adminId, string key, string previous, string value, IPAddress? ip) =>
        db.AuditLogs.Add(new AuditLog
        {
            Action = SettingChanged,
            Entity = _settingEntity,
            EntityId = key,
            UserId = adminId,
            Data = JsonSerializer.Serialize(
                new { previous = JsonNode.Parse(previous), value = JsonNode.Parse(value) }, JsonSerializerOptions.Web),
            Ip = ip,
        });

    // D-77: who changed which challenge or medal of the catalog
    public static void RecordCatalogChange(this TerrunDbContext db, string action, string entity, Guid entityId, Guid adminId, IPAddress? ip) =>
        db.AuditLogs.Add(new AuditLog
        {
            Action = action,
            Entity = entity,
            EntityId = entityId.ToString(),
            UserId = adminId,
            Ip = ip,
        });
}
