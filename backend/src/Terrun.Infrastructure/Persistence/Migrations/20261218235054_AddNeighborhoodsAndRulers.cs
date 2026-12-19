using System;
using Microsoft.EntityFrameworkCore.Migrations;
using NetTopologySuite.Geometries;
using Terrun.Domain.Territory;

#nullable disable

namespace Terrun.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddNeighborhoodsAndRulers : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "ix_zone_event_feed_occurred_at",
                table: "zone_event");

            migrationBuilder.AlterDatabase()
                .Annotation("Npgsql:Enum:achievement_category", "consistency,distance,social,special,territory")
                .Annotation("Npgsql:Enum:activity_status", "failed,in_review,pending,processed,processing,rejected")
                .Annotation("Npgsql:Enum:activity_type", "jog,run,walk")
                .Annotation("Npgsql:Enum:challenge_metric", "activities,distance_m,zones_conquered,zones_owned")
                .Annotation("Npgsql:Enum:consent_method", "registration,settings")
                .Annotation("Npgsql:Enum:device_platform", "android,ios")
                .Annotation("Npgsql:Enum:discard_reason", "accuracy,jump,timestamp")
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
                .OldAnnotation("Npgsql:Enum:consent_method", "registration,settings")
                .OldAnnotation("Npgsql:Enum:device_platform", "android,ios")
                .OldAnnotation("Npgsql:Enum:discard_reason", "accuracy,jump,timestamp")
                .OldAnnotation("Npgsql:Enum:legal_document_type", "privacy,terms")
                .OldAnnotation("Npgsql:Enum:login_provider", "apple,google")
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

            migrationBuilder.AlterColumn<long>(
                name: "zone_h3",
                table: "zone_event",
                type: "bigint",
                nullable: true,
                oldClrType: typeof(long),
                oldType: "bigint");

            migrationBuilder.AddColumn<Guid>(
                name: "neighborhood_id",
                table: "zone_event",
                type: "uuid",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "neighborhood_id",
                table: "zone",
                type: "uuid",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "neighborhood",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false, defaultValueSql: "gen_random_uuid()"),
                    name = table.Column<string>(type: "character varying(80)", maxLength: 80, nullable: false),
                    slug = table.Column<string>(type: "citext", nullable: false),
                    city = table.Column<string>(type: "character varying(80)", maxLength: 80, nullable: false),
                    country = table.Column<string>(type: "character(2)", fixedLength: true, maxLength: 2, nullable: false),
                    boundary = table.Column<MultiPolygon>(type: "geography (multipolygon, 4326)", nullable: false),
                    source = table.Column<NeighborhoodSource>(type: "neighborhood_source", nullable: false),
                    created_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false, defaultValueSql: "now()"),
                    updated_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false, defaultValueSql: "now()")
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_neighborhood", x => x.id);
                });

            migrationBuilder.CreateTable(
                name: "neighborhood_ruler",
                columns: table => new
                {
                    neighborhood_id = table.Column<Guid>(type: "uuid", nullable: false),
                    ruler_id = table.Column<Guid>(type: "uuid", nullable: true),
                    zones_owned = table.Column<int>(type: "integer", nullable: false, defaultValue: 0),
                    ruler_since = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    recalculated_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false, defaultValueSql: "now()"),
                    version = table.Column<int>(type: "integer", nullable: false, defaultValue: 0)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_neighborhood_ruler", x => x.neighborhood_id);
                    table.CheckConstraint("ck_neighborhood_ruler_zones_owned", "zones_owned >= 0");
                    table.ForeignKey(
                        name: "fk_neighborhood_ruler_app_user_ruler_id",
                        column: x => x.ruler_id,
                        principalTable: "app_user",
                        principalColumn: "id",
                        onDelete: ReferentialAction.SetNull);
                    table.ForeignKey(
                        name: "fk_neighborhood_ruler_neighborhood_neighborhood_id",
                        column: x => x.neighborhood_id,
                        principalTable: "neighborhood",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "ix_zone_event_feed_occurred_at",
                table: "zone_event",
                column: "occurred_at",
                descending: new bool[0],
                filter: "type IN ('ownership_gained', 'stolen', 'ruler_gained')");

            migrationBuilder.CreateIndex(
                name: "ix_zone_event_neighborhood_id_occurred_at",
                table: "zone_event",
                columns: new[] { "neighborhood_id", "occurred_at" },
                descending: new[] { false, true });

            migrationBuilder.AddCheckConstraint(
                name: "ck_zone_event_subject",
                table: "zone_event",
                sql: "CASE WHEN type IN ('ruler_gained', 'ruler_lost') THEN neighborhood_id IS NOT NULL ELSE zone_h3 IS NOT NULL AND neighborhood_id IS NULL END");

            migrationBuilder.CreateIndex(
                name: "ix_zone_neighborhood_id",
                table: "zone",
                column: "neighborhood_id");

            migrationBuilder.CreateIndex(
                name: "ix_neighborhood_boundary",
                table: "neighborhood",
                column: "boundary")
                .Annotation("Npgsql:IndexMethod", "gist");

            migrationBuilder.CreateIndex(
                name: "ix_neighborhood_country_city_slug",
                table: "neighborhood",
                columns: new[] { "country", "city", "slug" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "ix_neighborhood_ruler_ruler_id",
                table: "neighborhood_ruler",
                column: "ruler_id");

            migrationBuilder.AddForeignKey(
                name: "fk_zone_neighborhood_neighborhood_id",
                table: "zone",
                column: "neighborhood_id",
                principalTable: "neighborhood",
                principalColumn: "id",
                onDelete: ReferentialAction.SetNull);

            migrationBuilder.AddForeignKey(
                name: "fk_zone_event_neighborhood_neighborhood_id",
                table: "zone_event",
                column: "neighborhood_id",
                principalTable: "neighborhood",
                principalColumn: "id",
                onDelete: ReferentialAction.Cascade);

            // CTZ-94 (CTZ-93, D-13): the 6 neighborhoods of the Distrito Nacional, copied from
            // docs/producto/barrios/barrios-santo-domingo.geojson. Fixed ids (UUID v5 of the country and slug), the same in
            // every environment
            migrationBuilder.Sql(
                """
                INSERT INTO neighborhood (id, name, slug, city, country, boundary, source) VALUES
                ('6f56133c-a569-5377-9199-c5d24b8f8ce2', 'Paraíso', 'paraiso', 'Santo Domingo', 'DO', ST_Multi(ST_SetSRID(ST_GeomFromGeoJSON('{"type":"MultiPolygon","coordinates":[[[[-69.946129,18.482124],[-69.941401,18.471884],[-69.9355,18.474879],[-69.94081,18.483911],[-69.946129,18.482124]]]]}'), 4326))::geography, 'manual'),
                ('9d777611-5701-5d25-bacc-6a6477d04b1f', 'Serrallés', 'serralles', 'Santo Domingo', 'DO', ST_Multi(ST_SetSRID(ST_GeomFromGeoJSON('{"type":"MultiPolygon","coordinates":[[[[-69.94081,18.483911],[-69.9355,18.474879],[-69.931437,18.475475],[-69.931038,18.482738],[-69.94081,18.483911]]]]}'), 4326))::geography, 'manual'),
                ('8b7e56ce-32fa-506e-a389-03ac3a5bc6a0', 'Piantini', 'piantini', 'Santo Domingo', 'DO', ST_Multi(ST_SetSRID(ST_GeomFromGeoJSON('{"type":"MultiPolygon","coordinates":[[[[-69.941401,18.471884],[-69.936188,18.462695],[-69.930224,18.46562],[-69.926779,18.467301],[-69.931437,18.475475],[-69.9355,18.474879],[-69.941401,18.471884]]]]}'), 4326))::geography, 'manual'),
                ('4d390092-37a7-5bdf-a44f-0edd5519b094', 'Naco', 'naco', 'Santo Domingo', 'DO', ST_Multi(ST_SetSRID(ST_GeomFromGeoJSON('{"type":"MultiPolygon","coordinates":[[[[-69.931038,18.482738],[-69.931437,18.475475],[-69.926779,18.467301],[-69.923555,18.468874],[-69.926809,18.475426],[-69.929025,18.482621],[-69.931038,18.482738]]]]}'), 4326))::geography, 'manual'),
                ('3017b128-a3fc-5d43-a20e-0797e74f984c', 'Evaristo Morales', 'evaristo-morales', 'Santo Domingo', 'DO', ST_Multi(ST_SetSRID(ST_GeomFromGeoJSON('{"type":"MultiPolygon","coordinates":[[[[-69.951363,18.467289],[-69.947802,18.457881],[-69.936188,18.462695],[-69.941401,18.471884],[-69.951363,18.467289]]]]}'), 4326))::geography, 'manual'),
                ('2888a914-42c0-5c7d-a21a-08fecc67181c', 'Bella Vista', 'bella-vista', 'Santo Domingo', 'DO', ST_Multi(ST_SetSRID(ST_GeomFromGeoJSON('{"type":"MultiPolygon","coordinates":[[[[-69.952703,18.451329],[-69.950292,18.446577],[-69.931579,18.45457],[-69.934699,18.460071],[-69.952703,18.451329]]]]}'), 4326))::geography, 'manual');
                """);

            // Every neighborhood has its crown row from the start; nobody holds it until the territory says so
            migrationBuilder.Sql("INSERT INTO neighborhood_ruler (neighborhood_id) SELECT id FROM neighborhood;");

            // The zones that already exist belong to the neighborhood that contains their center. The crowns follow on the
            // next change of owner in each neighborhood or the next nightly run
            migrationBuilder.Sql(
                """
                UPDATE zone z SET neighborhood_id = n.id, city = n.city, country = n.country
                FROM neighborhood n
                WHERE ST_Covers(n.boundary, z.center);
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            // The crowns have no zone of their own (zone_h3 goes back to NOT NULL)
            migrationBuilder.Sql("DELETE FROM zone_event WHERE type IN ('ruler_gained', 'ruler_lost');");

            migrationBuilder.DropForeignKey(
                name: "fk_zone_neighborhood_neighborhood_id",
                table: "zone");

            migrationBuilder.DropForeignKey(
                name: "fk_zone_event_neighborhood_neighborhood_id",
                table: "zone_event");

            migrationBuilder.DropTable(
                name: "neighborhood_ruler");

            migrationBuilder.DropTable(
                name: "neighborhood");

            migrationBuilder.DropIndex(
                name: "ix_zone_event_feed_occurred_at",
                table: "zone_event");

            migrationBuilder.DropIndex(
                name: "ix_zone_event_neighborhood_id_occurred_at",
                table: "zone_event");

            migrationBuilder.DropCheckConstraint(
                name: "ck_zone_event_subject",
                table: "zone_event");

            migrationBuilder.DropIndex(
                name: "ix_zone_neighborhood_id",
                table: "zone");

            migrationBuilder.DropColumn(
                name: "neighborhood_id",
                table: "zone_event");

            migrationBuilder.DropColumn(
                name: "neighborhood_id",
                table: "zone");

            migrationBuilder.AlterDatabase()
                .Annotation("Npgsql:Enum:achievement_category", "consistency,distance,social,special,territory")
                .Annotation("Npgsql:Enum:activity_status", "failed,in_review,pending,processed,processing,rejected")
                .Annotation("Npgsql:Enum:activity_type", "jog,run,walk")
                .Annotation("Npgsql:Enum:challenge_metric", "activities,distance_m,zones_conquered,zones_owned")
                .Annotation("Npgsql:Enum:consent_method", "registration,settings")
                .Annotation("Npgsql:Enum:device_platform", "android,ios")
                .Annotation("Npgsql:Enum:discard_reason", "accuracy,jump,timestamp")
                .Annotation("Npgsql:Enum:legal_document_type", "privacy,terms")
                .Annotation("Npgsql:Enum:login_provider", "apple,google")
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

            migrationBuilder.AlterColumn<long>(
                name: "zone_h3",
                table: "zone_event",
                type: "bigint",
                nullable: false,
                defaultValue: 0L,
                oldClrType: typeof(long),
                oldType: "bigint",
                oldNullable: true);

            migrationBuilder.CreateIndex(
                name: "ix_zone_event_feed_occurred_at",
                table: "zone_event",
                column: "occurred_at",
                descending: new bool[0],
                filter: "type IN ('ownership_gained', 'stolen')");
        }
    }
}
