using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Terrun.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddFeedIndexes : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateIndex(
                name: "ix_zone_event_feed_occurred_at",
                table: "zone_event",
                column: "occurred_at",
                descending: new bool[0],
                filter: "type IN ('ownership_gained', 'stolen')");

            migrationBuilder.CreateIndex(
                name: "ix_conquest_conquered_at",
                table: "conquest",
                column: "conquered_at",
                descending: new bool[0]);

            migrationBuilder.CreateIndex(
                name: "ix_activity_processed_ended_at",
                table: "activity",
                column: "ended_at",
                descending: new bool[0],
                filter: "status = 'processed'");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "ix_zone_event_feed_occurred_at",
                table: "zone_event");

            migrationBuilder.DropIndex(
                name: "ix_conquest_conquered_at",
                table: "conquest");

            migrationBuilder.DropIndex(
                name: "ix_activity_processed_ended_at",
                table: "activity");
        }
    }
}
