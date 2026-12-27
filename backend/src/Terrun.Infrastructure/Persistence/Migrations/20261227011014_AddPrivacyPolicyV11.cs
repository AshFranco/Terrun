using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Terrun.Domain.Identity;

#nullable disable

namespace Terrun.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddPrivacyPolicyV11 : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.InsertData(
                table: "legal_document",
                columns: new[] { "id", "effective_from", "type", "url", "version" },
                values: new object[] { new Guid("6f1c2d0e-7a4b-4c5d-9e8f-0a1b2c3d4e03"), new DateTimeOffset(new DateTime(2026, 12, 28, 0, 0, 0, 0, DateTimeKind.Unspecified), new TimeSpan(0, 0, 0, 0, 0)), LegalDocumentType.Privacy, "https://github.com/AshFranco/Terrun/blob/HEAD/docs/producto/legal/privacidad-v1.1.md", "1.1" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DeleteData(
                table: "legal_document",
                keyColumn: "id",
                keyValue: new Guid("6f1c2d0e-7a4b-4c5d-9e8f-0a1b2c3d4e03"));
        }
    }
}
