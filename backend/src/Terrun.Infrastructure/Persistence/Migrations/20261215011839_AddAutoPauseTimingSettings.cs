using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

#pragma warning disable CA1814 // Prefer jagged arrays over multidimensional

namespace Terrun.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddAutoPauseTimingSettings : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.InsertData(
                table: "system_setting",
                columns: new[] { "key", "description", "is_public", "updated_at", "updated_by", "value" },
                values: new object[,]
                {
                    { "activity.auto_pause_delay_s", "Time below activity.auto_pause_speed_mps before the app pauses, in seconds", true, new DateTimeOffset(new DateTime(2026, 12, 14, 0, 0, 0, 0, DateTimeKind.Unspecified), new TimeSpan(0, 0, 0, 0, 0)), null, "10" },
                    { "activity.auto_resume_speed_mps", "Speed above which the app resumes an auto-paused activity, in m/s", true, new DateTimeOffset(new DateTime(2026, 12, 14, 0, 0, 0, 0, DateTimeKind.Unspecified), new TimeSpan(0, 0, 0, 0, 0)), null, "1.0" }
                });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DeleteData(
                table: "system_setting",
                keyColumn: "key",
                keyValue: "activity.auto_pause_delay_s");

            migrationBuilder.DeleteData(
                table: "system_setting",
                keyColumn: "key",
                keyValue: "activity.auto_resume_speed_mps");
        }
    }
}
