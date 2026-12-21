namespace Terrun.Domain.Clubs;

// LLD §2.3 (M7, CTZ-69): at least one active admin must remain in every club
public sealed class ClubMember
{
    public Guid ClubId { get; set; }

    public Guid UserId { get; set; }

    public ClubRole Role { get; set; } = ClubRole.Member;

    public ClubMemberStatus Status { get; set; } = ClubMemberStatus.Active;

    public DateTimeOffset JoinedAt { get; set; }
}
