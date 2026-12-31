namespace Terrun.Domain.Social;

public sealed class Kudos
{
    public Guid ActivityId { get; set; }

    public Guid UserId { get; set; }

    public DateTimeOffset CreatedAt { get; set; }
}
