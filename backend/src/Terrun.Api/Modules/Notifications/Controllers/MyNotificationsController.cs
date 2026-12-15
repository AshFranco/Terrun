using Microsoft.AspNetCore.Mvc;
using Microsoft.IdentityModel.JsonWebTokens;
using Terrun.Api.Modules.Notifications.Contracts;
using Terrun.Api.Modules.Notifications.Services;
using Terrun.Api.Web;
using Terrun.Domain.Errors;

namespace Terrun.Api.Modules.Notifications.Controllers;

// LLD §3.2 (M10): the caller's inbox (P-27)
[ApiController]
[Route("me/notifications")]
public sealed class MyNotificationsController(NotificationInbox inbox) : ControllerBase
{
    [HttpGet]
    public Task<NotificationPage> ListAsync([FromQuery] NotificationListQuery query, CancellationToken cancellationToken) =>
        inbox.ListAsync(CurrentUserId, query, cancellationToken);

    [HttpGet("unread-count")]
    public Task<UnreadCountResponse> UnreadCountAsync(CancellationToken cancellationToken) =>
        inbox.UnreadCountAsync(CurrentUserId, cancellationToken);

    [HttpPost("{id:guid}/read")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ApiError(StatusCodes.Status404NotFound, ErrorCodes.NotFound)]
    public async Task<IActionResult> MarkReadAsync(Guid id, CancellationToken cancellationToken)
    {
        await inbox.MarkReadAsync(CurrentUserId, id, cancellationToken);
        return NoContent();
    }

    [HttpPost("read-all")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> MarkAllReadAsync(CancellationToken cancellationToken)
    {
        await inbox.MarkAllReadAsync(CurrentUserId, cancellationToken);
        return NoContent();
    }

    private Guid CurrentUserId => Guid.Parse(User.FindFirst(JwtRegisteredClaimNames.Sub)!.Value);
}
