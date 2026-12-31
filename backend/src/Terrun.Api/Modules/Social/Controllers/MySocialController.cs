using Microsoft.AspNetCore.Mvc;
using Microsoft.IdentityModel.JsonWebTokens;
using Terrun.Api.Modules.Social.Contracts;
using Terrun.Api.Modules.Social.Services;
using Terrun.Api.Web;
using Terrun.Domain.Errors;

namespace Terrun.Api.Modules.Social.Controllers;

// LLD §3.2 (M6, #221): the requests of a private profile and the blocked runners
[ApiController]
[Route("me")]
public sealed class MySocialController(FollowService follows) : ControllerBase
{
    [HttpGet("follow-requests")]
    public Task<RunnerPage> RequestsAsync([FromQuery] SocialPageQuery query, CancellationToken cancellationToken) =>
        follows.RequestsAsync(CurrentUserId, query, cancellationToken);

    [HttpPost("follow-requests/{userId:guid}/accept")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ApiError(StatusCodes.Status404NotFound, ErrorCodes.NotFound)]
    public async Task<IActionResult> AcceptAsync(Guid userId, CancellationToken cancellationToken)
    {
        await follows.AcceptAsync(CurrentUserId, userId, cancellationToken);
        return NoContent();
    }

    [HttpPost("follow-requests/{userId:guid}/reject")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ApiError(StatusCodes.Status404NotFound, ErrorCodes.NotFound)]
    public async Task<IActionResult> RejectAsync(Guid userId, CancellationToken cancellationToken)
    {
        await follows.RejectAsync(CurrentUserId, userId, cancellationToken);
        return NoContent();
    }

    [HttpGet("blocked-users")]
    public Task<IReadOnlyList<RunnerSummaryResponse>> BlockedAsync(CancellationToken cancellationToken) =>
        follows.BlockedAsync(CurrentUserId, cancellationToken);

    private Guid CurrentUserId => Guid.Parse(User.FindFirst(JwtRegisteredClaimNames.Sub)!.Value);
}
