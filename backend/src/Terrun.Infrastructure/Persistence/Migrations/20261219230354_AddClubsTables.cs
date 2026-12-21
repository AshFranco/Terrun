using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Terrun.Domain.Clubs;

#nullable disable

namespace Terrun.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddClubsTables : Migration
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
                .Annotation("Npgsql:Enum:leaderboard_metric", "distance_m,xp,zones_conquered,zones_owned")
                .Annotation("Npgsql:Enum:leaderboard_period", "month,week")
                .Annotation("Npgsql:Enum:leaderboard_scope", "global,neighborhood")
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
                .OldAnnotation("Npgsql:Enum:consent_method", "registration,settings")
                .OldAnnotation("Npgsql:Enum:device_platform", "android,ios")
                .OldAnnotation("Npgsql:Enum:discard_reason", "accuracy,jump,timestamp")
                .OldAnnotation("Npgsql:Enum:leaderboard_metric", "distance_m,xp,zones_conquered,zones_owned")
                .OldAnnotation("Npgsql:Enum:leaderboard_period", "month,week")
                .OldAnnotation("Npgsql:Enum:leaderboard_scope", "global,neighborhood")
                .OldAnnotation("Npgsql:Enum:legal_document_type", "privacy,terms")
                .OldAnnotation("Npgsql:Enum:login_provider", "apple,google")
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
                name: "club",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false, defaultValueSql: "gen_random_uuid()"),
                    name = table.Column<string>(type: "character varying(60)", maxLength: 60, nullable: false),
                    slug = table.Column<string>(type: "citext", maxLength: 80, nullable: false),
                    invite_code = table.Column<string>(type: "citext", maxLength: 16, nullable: false),
                    description = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: true),
                    city = table.Column<string>(type: "character varying(80)", maxLength: 80, nullable: true),
                    photo_url = table.Column<string>(type: "text", nullable: true),
                    privacy = table.Column<ClubPrivacy>(type: "club_privacy", nullable: false, defaultValue: ClubPrivacy.Open),
                    creator_id = table.Column<Guid>(type: "uuid", nullable: false),
                    member_count = table.Column<int>(type: "integer", nullable: false, defaultValue: 1),
                    created_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false, defaultValueSql: "now()"),
                    updated_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false, defaultValueSql: "now()")
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_club", x => x.id);
                    table.CheckConstraint("ck_club_member_count", "member_count >= 0");
                    table.ForeignKey(
                        name: "fk_club_app_user_creator_id",
                        column: x => x.creator_id,
                        principalTable: "app_user",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "club_member",
                columns: table => new
                {
                    club_id = table.Column<Guid>(type: "uuid", nullable: false),
                    user_id = table.Column<Guid>(type: "uuid", nullable: false),
                    role = table.Column<ClubRole>(type: "club_role", nullable: false, defaultValue: ClubRole.Member),
                    status = table.Column<ClubMemberStatus>(type: "member_status", nullable: false, defaultValue: ClubMemberStatus.Active),
                    joined_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false, defaultValueSql: "now()")
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_club_member", x => new { x.club_id, x.user_id });
                    table.ForeignKey(
                        name: "fk_club_member_app_user_user_id",
                        column: x => x.user_id,
                        principalTable: "app_user",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "fk_club_member_club_club_id",
                        column: x => x.club_id,
                        principalTable: "club",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "ix_club_city",
                table: "club",
                column: "city");

            migrationBuilder.CreateIndex(
                name: "ix_club_creator_id",
                table: "club",
                column: "creator_id");

            migrationBuilder.CreateIndex(
                name: "uk_club_invite_code",
                table: "club",
                column: "invite_code",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "uk_club_slug",
                table: "club",
                column: "slug",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "ix_club_member_user_id_status",
                table: "club_member",
                columns: new[] { "user_id", "status" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "club_member");

            migrationBuilder.DropTable(
                name: "club");

            migrationBuilder.AlterDatabase()
                .Annotation("Npgsql:Enum:achievement_category", "consistency,distance,social,special,territory")
                .Annotation("Npgsql:Enum:activity_status", "failed,in_review,pending,processed,processing,rejected")
                .Annotation("Npgsql:Enum:activity_type", "jog,run,walk")
                .Annotation("Npgsql:Enum:challenge_metric", "activities,distance_m,zones_conquered,zones_owned")
                .Annotation("Npgsql:Enum:consent_method", "registration,settings")
                .Annotation("Npgsql:Enum:device_platform", "android,ios")
                .Annotation("Npgsql:Enum:discard_reason", "accuracy,jump,timestamp")
                .Annotation("Npgsql:Enum:leaderboard_metric", "distance_m,xp,zones_conquered,zones_owned")
                .Annotation("Npgsql:Enum:leaderboard_period", "month,week")
                .Annotation("Npgsql:Enum:leaderboard_scope", "global,neighborhood")
                .Annotation("Npgsql:Enum:legal_document_type", "privacy,terms")
                .Annotation("Npgsql:Enum:login_provider", "apple,google")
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
                .OldAnnotation("Npgsql:Enum:leaderboard_metric", "distance_m,xp,zones_conquered,zones_owned")
                .OldAnnotation("Npgsql:Enum:leaderboard_period", "month,week")
                .OldAnnotation("Npgsql:Enum:leaderboard_scope", "global,neighborhood")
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
        }
    }
}
