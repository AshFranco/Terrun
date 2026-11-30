namespace Terrun.Api.Modules.Notifications.Push;

public sealed record PushMessage(string To, string Title, string Body, IReadOnlyDictionary<string, string> Data);

public enum PushTicketStatus
{
    Ok,

    // The token is no longer valid (the app was uninstalled or the token changed): the device is deactivated
    DeviceNotRegistered,

    // Any other error of that message (rate, size...): the notification is retried in the next run
    Failed,
}

// Id is the Expo ticket id of an accepted message, to ask for its receipt later
public sealed record PushTicket(PushTicketStatus Status, string? Id = null);

// One ticket per message, in the same order; one status per receipt id Expo already has (the others are not ready yet).
// A failure of the whole request (network, 5xx) throws
public interface IPushSender
{
    Task<IReadOnlyList<PushTicket>> SendAsync(IReadOnlyList<PushMessage> messages, CancellationToken cancellationToken);

    Task<IReadOnlyDictionary<string, PushTicketStatus>> GetReceiptsAsync(IReadOnlyList<string> ticketIds, CancellationToken cancellationToken);
}
