using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace SecretSanta.Api.Data.Migrations
{
    /// <inheritdoc />
    public partial class InitialSchema : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "Accounts",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "TEXT", nullable: false),
                    Login = table.Column<string>(type: "TEXT", nullable: false),
                    NormalizedLogin = table.Column<string>(type: "TEXT", nullable: false),
                    PasswordHash = table.Column<string>(type: "TEXT", nullable: false),
                    Role = table.Column<string>(type: "TEXT", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Accounts", x => x.Id);
                    table.CheckConstraint("CK_Account_Role", "Role IN ('Admin','User')");
                });

            migrationBuilder.CreateTable(
                name: "Games",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "TEXT", nullable: false),
                    Title = table.Column<string>(type: "TEXT", maxLength: 120, nullable: false),
                    Description = table.Column<string>(type: "TEXT", nullable: false),
                    BudgetCents = table.Column<long>(type: "INTEGER", nullable: false),
                    ExchangeDate = table.Column<DateOnly>(type: "TEXT", nullable: false),
                    Status = table.Column<string>(type: "TEXT", nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "TEXT", nullable: false),
                    Version = table.Column<long>(type: "INTEGER", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Games", x => x.Id);
                    table.CheckConstraint("CK_Game_Budget", "BudgetCents > 0 AND BudgetCents <= 100000000000");
                    table.CheckConstraint("CK_Game_Status", "Status IN ('Registration','Drawn','Completed')");
                });

            migrationBuilder.CreateTable(
                name: "Participants",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "TEXT", nullable: false),
                    GameId = table.Column<Guid>(type: "TEXT", nullable: false),
                    UserAccountId = table.Column<Guid>(type: "TEXT", nullable: false),
                    DisplayName = table.Column<string>(type: "TEXT", nullable: false),
                    RecipientParticipantId = table.Column<Guid>(type: "TEXT", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Participants", x => x.Id);
                    table.UniqueConstraint("AK_Participants_Id_GameId", x => new { x.Id, x.GameId });
                    table.CheckConstraint("CK_Participant_NoSelf", "RecipientParticipantId IS NULL OR RecipientParticipantId <> Id");
                    table.ForeignKey(
                        name: "FK_Participants_Accounts_UserAccountId",
                        column: x => x.UserAccountId,
                        principalTable: "Accounts",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_Participants_Games_GameId",
                        column: x => x.GameId,
                        principalTable: "Games",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_Participants_Participants_RecipientParticipantId_GameId",
                        columns: x => new { x.RecipientParticipantId, x.GameId },
                        principalTable: "Participants",
                        principalColumns: new[] { "Id", "GameId" },
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "Wishes",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "TEXT", nullable: false),
                    ParticipantId = table.Column<Guid>(type: "TEXT", nullable: false),
                    Title = table.Column<string>(type: "TEXT", nullable: false),
                    Description = table.Column<string>(type: "TEXT", nullable: false),
                    Link = table.Column<string>(type: "TEXT", nullable: true),
                    EstimatedPriceCents = table.Column<long>(type: "INTEGER", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Wishes", x => x.Id);
                    table.CheckConstraint("CK_Wish_Price", "EstimatedPriceCents IS NULL OR (EstimatedPriceCents >= 0 AND EstimatedPriceCents <= 100000000000)");
                    table.ForeignKey(
                        name: "FK_Wishes_Participants_ParticipantId",
                        column: x => x.ParticipantId,
                        principalTable: "Participants",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_Accounts_NormalizedLogin",
                table: "Accounts",
                column: "NormalizedLogin",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_Participants_GameId_RecipientParticipantId",
                table: "Participants",
                columns: new[] { "GameId", "RecipientParticipantId" },
                unique: true,
                filter: "RecipientParticipantId IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "IX_Participants_GameId_UserAccountId",
                table: "Participants",
                columns: new[] { "GameId", "UserAccountId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_Participants_RecipientParticipantId_GameId",
                table: "Participants",
                columns: new[] { "RecipientParticipantId", "GameId" });

            migrationBuilder.CreateIndex(
                name: "IX_Participants_UserAccountId",
                table: "Participants",
                column: "UserAccountId");

            migrationBuilder.CreateIndex(
                name: "IX_Wishes_ParticipantId",
                table: "Wishes",
                column: "ParticipantId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "Wishes");

            migrationBuilder.DropTable(
                name: "Participants");

            migrationBuilder.DropTable(
                name: "Accounts");

            migrationBuilder.DropTable(
                name: "Games");
        }
    }
}
