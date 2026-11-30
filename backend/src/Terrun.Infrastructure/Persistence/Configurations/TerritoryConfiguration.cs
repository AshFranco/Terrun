using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Terrun.Domain.Activities;
using Terrun.Domain.Identity;
using Terrun.Domain.Territory;

namespace Terrun.Infrastructure.Persistence.Configurations;

// LLD §2.3 (M5), conquest part (CTZ-40, D-40). zone_ownership and zone_event arrive with CTZ-50; neighborhood,
// neighborhood_ruler and zone.neighborhood_id with CTZ-94
internal sealed class ZoneConfiguration : IEntityTypeConfiguration<Zone>
{
    public void Configure(EntityTypeBuilder<Zone> builder)
    {
        builder.ToTable("zone");
        builder.HasKey(z => z.H3);
        builder.Property(z => z.H3).ValueGeneratedNever();
        builder.Property(z => z.Polygon).HasColumnType("geography (polygon, 4326)");
        builder.Property(z => z.Center).HasColumnType("geography (point, 4326)");
        builder.Property(z => z.City).HasMaxLength(80);
        builder.Property(z => z.Country).HasMaxLength(2).IsFixedLength();
        builder.Property(z => z.TotalConquerors).HasDefaultValue(0);
        builder.Property(z => z.CreatedAt).HasDefaultValueSql(ColumnDefaults.Now);

        // The map (CTZ-41) asks for the zones inside a bounding box
        builder.HasIndex(z => z.Polygon).HasMethod("gist");
        builder.ToTable(table => table.HasCheckConstraint("ck_zone_total_conquerors", "total_conquerors >= 0"));
    }
}

internal sealed class CellVisitConfiguration : IEntityTypeConfiguration<CellVisit>
{
    public void Configure(EntityTypeBuilder<CellVisit> builder)
    {
        builder.ToTable("cell_visit");
        builder.Property(v => v.Id).UseIdentityAlwaysColumn();

        // One row per activity and sub-cell, so reprocessing never counts a visit twice
        builder.HasIndex(v => new { v.ActivityId, v.CellH3 }).IsUnique().HasDatabaseName(DatabaseConstraints.CellVisitActivityCellUnique);

        // The 30-day dominion of a zone (CTZ-50) and the mask of a runner in a zone (§4.5)
        builder.HasIndex(v => new { v.ZoneH3, v.VisitDate });
        builder.HasIndex(v => new { v.UserId, v.ZoneH3 });

        builder.ToTable(table => table.HasCheckConstraint("ck_cell_visit_position", "position BETWEEN 0 AND 6"));
        builder.HasOne<AppUser>().WithMany().HasForeignKey(v => v.UserId).OnDelete(DeleteBehavior.Cascade);
        builder.HasOne<Activity>().WithMany().HasForeignKey(v => v.ActivityId).OnDelete(DeleteBehavior.Cascade);
        builder.HasOne<Zone>().WithMany().HasForeignKey(v => v.ZoneH3).OnDelete(DeleteBehavior.Restrict);
    }
}

internal sealed class ZoneProgressConfiguration : IEntityTypeConfiguration<ZoneProgress>
{
    public void Configure(EntityTypeBuilder<ZoneProgress> builder)
    {
        builder.ToTable("zone_progress");
        builder.HasKey(p => new { p.UserId, p.ZoneH3 });
        builder.Property(p => p.VisitedCells)
            .HasComputedColumnSql("bit_count(cell_mask::integer::bit(7))::smallint", stored: true);

        // The territory of a runner and the conquerors of a zone (CTZ-41)
        builder.HasIndex(p => p.ZoneH3);

        builder.ToTable(table => table.HasCheckConstraint("ck_zone_progress_cell_mask", "cell_mask BETWEEN 0 AND 127"));
        builder.HasOne<AppUser>().WithMany().HasForeignKey(p => p.UserId).OnDelete(DeleteBehavior.Cascade);
        builder.HasOne<Zone>().WithMany().HasForeignKey(p => p.ZoneH3).OnDelete(DeleteBehavior.Restrict);
    }
}

