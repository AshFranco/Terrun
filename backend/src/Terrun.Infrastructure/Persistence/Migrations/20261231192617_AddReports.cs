using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Terrun.Domain.Moderation;

#nullable disable

namespace Terrun.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddReports : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AlterDatabase()
                .Annotation("Npgsql:Enum:achievement_category", "consistency,distance,social,special,territory")
                .Annotation("Npgsql:Enum:activity_status", "failed,in_review,pending,processed,processing,rejected")
                .Annotation("Npgsql:Enum:activity_type", "jog,run,walk")
                .Annotation("Npgsql:Enum:challenge_metric", "activities,distance_m,zones_conquered,zones_owned")
                .Annotation("Npgsql:Enum:club_privacy", "approval_required,open")
                .Annotation("Npgsql:Enum:club_role", "admin,member")
                .Annotation("Npgsql:Enum:consent_method", "registration,settings")
                .Annotation("Npgsql:Enum:device_platform", "android,ios")
                .Annotation("Npgsql:Enum:discard_reason", "accuracy,jump,timestamp")
                .Annotation("Npgsql:Enum:follow_status", "accepted,pending")
                .Annotation("Npgsql:Enum:leaderboard_metric", "distance_m,xp,zones_conquered,zones_owned")
                .Annotation("Npgsql:Enum:leaderboard_period", "month,week")
                .Annotation("Npgsql:Enum:leaderboard_scope", "club,global,neighborhood")
                .Annotation("Npgsql:Enum:legal_document_type", "privacy,terms")
                .Annotation("Npgsql:Enum:login_provider", "apple,google")
                .Annotation("Npgsql:Enum:member_status", "active,pending")
                .Annotation("Npgsql:Enum:neighborhood_source", "manual,one,osm")
                .Annotation("Npgsql:Enum:notification_type", "achievement,challenge_completed,challenge_new,club,comment,follow_request,kudos,neighborhood_ruler_gained,neighborhood_ruler_lost,new_follower,system,zone_owned,zone_stolen")
                .Annotation("Npgsql:Enum:record_type", "half_marathon,km1,km10,km5,longest,marathon")
                .Annotation("Npgsql:Enum:report_reason", "cheating,harassment,inappropriate,other,spam")
                .Annotation("Npgsql:Enum:report_status", "dismissed,in_review,open,resolved")
                .Annotation("Npgsql:Enum:report_target", "activity,club,comment,user")
                .Annotation("Npgsql:Enum:review_status", "approved,pending,rejected")
                .Annotation("Npgsql:Enum:sex", "female,male,other,undisclosed")
                .Annotation("Npgsql:Enum:token_type", "email_verification,password_reset")
                .Annotation("Npgsql:Enum:unit_system", "imperial,metric")
                .Annotation("Npgsql:Enum:user_role", "admin,moderator,runner")
                .Annotation("Npgsql:Enum:user_status", "active,deleted,suspended")
                .Annotation("Npgsql:Enum:visibility", "followers,private,public")
                .Annotation("Npgsql:Enum:xp_reason", "achievement,adjustment,challenge,conquest,distance,ownership,steal")
                .Annotation("Npgsql:Enum:zone_event_type", "defended,lost_inactivity,ownership_gained,ruler_gained,ruler_lost,stolen")
                .Annotation("Npgsql:PostgresExtension:btree_gist", ",,")
                .Annotation("Npgsql:PostgresExtension:citext", ",,")
                .Annotation("Npgsql:PostgresExtension:pgcrypto", ",,")
                .Annotation("Npgsql:PostgresExtension:postgis", ",,")
                .OldAnnotation("Npgsql:Enum:achievement_category", "consistency,distance,social,special,territory")
                .OldAnnotation("Npgsql:Enum:activity_status", "failed,in_review,pending,processed,processing,rejected")
                .OldAnnotation("Npgsql:Enum:activity_type", "jog,run,walk")
                .OldAnnotation("Npgsql:Enum:challenge_metric", "activities,distance_m,zones_conquered,zones_owned")
                .OldAnnotation("Npgsql:Enum:club_privacy", "approval_required,open")
                .OldAnnotation("Npgsql:Enum:club_role", "admin,member")
                .OldAnnotation("Npgsql:Enum:consent_method", "registration,settings")
                .OldAnnotation("Npgsql:Enum:device_platform", "android,ios")
                .OldAnnotation("Npgsql:Enum:discard_reason", "accuracy,jump,timestamp")
                .OldAnnotation("Npgsql:Enum:follow_status", "accepted,pending")
                .OldAnnotation("Npgsql:Enum:leaderboard_metric", "distance_m,xp,zones_conquered,zones_owned")
                .OldAnnotation("Npgsql:Enum:leaderboard_period", "month,week")
                .OldAnnotation("Npgsql:Enum:leaderboard_scope", "club,global,neighborhood")
                .OldAnnotation("Npgsql:Enum:legal_document_type", "privacy,terms")
                .OldAnnotation("Npgsql:Enum:login_provider", "apple,google")
                .OldAnnotation("Npgsql:Enum:member_status", "active,pending")
                .OldAnnotation("Npgsql:Enum:neighborhood_source", "manual,one,osm")
                .OldAnnotation("Npgsql:Enum:notification_type", "achievement,challenge_completed,challenge_new,club,comment,follow_request,kudos,neighborhood_ruler_gained,neighborhood_ruler_lost,new_follower,system,zone_owned,zone_stolen")
                .OldAnnotation("Npgsql:Enum:record_type", "half_marathon,km1,km10,km5,longest,marathon")
                .OldAnnotation("Npgsql:Enum:review_status", "approved,pending,rejected")
                .OldAnnotation("Npgsql:Enum:sex", "female,male,other,undisclosed")
                .OldAnnotation("Npgsql:Enum:token_type", "email_verification,password_reset")
                .OldAnnotation("Npgsql:Enum:unit_system", "imperial,metric")
                .OldAnnotation("Npgsql:Enum:user_role", "admin,moderator,runner")
                .OldAnnotation("Npgsql:Enum:user_status", "active,deleted,suspended")
                .OldAnnotation("Npgsql:Enum:visibility", "followers,private,public")
                .OldAnnotation("Npgsql:Enum:xp_reason", "achievement,adjustment,challenge,conquest,distance,ownership,steal")
                .OldAnnotation("Npgsql:Enum:zone_event_type", "defended,lost_inactivity,ownership_gained,ruler_gained,ruler_lost,stolen")
                .OldAnnotation("Npgsql:PostgresExtension:btree_gist", ",,")
                .OldAnnotation("Npgsql:PostgresExtension:citext", ",,")
                .OldAnnotation("Npgsql:PostgresExtension:pgcrypto", ",,")
                .OldAnnotation("Npgsql:PostgresExtension:postgis", ",,");

            migrationBuilder.CreateTable(
                name: "report",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false, defaultValueSql: "gen_random_uuid()"),
                    reporter_id = table.Column<Guid>(type: "uuid", nullable: false),
                    target_type = table.Column<ReportTarget>(type: "report_target", nullable: false),
                    target_id = table.Column<Guid>(type: "uuid", nullable: false),
                    reason = table.Column<ReportReason>(type: "report_reason", nullable: false),
                    details = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: true),
                    status = table.Column<ReportStatus>(type: "report_status", nullable: false),
                    resolved_by = table.Column<Guid>(type: "uuid", nullable: true),
                    resolution = table.Column<string>(type: "text", nullable: true),
                    created_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false, defaultValueSql: "now()"),
                    resolved_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_report", x => x.id);
                    table.ForeignKey(
                        name: "fk_report_app_user_reporter_id",
                        column: x => x.reporter_id,
                        principalTable: "app_user",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "fk_report_app_user_resolved_by",
                        column: x => x.resolved_by,
                        principalTable: "app_user",
                        principalColumn: "id",
                        onDelete: ReferentialAction.SetNull);
                });

            migrationBuilder.CreateIndex(
                name: "ix_report_resolved_by",
                table: "report",
                column: "resolved_by");

            migrationBuilder.CreateIndex(
                name: "ix_report_status_created_at",
                table: "report",
                columns: new[] { "status", "created_at" });

            migrationBuilder.CreateIndex(
                name: "uk_report_reporter_id_target",
                table: "report",
                columns: new[] { "reporter_id", "target_type", "target_id" },
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "report");

            migrationBuilder.AlterDatabase()
                .Annotation("Npgsql:Enum:achievement_category", "consistency,distance,social,special,territory")
                .Annotation("Npgsql:Enum:activity_status", "failed,in_review,pending,processed,processing,rejected")
                .Annotation("Npgsql:Enum:activity_type", "jog,run,walk")
                .Annotation("Npgsql:Enum:challenge_metric", "activities,distance_m,zones_conquered,zones_owned")
                .Annotation("Npgsql:Enum:club_privacy", "approval_required,open")
                .Annotation("Npgsql:Enum:club_role", "admin,member")
                .Annotation("Npgsql:Enum:consent_method", "registration,settings")
                .Annotation("Npgsql:Enum:device_platform", "android,ios")
                .Annotation("Npgsql:Enum:discard_reason", "accuracy,jump,timestamp")
                .Annotation("Npgsql:Enum:follow_status", "accepted,pending")
                .Annotation("Npgsql:Enum:leaderboard_metric", "distance_m,xp,zones_conquered,zones_owned")
                .Annotation("Npgsql:Enum:leaderboard_period", "month,week")
                .Annotation("Npgsql:Enum:leaderboard_scope", "club,global,neighborhood")
                .Annotation("Npgsql:Enum:legal_document_type", "privacy,terms")
                .Annotation("Npgsql:Enum:login_provider", "apple,google")
                .Annotation("Npgsql:Enum:member_status", "active,pending")
                .Annotation("Npgsql:Enum:neighborhood_source", "manual,one,osm")
                .Annotation("Npgsql:Enum:notification_type", "achievement,challenge_completed,challenge_new,club,comment,follow_request,kudos,neighborhood_ruler_gained,neighborhood_ruler_lost,new_follower,system,zone_owned,zone_stolen")
                .Annotation("Npgsql:Enum:record_type", "half_marathon,km1,km10,km5,longest,marathon")
                .Annotation("Npgsql:Enum:review_status", "approved,pending,rejected")
                .Annotation("Npgsql:Enum:sex", "female,male,other,undisclosed")
                .Annotation("Npgsql:Enum:token_type", "email_verification,password_reset")
                .Annotation("Npgsql:Enum:unit_system", "imperial,metric")
                .Annotation("Npgsql:Enum:user_role", "admin,moderator,runner")
                .Annotation("Npgsql:Enum:user_status", "active,deleted,suspended")
                .Annotation("Npgsql:Enum:visibility", "followers,private,public")
                .Annotation("Npgsql:Enum:xp_reason", "achievement,adjustment,challenge,conquest,distance,ownership,steal")
                .Annotation("Npgsql:Enum:zone_event_type", "defended,lost_inactivity,ownership_gained,ruler_gained,ruler_lost,stolen")
                .Annotation("Npgsql:PostgresExtension:btree_gist", ",,")
                .Annotation("Npgsql:PostgresExtension:citext", ",,")
                .Annotation("Npgsql:PostgresExtension:pgcrypto", ",,")
                .Annotation("Npgsql:PostgresExtension:postgis", ",,")
                .OldAnnotation("Npgsql:Enum:achievement_category", "consistency,distance,social,special,territory")
                .OldAnnotation("Npgsql:Enum:activity_status", "failed,in_review,pending,processed,processing,rejected")
                .OldAnnotation("Npgsql:Enum:activity_type", "jog,run,walk")
                .OldAnnotation("Npgsql:Enum:challenge_metric", "activities,distance_m,zones_conquered,zones_owned")
                .OldAnnotation("Npgsql:Enum:club_privacy", "approval_required,open")
                .OldAnnotation("Npgsql:Enum:club_role", "admin,member")
                .OldAnnotation("Npgsql:Enum:consent_method", "registration,settings")
                .OldAnnotation("Npgsql:Enum:device_platform", "android,ios")
                .OldAnnotation("Npgsql:Enum:discard_reason", "accuracy,jump,timestamp")
                .OldAnnotation("Npgsql:Enum:follow_status", "accepted,pending")
                .OldAnnotation("Npgsql:Enum:leaderboard_metric", "distance_m,xp,zones_conquered,zones_owned")
                .OldAnnotation("Npgsql:Enum:leaderboard_period", "month,week")
                .OldAnnotation("Npgsql:Enum:leaderboard_scope", "club,global,neighborhood")
                .OldAnnotation("Npgsql:Enum:legal_document_type", "privacy,terms")
                .OldAnnotation("Npgsql:Enum:login_provider", "apple,google")
                .OldAnnotation("Npgsql:Enum:member_status", "active,pending")
                .OldAnnotation("Npgsql:Enum:neighborhood_source", "manual,one,osm")
                .OldAnnotation("Npgsql:Enum:notification_type", "achievement,challenge_completed,challenge_new,club,comment,follow_request,kudos,neighborhood_ruler_gained,neighborhood_ruler_lost,new_follower,system,zone_owned,zone_stolen")
                .OldAnnotation("Npgsql:Enum:record_type", "half_marathon,km1,km10,km5,longest,marathon")
                .OldAnnotation("Npgsql:Enum:report_reason", "cheating,harassment,inappropriate,other,spam")
                .OldAnnotation("Npgsql:Enum:report_status", "dismissed,in_review,open,resolved")
                .OldAnnotation("Npgsql:Enum:report_target", "activity,club,comment,user")
                .OldAnnotation("Npgsql:Enum:review_status", "approved,pending,rejected")
                .OldAnnotation("Npgsql:Enum:sex", "female,male,other,undisclosed")
                .OldAnnotation("Npgsql:Enum:token_type", "email_verification,password_reset")
                .OldAnnotation("Npgsql:Enum:unit_system", "imperial,metric")
                .OldAnnotation("Npgsql:Enum:user_role", "admin,moderator,runner")
                .OldAnnotation("Npgsql:Enum:user_status", "active,deleted,suspended")
                .OldAnnotation("Npgsql:Enum:visibility", "followers,private,public")
                .OldAnnotation("Npgsql:Enum:xp_reason", "achievement,adjustment,challenge,conquest,distance,ownership,steal")
                .OldAnnotation("Npgsql:Enum:zone_event_type", "defended,lost_inactivity,ownership_gained,ruler_gained,ruler_lost,stolen")
                .OldAnnotation("Npgsql:PostgresExtension:btree_gist", ",,")
                .OldAnnotation("Npgsql:PostgresExtension:citext", ",,")
                .OldAnnotation("Npgsql:PostgresExtension:pgcrypto", ",,")
                .OldAnnotation("Npgsql:PostgresExtension:postgis", ",,");
        }
    }
}
