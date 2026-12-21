using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Terrun.Domain.Clubs;
using Terrun.Domain.Identity;

namespace Terrun.Infrastructure.Persistence.Configurations;

// LLD §2.3 (M7, CTZ-69, RF-29)
internal sealed class ClubConfiguration : IEntityTypeConfiguration<Club>
{
    public void Configure(EntityTypeBuilder<Club> builder)
    {
        builder.ToTable("club", table => table.HasCheckConstraint("ck_club_member_count", "member_count >= 0"));
        builder.Property(c => c.Id).HasDefaultValueSql(ColumnDefaults.NewUuid);
        builder.Property(c => c.Name).HasMaxLength(60);
        builder.Property(c => c.Slug).HasColumnType("citext").HasMaxLength(80);
        builder.Property(c => c.InviteCode).HasColumnType("citext").HasMaxLength(16);
        builder.Property(c => c.Description).HasMaxLength(500);
        builder.Property(c => c.City).HasMaxLength(80);
        builder.Property(c => c.Privacy).HasDefaultValue(ClubPrivacy.Open).HasSentinel(ClubPrivacy.Open);
        builder.Property(c => c.MemberCount).HasDefaultValue(1).HasSentinel(1);
        builder.Property(c => c.CreatedAt).HasDefaultValueSql(ColumnDefaults.Now);
        builder.Property(c => c.UpdatedAt).HasDefaultValueSql(ColumnDefaults.Now);

        builder.HasIndex(c => c.Slug).IsUnique().HasDatabaseName(DatabaseConstraints.ClubSlugUnique);
        builder.HasIndex(c => c.InviteCode).IsUnique().HasDatabaseName(DatabaseConstraints.ClubInviteCodeUnique);
        builder.HasIndex(c => c.City);
        builder.HasOne<AppUser>().WithMany().HasForeignKey(c => c.CreatorId).OnDelete(DeleteBehavior.Restrict);
    }
}

internal sealed class ClubMemberConfiguration : IEntityTypeConfiguration<ClubMember>
{
    public void Configure(EntityTypeBuilder<ClubMember> builder)
    {
        builder.ToTable("club_member");
        builder.HasKey(m => new { m.ClubId, m.UserId });
        builder.Property(m => m.Role).HasDefaultValue(ClubRole.Member).HasSentinel(ClubRole.Member);
        builder.Property(m => m.Status).HasDefaultValue(ClubMemberStatus.Active).HasSentinel(ClubMemberStatus.Active);
        builder.Property(m => m.JoinedAt).HasDefaultValueSql(ColumnDefaults.Now);

        builder.HasIndex(m => new { m.UserId, m.Status });
        builder.HasOne<Club>().WithMany().HasForeignKey(m => m.ClubId).OnDelete(DeleteBehavior.Cascade);
        builder.HasOne<AppUser>().WithMany().HasForeignKey(m => m.UserId).OnDelete(DeleteBehavior.Cascade);
    }
}
