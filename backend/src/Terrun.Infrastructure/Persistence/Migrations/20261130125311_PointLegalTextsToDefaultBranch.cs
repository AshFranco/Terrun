using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Terrun.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class PointLegalTextsToDefaultBranch : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.UpdateData(
                table: "legal_document",
                keyColumn: "id",
                keyValue: new Guid("6f1c2d0e-7a4b-4c5d-9e8f-0a1b2c3d4e01"),
                column: "url",
                value: "https://github.com/AshFranco/Terrun/blob/HEAD/docs/producto/legal/terminos-v1.0.md");

            migrationBuilder.UpdateData(
                table: "legal_document",
                keyColumn: "id",
                keyValue: new Guid("6f1c2d0e-7a4b-4c5d-9e8f-0a1b2c3d4e02"),
                column: "url",
                value: "https://github.com/AshFranco/Terrun/blob/HEAD/docs/producto/legal/privacidad-v1.0.md");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.UpdateData(
                table: "legal_document",
                keyColumn: "id",
                keyValue: new Guid("6f1c2d0e-7a4b-4c5d-9e8f-0a1b2c3d4e01"),
                column: "url",
                value: "https://github.com/AshFranco/Terrun/blob/main/docs/producto/legal/terminos-v1.0.md");

            migrationBuilder.UpdateData(
                table: "legal_document",
                keyColumn: "id",
                keyValue: new Guid("6f1c2d0e-7a4b-4c5d-9e8f-0a1b2c3d4e02"),
                column: "url",
                value: "https://github.com/AshFranco/Terrun/blob/main/docs/producto/legal/privacidad-v1.0.md");
        }
    }
}
