using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Terrun.Domain.Activities;
using Terrun.Domain.Identity;
using Terrun.Domain.Social;

namespace Terrun.Infrastructure.Persistence.Configurations;

// LLD §2.3 (M6, #221)
internal sealed class FollowConfiguration : IEntityTypeConfiguration<Follow>
{
    public void Configure(EntityTypeBuilder<Follow> builder)
    {
        builder.ToTable("follow", table => table.HasCheckConstraint("ck_follow_not_self", "follower_id <> followee_id"));
        builder.HasKey(f => new { f.FollowerId, f.FolloweeId });
        builder.Property(f => f.CreatedAt).HasDefaultValueSql(ColumnDefaults.Now);
        builder.HasIndex(f => new { f.FolloweeId, f.Status });
        builder.HasOne<AppUser>().WithMany().HasForeignKey(f => f.FollowerId).OnDelete(DeleteBehavior.Cascade);
        builder.HasOne<AppUser>().WithMany().HasForeignKey(f => f.FolloweeId).OnDelete(DeleteBehavior.Cascade);
    }
}

internal sealed class KudosConfiguration : IEntityTypeConfiguration<Kudos>
{
    public void Configure(EntityTypeBuilder<Kudos> builder)
    {
        builder.ToTable("kudos");
        builder.HasKey(k => new { k.ActivityId, k.UserId });
        builder.Property(k => k.CreatedAt).HasDefaultValueSql(ColumnDefaults.Now);
        builder.HasOne<Activity>().WithMany().HasForeignKey(k => k.ActivityId).OnDelete(DeleteBehavior.Cascade);
        builder.HasOne<AppUser>().WithMany().HasForeignKey(k => k.UserId).OnDelete(DeleteBehavior.Cascade);
    }
}

internal sealed class CommentConfiguration : IEntityTypeConfiguration<Comment>
{
    public void Configure(EntityTypeBuilder<Comment> builder)
    {
        builder.ToTable("comment");
        builder.Property(c => c.Id).HasDefaultValueSql(ColumnDefaults.NewUuid);
        builder.Property(c => c.Body).HasMaxLength(500);
        builder.Property(c => c.CreatedAt).HasDefaultValueSql(ColumnDefaults.Now);
        builder.HasIndex(c => new { c.ActivityId, c.CreatedAt });
        builder.HasOne<Activity>().WithMany().HasForeignKey(c => c.ActivityId).OnDelete(DeleteBehavior.Cascade);
        builder.HasOne<AppUser>().WithMany().HasForeignKey(c => c.UserId).OnDelete(DeleteBehavior.Cascade);
    }
}

internal sealed class UserBlockConfiguration : IEntityTypeConfiguration<UserBlock>
{
    public void Configure(EntityTypeBuilder<UserBlock> builder)
    {
        builder.ToTable("user_block", table => table.HasCheckConstraint("ck_user_block_not_self", "blocker_id <> blocked_id"));
        builder.HasKey(b => new { b.BlockerId, b.BlockedId });
        builder.Property(b => b.CreatedAt).HasDefaultValueSql(ColumnDefaults.Now);
        builder.HasOne<AppUser>().WithMany().HasForeignKey(b => b.BlockerId).OnDelete(DeleteBehavior.Cascade);
        builder.HasOne<AppUser>().WithMany().HasForeignKey(b => b.BlockedId).OnDelete(DeleteBehavior.Cascade);
    }
}
