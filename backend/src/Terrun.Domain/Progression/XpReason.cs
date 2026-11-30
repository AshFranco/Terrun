namespace Terrun.Domain.Progression;

// LLD §2.3 xp_transaction.reason. achievement and challenge are granted by CTZ-70
public enum XpReason
{
    Distance,
    Conquest,
    Ownership,
    Steal,
    Achievement,
    Challenge,
    Adjustment,
}
