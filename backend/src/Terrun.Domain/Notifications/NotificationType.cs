namespace Terrun.Domain.Notifications;

// LLD §2.3 notification.type. CTZ-62 writes zone_stolen; the others come with the social module, clubs, neighborhoods
// (CTZ-94) and achievements and challenges (CTZ-70)
public enum NotificationType
{
    ZoneStolen,
    ZoneOwned,
    NeighborhoodRulerGained,
    NeighborhoodRulerLost,
    Kudos,
    Comment,
    NewFollower,
    FollowRequest,
    Achievement,
    ChallengeCompleted,
    ChallengeNew,
    Club,
    System,
}
