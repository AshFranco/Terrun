namespace Terrun.Domain.Territory;

// LLD §2.3 zone_event.type. ruler_gained and ruler_lost are written by the neighborhoods of CTZ-94
public enum ZoneEventType
{
    OwnershipGained,
    Stolen,
    Defended,
    LostInactivity,
    RulerGained,
    RulerLost,
}
