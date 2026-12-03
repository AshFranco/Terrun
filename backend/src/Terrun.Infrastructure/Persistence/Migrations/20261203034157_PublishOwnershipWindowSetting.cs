using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Terrun.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class PublishOwnershipWindowSetting : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.UpdateData(
                table: "system_setting",
                keyColumn: "key",
                keyValue: "territory.ownership_window_days",
                columns: new[] { "is_public", "updated_at" },
                values: new object[] { true, new DateTimeOffset(new DateTime(2026, 12, 2, 0, 0, 0, 0, DateTimeKind.Unspecified), new TimeSpan(0, 0, 0, 0, 0)) });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.UpdateData(
                table: "system_setting",
                keyColumn: "key",
                keyValue: "territory.ownership_window_days",
                columns: new[] { "is_public", "updated_at" },
                values: new object[] { false, new DateTimeOffset(new DateTime(2026, 11, 15, 0, 0, 0, 0, DateTimeKind.Unspecified), new TimeSpan(0, 0, 0, 0, 0)) });
        }
    }
}
