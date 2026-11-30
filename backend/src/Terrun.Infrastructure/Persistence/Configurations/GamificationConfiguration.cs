using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Terrun.Domain.Activities;
using Terrun.Domain.Identity;
using Terrun.Domain.Progression;
using Terrun.Infrastructure.Persistence.Seed;

namespace Terrun.Infrastructure.Persistence.Configurations;

// LLD §2.3 (M8, CTZ-70, D-47)
internal sealed class AchievementConfiguration : IEntityTypeConfiguration<Achievement>
{
    public void Configure(EntityTypeBuilder<Achievement> builder)
    {
        builder.ToTable("achievement");
        builder.Property(a => a.Id).HasDefaultValueSql(ColumnDefaults.NewUuid);
        builder.Property(a => a.Code).HasMaxLength(40);
        builder.Property(a => a.Name).HasMaxLength(60);
        builder.Property(a => a.Description).HasMaxLength(200);
        builder.Property(a => a.Rule).HasColumnType("jsonb");
        builder.Property(a => a.IsActive).HasDefaultValue(true);
        builder.HasIndex(a => a.Code).IsUnique();
        builder.ToTable(table => table.HasCheckConstraint("ck_achievement_xp", "xp >= 0"));
        builder.HasData(ProgressionSeed.Achievements);
    }
}

internal sealed class UserAchievementConfiguration : IEntityTypeConfiguration<UserAchievement>
{
    public void Configure(EntityTypeBuilder<UserAchievement> builder)
    {
        builder.ToTable("user_achievement");
        builder.HasKey(u => new { u.UserId, u.AchievementId });

        // The community feed (CTZ-61) shows the medals, newest first
        builder.HasIndex(u => u.EarnedAt).IsDescending();
        builder.HasOne<AppUser>().WithMany().HasForeignKey(u => u.UserId).OnDelete(DeleteBehavior.Cascade);
        builder.HasOne<Achievement>().WithMany().HasForeignKey(u => u.AchievementId).OnDelete(DeleteBehavior.Cascade);
        builder.HasOne<Activity>().WithMany().HasForeignKey(u => u.ActivityId).OnDelete(DeleteBehavior.SetNull);
    }
}

internal sealed class ChallengeConfiguration : IEntityTypeConfiguration<Challenge>
{
    public void Configure(EntityTypeBuilder<Challenge> builder)
    {
        builder.ToTable("challenge");
        builder.Property(c => c.Id).HasDefaultValueSql(ColumnDefaults.NewUuid);
        builder.Property(c => c.Title).HasMaxLength(80);
        builder.Property(c => c.Description).HasMaxLength(500);
        builder.Property(c => c.Goal).HasPrecision(12, 2);
        builder.Property(c => c.IsActive).HasDefaultValue(true);

        // The lists of P-25 (active, upcoming, finished) and the closing job
        builder.HasIndex(c => new { c.IsActive, c.EndsAt });

        builder.ToTable(table =>
        {
            table.HasCheckConstraint("ck_challenge_ends_after_starts", "ends_at > starts_at");
            table.HasCheckConstraint("ck_challenge_goal", "goal > 0");
            table.HasCheckConstraint("ck_challenge_recurrence_days", "recurrence_days IS NULL OR recurrence_days > 0");
        });
        builder.HasOne<AppUser>().WithMany().HasForeignKey(c => c.CreatedBy).OnDelete(DeleteBehavior.SetNull);
        builder.HasData(ProgressionSeed.Challenges);
    }
}

internal sealed class ChallengeParticipantConfiguration : IEntityTypeConfiguration<ChallengeParticipant>
{
    public void Configure(EntityTypeBuilder<ChallengeParticipant> builder)
    {
        builder.ToTable("challenge_participant");
        builder.HasKey(p => new { p.ChallengeId, p.UserId });
        builder.Property(p => p.Progress).HasPrecision(12, 2).HasDefaultValue(0m);

        // The challenges of a runner (progress after each activity) and the standings of a challenge
        builder.HasIndex(p => p.UserId);
        builder.HasIndex(p => new { p.ChallengeId, p.Progress }).IsDescending(false, true);

        builder.HasOne<Challenge>().WithMany().HasForeignKey(p => p.ChallengeId).OnDelete(DeleteBehavior.Cascade);
        builder.HasOne<AppUser>().WithMany().HasForeignKey(p => p.UserId).OnDelete(DeleteBehavior.Cascade);
    }
}
