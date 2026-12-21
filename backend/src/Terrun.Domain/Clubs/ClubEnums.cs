namespace Terrun.Domain.Clubs;

public enum ClubPrivacy
{
    Open,
    ApprovalRequired,
}

public enum ClubRole
{
    Admin,
    Member,
}

public enum ClubMemberStatus
{
    Pending,
    Active,
}
