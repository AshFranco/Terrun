using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Terrun.Domain.Identity;
using Terrun.Domain.Leaderboards;

namespace Terrun.Infrastructure.Persistence.Configurations;

// LLD §2.3 (M9, CTZ-42, D-78)
internal sealed class LeaderboardSnapshotConfiguration : IEntityTypeConfiguration<LeaderboardSnapshot>
{
    public void Configure(EntityTypeBuilder<LeaderboardSnapshot> builder)
    {
        builder.ToTable("leaderboard_snapshot");
        builder.Property(s => s.Id).UseIdentityAlwaysColumn();
        builder.Property(s => s.Value).HasPrecision(14, 2);
        builder.Property(s => s.CreatedAt).HasDefaultValueSql(ColumnDefaults.Now);

        // One row per runner and ranking; also the path of /leaderboards/history (a ranking ordered by rank). The global
        // ranking has no scope_ref, so nulls must collide too
        builder.HasIndex(s => new { s.Period, s.PeriodStart, s.Metric, s.Scope, s.ScopeRef, s.UserId })
            .IsUnique()
            .AreNullsDistinct(false)
            .HasDatabaseName("ux_leaderboard_snapshot_entry");
        builder.HasIndex(s => new { s.Period, s.PeriodStart, s.Metric, s.Scope, s.ScopeRef, s.Rank })
            .HasDatabaseName("ix_leaderboard_snapshot_ranking");

        builder.ToTable(table => table.HasCheckConstraint("ck_leaderboard_snapshot_rank", "rank > 0"));
        builder.HasOne<AppUser>().WithMany().HasForeignKey(s => s.UserId).OnDelete(DeleteBehavior.Cascade);
    }
}
