using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Terrun.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddDistanceSmoothingSetting : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.InsertData(
                table: "system_setting",
                columns: new[] { "key", "description", "updated_at", "updated_by", "value" },
                values: new object[] { "activity.distance_smoothing_m2s3", "Smoothing of the official distance (acceleration noise, in m2/s3): lower smooths more, 0 turns it off", new DateTimeOffset(new DateTime(2026, 12, 31, 0, 0, 0, 0, DateTimeKind.Unspecified), new TimeSpan(0, 0, 0, 0, 0)), null, "0.0" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DeleteData(
                table: "system_setting",
                keyColumn: "key",
                keyValue: "activity.distance_smoothing_m2s3");
        }
    }
}
