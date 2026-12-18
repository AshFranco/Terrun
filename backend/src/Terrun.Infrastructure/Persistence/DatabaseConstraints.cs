namespace Terrun.Infrastructure.Persistence;

// Constraint names the API maps to an error code when the database rejects a write (a race between two requests)
public static class DatabaseConstraints
{
    public const string ActivityClientIdUnique = "uk_activity_user_id_client_id";

    // D-34: created with SQL in the migration, because EF cannot express an EXCLUDE constraint
    public const string ActivityNoOverlap = "ex_activity_user_id_time";

    // LLD §4.2 (CTZ-40): a sub-cell is visited once per activity, and a zone is conquered once per runner
    public const string CellVisitActivityCellUnique = "uk_cell_visit_activity_id_cell_h3";

    public const string ConquestUserZoneUnique = "uk_conquest_user_id_zone_h3";

    // LLD §2.3 (CTZ-51): XP is never paid twice for the same thing
    public const string XpTransactionUnique = "uk_xp_transaction_user_id_reason_reference";

    // LLD §2.3 (CTZ-62): a push token belongs to one phone, so to one runner at a time
    public const string PushDeviceTokenUnique = "uk_push_device_expo_token";

    // LLD §2.3 (CTZ-69): each club has a unique slug and invite code
    public const string ClubSlugUnique = "uk_club_slug";

    public const string ClubInviteCodeUnique = "uk_club_invite_code";
}
