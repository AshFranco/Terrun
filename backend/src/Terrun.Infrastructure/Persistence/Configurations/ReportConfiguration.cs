using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Terrun.Domain.Identity;
using Terrun.Domain.Moderation;

namespace Terrun.Infrastructure.Persistence.Configurations;

internal sealed class ReportConfiguration : IEntityTypeConfiguration<Report>
{
    public void Configure(EntityTypeBuilder<Report> builder)
    {
        builder.ToTable("report");
        builder.Property(r => r.Id).HasDefaultValueSql(ColumnDefaults.NewUuid);
        builder.Property(r => r.Details).HasMaxLength(500);
        builder.Property(r => r.CreatedAt).HasDefaultValueSql(ColumnDefaults.Now);
        builder.HasIndex(r => new { r.Status, r.CreatedAt });
        builder.HasIndex(r => new { r.ReporterId, r.TargetType, r.TargetId }).IsUnique().HasDatabaseName("uk_report_reporter_id_target");
        builder.HasOne<AppUser>().WithMany().HasForeignKey(r => r.ReporterId).OnDelete(DeleteBehavior.Cascade);
        builder.HasOne<AppUser>().WithMany().HasForeignKey(r => r.ResolvedBy).OnDelete(DeleteBehavior.SetNull);
    }
}
