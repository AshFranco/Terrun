using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Terrun.Domain.Activities;
using Terrun.Domain.Identity;
using Terrun.Domain.Progression;

namespace Terrun.Infrastructure.Persistence.Configurations;

// LLD §2.3 (M8, CTZ-51, D-44)
internal sealed class XpTransactionConfiguration : IEntityTypeConfiguration<XpTransaction>
{
    public void Configure(EntityTypeBuilder<XpTransaction> builder)
    {
        builder.ToTable("xp_transaction");
        builder.Property(t => t.Id).UseIdentityAlwaysColumn();
        builder.Property(t => t.Reference).HasMaxLength(80);
        builder.Property(t => t.CreatedAt).HasDefaultValueSql(ColumnDefaults.Now);

        // XP never paid twice (criterion of CTZ-51)
        builder.HasIndex(t => new { t.UserId, t.Reason, t.Reference }).IsUnique().HasDatabaseName(DatabaseConstraints.XpTransactionUnique);

        // /me/xp lists the movements of a runner, newest first; the deletion of an activity reverts its grants
        builder.HasIndex(t => new { t.UserId, t.Id }).IsDescending(false, true);
        builder.HasIndex(t => t.ActivityId);

        builder.HasOne<AppUser>().WithMany().HasForeignKey(t => t.UserId).OnDelete(DeleteBehavior.Cascade);
        builder.HasOne<Activity>().WithMany().HasForeignKey(t => t.ActivityId).OnDelete(DeleteBehavior.SetNull);
    }
}
