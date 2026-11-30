using System;
using Microsoft.EntityFrameworkCore.Migrations;
using NetTopologySuite.Geometries;
using Npgsql.EntityFrameworkCore.PostgreSQL.Metadata;

#nullable disable

namespace Terrun.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddTerritoryConquestTables : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "zone",
                columns: table => new
                {
                    h3 = table.Column<long>(type: "bigint", nullable: false),
                    polygon = table.Column<Polygon>(type: "geography (polygon, 4326)", nullable: false),
                    center = table.Column<Point>(type: "geography (point, 4326)", nullable: false),
                    city = table.Column<string>(type: "character varying(80)", maxLength: 80, nullable: true),
                    country = table.Column<string>(type: "character(2)", fixedLength: true, maxLength: 2, nullable: true),
                    total_conquerors = table.Column<int>(type: "integer", nullable: false, defaultValue: 0),
                    created_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false, defaultValueSql: "now()")
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_zone", x => x.h3);
                    table.CheckConstraint("ck_zone_total_conquerors", "total_conquerors >= 0");
                });

            migrationBuilder.CreateTable(
                name: "cell_visit",
                columns: table => new
                {
                    id = table.Column<long>(type: "bigint", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityAlwaysColumn),
                    user_id = table.Column<Guid>(type: "uuid", nullable: false),
                    activity_id = table.Column<Guid>(type: "uuid", nullable: false),
                    zone_h3 = table.Column<long>(type: "bigint", nullable: false),
                    cell_h3 = table.Column<long>(type: "bigint", nullable: false),
                    position = table.Column<short>(type: "smallint", nullable: false),
                    visit_date = table.Column<DateOnly>(type: "date", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_cell_visit", x => x.id);
                    table.CheckConstraint("ck_cell_visit_position", "position BETWEEN 0 AND 6");
                    table.ForeignKey(
                        name: "fk_cell_visit_activity_activity_id",
                        column: x => x.activity_id,
                        principalTable: "activity",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "fk_cell_visit_app_user_user_id",
                        column: x => x.user_id,
                        principalTable: "app_user",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "fk_cell_visit_zone_zone_h3",
                        column: x => x.zone_h3,
                        principalTable: "zone",
                        principalColumn: "h3",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "conquest",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false, defaultValueSql: "gen_random_uuid()"),
                    user_id = table.Column<Guid>(type: "uuid", nullable: false),
                    zone_h3 = table.Column<long>(type: "bigint", nullable: false),
                    activity_id = table.Column<Guid>(type: "uuid", nullable: true),
                    conquered_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_conquest", x => x.id);
                    table.ForeignKey(
                        name: "fk_conquest_activity_activity_id",
                        column: x => x.activity_id,
                        principalTable: "activity",
                        principalColumn: "id",
                        onDelete: ReferentialAction.SetNull);
                    table.ForeignKey(
                        name: "fk_conquest_app_user_user_id",
                        column: x => x.user_id,
                        principalTable: "app_user",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "fk_conquest_zone_zone_h3",
                        column: x => x.zone_h3,
                        principalTable: "zone",
                        principalColumn: "h3",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "zone_progress",
                columns: table => new
                {
                    user_id = table.Column<Guid>(type: "uuid", nullable: false),
                    zone_h3 = table.Column<long>(type: "bigint", nullable: false),
                    cell_mask = table.Column<short>(type: "smallint", nullable: false),
                    visited_cells = table.Column<short>(type: "smallint", nullable: false, computedColumnSql: "bit_count(cell_mask::integer::bit(7))::smallint", stored: true),
                    first_visit_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    last_visit_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_zone_progress", x => new { x.user_id, x.zone_h3 });
                    table.CheckConstraint("ck_zone_progress_cell_mask", "cell_mask BETWEEN 0 AND 127");
                    table.ForeignKey(
                        name: "fk_zone_progress_app_user_user_id",
                        column: x => x.user_id,
                        principalTable: "app_user",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "fk_zone_progress_zone_zone_h3",
                        column: x => x.zone_h3,
                        principalTable: "zone",
                        principalColumn: "h3",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "ix_cell_visit_user_id_zone_h3",
                table: "cell_visit",
                columns: new[] { "user_id", "zone_h3" });

            migrationBuilder.CreateIndex(
                name: "ix_cell_visit_zone_h3_visit_date",
                table: "cell_visit",
                columns: new[] { "zone_h3", "visit_date" });

            migrationBuilder.CreateIndex(
                name: "uk_cell_visit_activity_id_cell_h3",
                table: "cell_visit",
                columns: new[] { "activity_id", "cell_h3" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "ix_conquest_activity_id",
                table: "conquest",
                column: "activity_id");

            migrationBuilder.CreateIndex(
                name: "ix_conquest_user_id_conquered_at",
                table: "conquest",
                columns: new[] { "user_id", "conquered_at" },
                descending: new[] { false, true });

            migrationBuilder.CreateIndex(
                name: "ix_conquest_zone_h3",
                table: "conquest",
                column: "zone_h3");

            migrationBuilder.CreateIndex(
                name: "uk_conquest_user_id_zone_h3",
                table: "conquest",
                columns: new[] { "user_id", "zone_h3" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "ix_zone_polygon",
                table: "zone",
                column: "polygon")
                .Annotation("Npgsql:IndexMethod", "gist");

            migrationBuilder.CreateIndex(
                name: "ix_zone_progress_zone_h3",
                table: "zone_progress",
                column: "zone_h3");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "cell_visit");

            migrationBuilder.DropTable(
                name: "conquest");

            migrationBuilder.DropTable(
                name: "zone_progress");

            migrationBuilder.DropTable(
                name: "zone");
        }
    }
}
