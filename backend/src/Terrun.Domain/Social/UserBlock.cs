namespace Terrun.Domain.Social;

// Neither of the two sees the other (LLD §7.2)
public sealed class UserBlock
{
    public Guid BlockerId { get; set; }

    public Guid BlockedId { get; set; }

    public DateTimeOffset CreatedAt { get; set; }
}
