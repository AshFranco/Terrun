using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Terrun.Domain.Progression;

#nullable disable

#pragma warning disable CA1814 // Prefer jagged arrays over multidimensional

namespace Terrun.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddAchievementsAndChallenges : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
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
                .OldAnnotation("Npgsql:Enum:activity_status", "failed,in_review,pending,processed,processing,rejected")
                .OldAnnotation("Npgsql:Enum:activity_type", "jog,run,walk")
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

            migrationBuilder.CreateTable(
                name: "achievement",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false, defaultValueSql: "gen_random_uuid()"),
                    code = table.Column<string>(type: "character varying(40)", maxLength: 40, nullable: false),
                    name = table.Column<string>(type: "character varying(60)", maxLength: 60, nullable: false),
                    description = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    icon = table.Column<string>(type: "text", nullable: false),
                    category = table.Column<AchievementCategory>(type: "achievement_category", nullable: false),
                    rule = table.Column<string>(type: "jsonb", nullable: false),
                    xp = table.Column<int>(type: "integer", nullable: false),
                    is_active = table.Column<bool>(type: "boolean", nullable: false, defaultValue: true),
                    sort_order = table.Column<short>(type: "smallint", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_achievement", x => x.id);
                    table.CheckConstraint("ck_achievement_xp", "xp >= 0");
                });

            migrationBuilder.CreateTable(
                name: "challenge",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false, defaultValueSql: "gen_random_uuid()"),
                    title = table.Column<string>(type: "character varying(80)", maxLength: 80, nullable: false),
                    description = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: false),
                    metric = table.Column<ChallengeMetric>(type: "challenge_metric", nullable: false),
                    goal = table.Column<decimal>(type: "numeric(12,2)", precision: 12, scale: 2, nullable: false),
                    starts_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    ends_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    xp = table.Column<int>(type: "integer", nullable: false),
                    club_id = table.Column<Guid>(type: "uuid", nullable: true),
                    created_by = table.Column<Guid>(type: "uuid", nullable: true),
                    is_active = table.Column<bool>(type: "boolean", nullable: false, defaultValue: true),
                    recurrence_days = table.Column<short>(type: "smallint", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_challenge", x => x.id);
                    table.CheckConstraint("ck_challenge_ends_after_starts", "ends_at > starts_at");
                    table.CheckConstraint("ck_challenge_goal", "goal > 0");
                    table.CheckConstraint("ck_challenge_recurrence_days", "recurrence_days IS NULL OR recurrence_days > 0");
                    table.ForeignKey(
                        name: "fk_challenge_app_user_created_by",
                        column: x => x.created_by,
                        principalTable: "app_user",
                        principalColumn: "id",
                        onDelete: ReferentialAction.SetNull);
                });

            migrationBuilder.CreateTable(
                name: "user_achievement",
                columns: table => new
                {
                    user_id = table.Column<Guid>(type: "uuid", nullable: false),
                    achievement_id = table.Column<Guid>(type: "uuid", nullable: false),
                    earned_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    activity_id = table.Column<Guid>(type: "uuid", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_user_achievement", x => new { x.user_id, x.achievement_id });
                    table.ForeignKey(
                        name: "fk_user_achievement_achievement_achievement_id",
                        column: x => x.achievement_id,
                        principalTable: "achievement",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "fk_user_achievement_activity_activity_id",
                        column: x => x.activity_id,
                        principalTable: "activity",
                        principalColumn: "id",
                        onDelete: ReferentialAction.SetNull);
                    table.ForeignKey(
                        name: "fk_user_achievement_app_user_user_id",
                        column: x => x.user_id,
                        principalTable: "app_user",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "challenge_participant",
                columns: table => new
                {
                    challenge_id = table.Column<Guid>(type: "uuid", nullable: false),
                    user_id = table.Column<Guid>(type: "uuid", nullable: false),
                    progress = table.Column<decimal>(type: "numeric(12,2)", precision: 12, scale: 2, nullable: false, defaultValue: 0m),
                    joined_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    completed_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_challenge_participant", x => new { x.challenge_id, x.user_id });
                    table.ForeignKey(
                        name: "fk_challenge_participant_app_user_user_id",
                        column: x => x.user_id,
                        principalTable: "app_user",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "fk_challenge_participant_challenge_challenge_id",
                        column: x => x.challenge_id,
                        principalTable: "challenge",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.InsertData(
                table: "achievement",
                columns: new[] { "id", "category", "code", "description", "icon", "is_active", "name", "rule", "sort_order", "xp" },
                values: new object[,]
                {
                    { new Guid("7e70a000-0000-4000-8000-000000000001"), AchievementCategory.Consistency, "first_footprint", "Completaste tu primera actividad en Terrun. Toda ruta empieza aquí.", "footsteps-outline", true, "Primera huella", "{\"metric\":\"total_activities\",\"threshold\":1}", (short)1, 50 },
                    { new Guid("7e70a000-0000-4000-8000-000000000002"), AchievementCategory.Consistency, "steady_pulse", "Cinco salidas registradas: ya estás construyendo tu propio ritmo.", "pulse-outline", true, "Pulso constante", "{\"metric\":\"total_activities\",\"threshold\":5}", (short)2, 100 },
                    { new Guid("7e70a000-0000-4000-8000-000000000003"), AchievementCategory.Consistency, "unstoppable_habit", "Quince actividades completadas. Moverte ya es parte de tu semana.", "repeat-outline", true, "Hábito en marcha", "{\"metric\":\"total_activities\",\"threshold\":15}", (short)3, 200 },
                    { new Guid("7e70a000-0000-4000-8000-000000000004"), AchievementCategory.Consistency, "two_week_spark", "Dos semanas seguidas saliendo al menos una vez. Tu constancia se nota.", "flame-outline", true, "Doble semana activa", "{\"metric\":\"streak_weeks\",\"threshold\":2}", (short)4, 100 },
                    { new Guid("7e70a000-0000-4000-8000-000000000005"), AchievementCategory.Consistency, "golden_month", "Cuatro semanas consecutivas en movimiento, a tu ritmo y sin rendirte.", "calendar-outline", true, "Mes de oro", "{\"metric\":\"streak_weeks\",\"threshold\":4}", (short)5, 250 },
                    { new Guid("7e70a000-0000-4000-8000-000000000006"), AchievementCategory.Territory, "first_territory", "Conquistaste tu primera zona (5 de 7 sub-celdas). Ya dejaste marca en el mapa.", "flag-outline", true, "Bandera plantada", "{\"metric\":\"zones_conquered\",\"threshold\":1}", (short)6, 50 },
                    { new Guid("7e70a000-0000-4000-8000-000000000007"), AchievementCategory.Territory, "neighborhood_trail", "Cinco zonas conquistadas: empiezas a conocer cada esquina de tu sector.", "map-outline", true, "Rutas del barrio", "{\"metric\":\"zones_conquered\",\"threshold\":5}", (short)7, 150 },
                    { new Guid("7e70a000-0000-4000-8000-000000000008"), AchievementCategory.Territory, "urban_compass", "Quince zonas en tu historial. Ninguna calle te detiene.", "compass-outline", true, "Brújula urbana", "{\"metric\":\"zones_conquered\",\"threshold\":15}", (short)8, 300 },
                    { new Guid("7e70a000-0000-4000-8000-000000000009"), AchievementCategory.Territory, "city_atlas", "Treinta zonas conquistadas: convertiste la ciudad en tu propio tablero.", "globe-outline", true, "Atlas viviente", "{\"metric\":\"zones_conquered\",\"threshold\":30}", (short)9, 500 },
                    { new Guid("7e70a000-0000-4000-8000-000000000010"), AchievementCategory.Territory, "home_turf", "Tomaste el dominio activo de tu primera zona en los últimos 30 días.", "shield-outline", true, "Cancha propia", "{\"metric\":\"zones_owned\",\"threshold\":1}", (short)10, 75 },
                    { new Guid("7e70a000-0000-4000-8000-000000000011"), AchievementCategory.Territory, "sector_bastion", "Dominas cinco zonas a la vez. Tu presencia manda en el mapa.", "shield-checkmark-outline", true, "Bastión del sector", "{\"metric\":\"zones_owned\",\"threshold\":5}", (short)11, 200 },
                    { new Guid("7e70a000-0000-4000-8000-000000000012"), AchievementCategory.Territory, "territory_shift", "Superaste la marca reciente de otra persona y tomaste el dominio de su zona.", "swap-horizontal-outline", true, "Cambio de mando", "{\"metric\":\"total_steals\",\"threshold\":1}", (short)12, 75 },
                    { new Guid("7e70a000-0000-4000-8000-000000000013"), AchievementCategory.Territory, "bold_challenger", "Cinco dominios disputados y ganados con esfuerzo propio en la calle.", "trophy-outline", true, "Espíritu retador", "{\"metric\":\"total_steals\",\"threshold\":5}", (short)13, 200 },
                    { new Guid("7e70a000-0000-4000-8000-000000000014"), AchievementCategory.Distance, "five_k_milestone", "Recorriste 5 km en una sola salida, a tu propio paso.", "ribbon-outline", true, "Meta 5K", "{\"metric\":\"activity_distance_m\",\"threshold\":5000}", (short)14, 100 },
                    { new Guid("7e70a000-0000-4000-8000-000000000015"), AchievementCategory.Distance, "ten_k_milestone", "Alcanzaste los 10 km en una misma actividad. Gran resistencia.", "medal-outline", true, "Horizonte 10K", "{\"metric\":\"activity_distance_m\",\"threshold\":10000}", (short)15, 200 },
                    { new Guid("7e70a000-0000-4000-8000-000000000016"), AchievementCategory.Distance, "half_marathon_feat", "Completaste la distancia de medio maratón (21,1 km) en una sola jornada.", "star-outline", true, "Espíritu 21K", "{\"metric\":\"activity_distance_m\",\"threshold\":21097}", (short)16, 400 },
                    { new Guid("7e70a000-0000-4000-8000-000000000017"), AchievementCategory.Distance, "distance_25k", "Sumaste 25 km acumulados explorando tus calles.", "trail-sign-outline", true, "Veinticinco en ruta", "{\"metric\":\"total_distance_m\",\"threshold\":25000}", (short)17, 150 },
                    { new Guid("7e70a000-0000-4000-8000-000000000018"), AchievementCategory.Distance, "distance_100k", "¡100 km acumulados en Terrun! Cada kilómetro cuenta en tu historia.", "diamond-outline", true, "Centenario urbano", "{\"metric\":\"total_distance_m\",\"threshold\":100000}", (short)18, 350 },
                    { new Guid("7e70a000-0000-4000-8000-000000000019"), AchievementCategory.Special, "dawn_patrol", "Saliste antes de las 7:00 a. m. mientras la ciudad apenas despertaba.", "sunny-outline", true, "Al alba", "{\"metric\":\"started_before_hour\",\"threshold\":7}", (short)19, 100 },
                    { new Guid("7e70a000-0000-4000-8000-000000000020"), AchievementCategory.Special, "rising_legend", "Alcanzaste el nivel 5 sumando constancia, distancia y territorio.", "trending-up-outline", true, "Ascenso nivel 5", "{\"metric\":\"level\",\"threshold\":5}", (short)20, 200 }
                });

            migrationBuilder.InsertData(
                table: "challenge",
                columns: new[] { "id", "club_id", "created_by", "description", "ends_at", "goal", "is_active", "metric", "recurrence_days", "starts_at", "title", "xp" },
                values: new object[,]
                {
                    { new Guid("7e70a000-0000-4000-8000-100000000001"), null, null, "Registra 4 actividades válidas caminando, trotando o corriendo en 2 semanas. Sin importar la velocidad, lo que cuenta es salir.", new DateTimeOffset(new DateTime(2026, 12, 15, 0, 0, 0, 0, DateTimeKind.Unspecified), new TimeSpan(0, -4, 0, 0, 0)), 4.00m, true, ChallengeMetric.Activities, (short)14, new DateTimeOffset(new DateTime(2026, 12, 1, 0, 0, 0, 0, DateTimeKind.Unspecified), new TimeSpan(0, -4, 0, 0, 0)), "Desafío de Arranque: 4 salidas a tu ritmo", 200 },
                    { new Guid("7e70a000-0000-4000-8000-100000000002"), null, null, "Descubre calles nuevas y conquista 5 zonas completas (5 de 7 sub-celdas) durante el mes.", new DateTimeOffset(new DateTime(2026, 12, 31, 0, 0, 0, 0, DateTimeKind.Unspecified), new TimeSpan(0, -4, 0, 0, 0)), 5.00m, true, ChallengeMetric.ZonesConquered, (short)30, new DateTimeOffset(new DateTime(2026, 12, 1, 0, 0, 0, 0, DateTimeKind.Unspecified), new TimeSpan(0, -4, 0, 0, 0)), "Exploración de Barrio: 5 zonas nuevas", 300 },
                    { new Guid("7e70a000-0000-4000-8000-100000000003"), null, null, "Acumula 25 km en un mes sumando todas tus salidas. Ideal para construir fondo y constancia.", new DateTimeOffset(new DateTime(2026, 12, 31, 0, 0, 0, 0, DateTimeKind.Unspecified), new TimeSpan(0, -4, 0, 0, 0)), 25000.00m, true, ChallengeMetric.DistanceM, (short)30, new DateTimeOffset(new DateTime(2026, 12, 1, 0, 0, 0, 0, DateTimeKind.Unspecified), new TimeSpan(0, -4, 0, 0, 0)), "Travesía Urbana: 25 km acumulados", 350 }
                });

            migrationBuilder.CreateIndex(
                name: "ix_achievement_code",
                table: "achievement",
                column: "code",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "ix_challenge_created_by",
                table: "challenge",
                column: "created_by");

            migrationBuilder.CreateIndex(
                name: "ix_challenge_is_active_ends_at",
                table: "challenge",
                columns: new[] { "is_active", "ends_at" });

            migrationBuilder.CreateIndex(
                name: "ix_challenge_participant_challenge_id_progress",
                table: "challenge_participant",
                columns: new[] { "challenge_id", "progress" },
                descending: new[] { false, true });

            migrationBuilder.CreateIndex(
                name: "ix_challenge_participant_user_id",
                table: "challenge_participant",
                column: "user_id");

            migrationBuilder.CreateIndex(
                name: "ix_user_achievement_achievement_id",
                table: "user_achievement",
                column: "achievement_id");

            migrationBuilder.CreateIndex(
                name: "ix_user_achievement_activity_id",
                table: "user_achievement",
                column: "activity_id");

            migrationBuilder.CreateIndex(
                name: "ix_user_achievement_earned_at",
                table: "user_achievement",
                column: "earned_at",
                descending: new bool[0]);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "challenge_participant");

            migrationBuilder.DropTable(
                name: "user_achievement");

            migrationBuilder.DropTable(
                name: "challenge");

            migrationBuilder.DropTable(
                name: "achievement");

            migrationBuilder.AlterDatabase()
                .Annotation("Npgsql:Enum:activity_status", "failed,in_review,pending,processed,processing,rejected")
                .Annotation("Npgsql:Enum:activity_type", "jog,run,walk")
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
