namespace Terrun.Domain.Progression;

// LLD §2.3 (M8, CTZ-51, D-44): one XP grant or adjustment. The reference names what it pays for (activity:<id>,
// conquest:<id>, ownership:<event id>, steal:<event id>, revert:<transaction id>) and is unique per runner and reason,
// so nothing is ever paid twice
public sealed class XpTransaction
{
    public long Id { get; set; }

    public Guid UserId { get; set; }

    public XpReason Reason { get; set; }

    public int Amount { get; set; }

    public Guid? ActivityId { get; set; }

    public required string Reference { get; set; }

    public DateTimeOffset CreatedAt { get; set; }
}
