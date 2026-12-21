namespace Terrun.Domain.Clubs;

// LLD §2.3 (M7, CTZ-69, RF-29)
public sealed class Club
{
    public Guid Id { get; set; }

    public required string Name { get; set; }

    public required string Slug { get; set; }

    // Short uppercase code runners can share to join directly (CTZ-69, CTZ-71)
    public required string InviteCode { get; set; }

    public string? Description { get; set; }

    public string? City { get; set; }

    public string? PhotoUrl { get; set; }

    public ClubPrivacy Privacy { get; set; } = ClubPrivacy.Open;

    public Guid CreatorId { get; set; }

    public int MemberCount { get; set; } = 1;

    public DateTimeOffset CreatedAt { get; set; }

    public DateTimeOffset UpdatedAt { get; set; }
}
