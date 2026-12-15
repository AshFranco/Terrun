using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Terrun.Domain.Identity;
using Terrun.Domain.Notifications;

namespace Terrun.Infrastructure.Persistence.Configurations;

// LLD §2.3 (M10, CTZ-62, D-45)
internal sealed class PushDeviceConfiguration : IEntityTypeConfiguration<PushDevice>
{
    public void Configure(EntityTypeBuilder<PushDevice> builder)
    {
        builder.ToTable("push_device");
        builder.Property(d => d.Id).HasDefaultValueSql(ColumnDefaults.NewUuid);
        builder.Property(d => d.ExpoToken).HasMaxLength(200);
        builder.Property(d => d.IsActive).HasDefaultValue(true);
        builder.Property(d => d.CreatedAt).HasDefaultValueSql(ColumnDefaults.Now);
        builder.HasIndex(d => d.ExpoToken).IsUnique().HasDatabaseName(DatabaseConstraints.PushDeviceTokenUnique);
        builder.HasIndex(d => d.UserId).HasFilter("is_active");
        builder.HasOne<AppUser>().WithMany().HasForeignKey(d => d.UserId).OnDelete(DeleteBehavior.Cascade);
    }
}

internal sealed class NotificationConfiguration : IEntityTypeConfiguration<Notification>
{
    public void Configure(EntityTypeBuilder<Notification> builder)
    {
        builder.ToTable("notification");
        builder.Property(n => n.Id).HasDefaultValueSql(ColumnDefaults.NewUuid);
        builder.Property(n => n.Title).HasMaxLength(80);
        builder.Property(n => n.Body).HasMaxLength(200);
        builder.Property(n => n.Data).HasColumnType("jsonb").HasDefaultValueSql("'{}'::jsonb");
        builder.Property(n => n.PushAttempts).HasDefaultValue((short)0);
        builder.Property(n => n.CreatedAt).HasDefaultValueSql(ColumnDefaults.Now);

        // The inbox, newest first; the unread counter; and the outbox of the push (only the pending ones)
        builder.HasIndex(n => new { n.UserId, n.CreatedAt }).IsDescending(false, true);
        builder.HasIndex(n => n.UserId).HasFilter("read_at IS NULL").HasDatabaseName("ix_notification_user_id_unread");
        builder.HasIndex(n => n.CreatedAt).HasFilter("push_sent_at IS NULL").HasDatabaseName("ix_notification_push_pending");

        builder.HasOne<AppUser>().WithMany().HasForeignKey(n => n.UserId).OnDelete(DeleteBehavior.Cascade);
    }
}

internal sealed class PushTicketConfiguration : IEntityTypeConfiguration<PushTicket>
{
    public void Configure(EntityTypeBuilder<PushTicket> builder)
    {
        builder.ToTable("push_ticket");
        builder.Property(t => t.Id).HasMaxLength(100).ValueGeneratedNever();
        builder.Property(t => t.CreatedAt).HasDefaultValueSql(ColumnDefaults.Now);
        builder.HasIndex(t => t.CreatedAt);
        builder.HasOne<PushDevice>().WithMany().HasForeignKey(t => t.DeviceId).OnDelete(DeleteBehavior.Cascade);
    }
}
