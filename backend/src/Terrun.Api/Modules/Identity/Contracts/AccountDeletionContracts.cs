namespace Terrun.Api.Modules.Identity.Contracts;

// LLD §3.2 (M12, #219, D-73): an admin deletes the account that asked for it by email (privacidad@terrun-info.com)
public sealed record AccountDeletionRequest(string Email);

// PurgeBy: the account is blocked now; its data is gone by then at the latest (AccountDeletionJob runs every hour)
public sealed record AccountDeletionResponse(Guid UserId, DateTimeOffset RequestedAt)
{
    public DateTimeOffset PurgeBy => RequestedAt.AddHours(24);
}
