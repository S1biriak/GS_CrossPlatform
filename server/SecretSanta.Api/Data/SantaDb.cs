using Microsoft.EntityFrameworkCore;
using SecretSanta.Api.Auth;
using SecretSanta.Api.Models;

namespace SecretSanta.Api.Data;

public sealed class SantaDb(DbContextOptions<SantaDb> options) : DbContext(options)
{
    public DbSet<Game> Games => Set<Game>();
    public DbSet<Participant> Participants => Set<Participant>();
    public DbSet<Wish> Wishes => Set<Wish>();
    public DbSet<UserAccount> Accounts => Set<UserAccount>();
    protected override void OnModelCreating(ModelBuilder b)
    {
        b.Entity<Game>(e =>
        {
            e.Property(x => x.Title).HasMaxLength(120); e.Property(x => x.Version).IsConcurrencyToken();
            e.Property(x => x.Status).HasConversion<string>();
            e.ToTable(t => { t.HasCheckConstraint("CK_Game_Budget", "BudgetCents > 0 AND BudgetCents <= 100000000000");
                t.HasCheckConstraint("CK_Game_Status", "Status IN ('Registration','Drawn','Completed')"); });
        });
        b.Entity<Participant>(e =>
        {
            e.HasAlternateKey(x => new { x.Id, x.GameId });
            e.HasIndex(x => new { x.GameId, x.UserAccountId }).IsUnique();
            e.HasIndex(x => new { x.GameId, x.RecipientParticipantId }).IsUnique().HasFilter("RecipientParticipantId IS NOT NULL");
            e.HasOne(x => x.Game).WithMany(x => x.Participants).HasForeignKey(x => x.GameId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne<UserAccount>().WithMany().HasForeignKey(x => x.UserAccountId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne<Participant>().WithMany().HasForeignKey(x => new { x.RecipientParticipantId, x.GameId })
                .HasPrincipalKey(x => new { x.Id, x.GameId }).OnDelete(DeleteBehavior.Restrict);
            e.ToTable(t => t.HasCheckConstraint("CK_Participant_NoSelf", "RecipientParticipantId IS NULL OR RecipientParticipantId <> Id"));
        });
        b.Entity<Wish>(e =>
        {
            e.HasOne(x => x.Participant).WithMany(x => x.Wishes).HasForeignKey(x => x.ParticipantId).OnDelete(DeleteBehavior.Cascade);
            e.ToTable(t => t.HasCheckConstraint("CK_Wish_Price", "EstimatedPriceCents IS NULL OR (EstimatedPriceCents >= 0 AND EstimatedPriceCents <= 100000000000)"));
        });
        b.Entity<UserAccount>(e =>
        {
            e.HasIndex(x => x.NormalizedLogin).IsUnique();
            e.ToTable(t => t.HasCheckConstraint("CK_Account_Role", "Role IN ('Admin','User')"));
        });
    }
}