internal sealed class ConquestConfiguration : IEntityTypeConfiguration<Conquest>
{
    public void Configure(EntityTypeBuilder<Conquest> builder)
    {
        builder.ToTable("conquest");
        builder.Property(c => c.Id).HasDefaultValueSql(ColumnDefaults.NewUuid);
        builder.HasIndex(c => new { c.UserId, c.ZoneH3 }).IsUnique().HasDatabaseName(DatabaseConstraints.ConquestUserZoneUnique);
        builder.HasIndex(c => new { c.UserId, c.ConqueredAt }).IsDescending(false, true);

        // The community feed (CTZ-61), newest first
        builder.HasIndex(c => c.ConqueredAt).IsDescending();
        builder.HasOne<AppUser>().WithMany().HasForeignKey(c => c.UserId).OnDelete(DeleteBehavior.Cascade);
        builder.HasOne<Zone>().WithMany().HasForeignKey(c => c.ZoneH3).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<Activity>().WithMany().HasForeignKey(c => c.ActivityId).OnDelete(DeleteBehavior.SetNull);
    }
}

// LLD §2.3 (M5, CTZ-50, D-43): the current owner of each zone and its history
internal sealed class ZoneOwnershipConfiguration : IEntityTypeConfiguration<ZoneOwnership>
{
    public void Configure(EntityTypeBuilder<ZoneOwnership> builder)
    {
        builder.ToTable("zone_ownership");
        builder.HasKey(o => o.ZoneH3);
        builder.Property(o => o.ZoneH3).ValueGeneratedNever();
        builder.Property(o => o.OwnerPoints).HasDefaultValue(0);
        builder.Property(o => o.Version).HasDefaultValue(0);
        builder.Property(o => o.RecalculatedAt).HasDefaultValueSql(ColumnDefaults.Now);

        // The zones of a runner (/me/territory, /me/owned-zones) and the nightly job (only zones with an owner)
        builder.HasIndex(o => o.OwnerId);

        builder.ToTable(table => table.HasCheckConstraint("ck_zone_ownership_owner_points", "owner_points >= 0"));
        builder.HasOne<Zone>().WithOne().HasForeignKey<ZoneOwnership>(o => o.ZoneH3).OnDelete(DeleteBehavior.Cascade);
        builder.HasOne<AppUser>().WithMany().HasForeignKey(o => o.OwnerId).OnDelete(DeleteBehavior.SetNull);
    }
}

internal sealed class ZoneEventConfiguration : IEntityTypeConfiguration<ZoneEvent>
{
    public void Configure(EntityTypeBuilder<ZoneEvent> builder)
    {
        builder.ToTable("zone_event");
        builder.Property(e => e.Id).UseIdentityAlwaysColumn();
        builder.Property(e => e.OccurredAt).HasDefaultValueSql(ColumnDefaults.Now);

        // The history of a zone (/zones/{h3}/events, P-13) and the zones a runner lost (notifications, CTZ-62)
        builder.HasIndex(e => new { e.ZoneH3, e.OccurredAt }).IsDescending(false, true);
        builder.HasIndex(e => e.PreviousOwnerId);

        // The community feed (CTZ-61): dominions gained and steals, newest first
        builder.HasIndex(e => e.OccurredAt).IsDescending()
            .HasFilter("type IN ('ownership_gained', 'stolen')")
            .HasDatabaseName("ix_zone_event_feed_occurred_at");

        builder.HasOne<Zone>().WithMany().HasForeignKey(e => e.ZoneH3).OnDelete(DeleteBehavior.Cascade);
        builder.HasOne<AppUser>().WithMany().HasForeignKey(e => e.UserId).OnDelete(DeleteBehavior.SetNull);
        builder.HasOne<AppUser>().WithMany().HasForeignKey(e => e.PreviousOwnerId).OnDelete(DeleteBehavior.SetNull);
        builder.HasOne<Activity>().WithMany().HasForeignKey(e => e.ActivityId).OnDelete(DeleteBehavior.SetNull);
    }
}
