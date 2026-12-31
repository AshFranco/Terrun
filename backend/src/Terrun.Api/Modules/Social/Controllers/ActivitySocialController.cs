using Microsoft.AspNetCore.Mvc;
using Microsoft.IdentityModel.JsonWebTokens;
using Terrun.Api.Modules.Social.Contracts;
using Terrun.Api.Modules.Social.Services;
using Terrun.Api.Web;
using Terrun.Domain.Errors;

namespace Terrun.Api.Modules.Social.Controllers;

// LLD §3.2 (M6, #221): kudos and comments (P-11)
[ApiController]
public sealed class ActivitySocialController(ActivitySocialService social) : ControllerBase
{
    [HttpGet("activities/{id:guid}/kudos")]
    [ApiError(StatusCodes.Status404NotFound, ErrorCodes.NotFound)]
    public Task<RunnerPage> ListKudosAsync(Guid id, [FromQuery] SocialPageQuery query, CancellationToken cancellationToken) =>
        social.ListKudosAsync(CurrentUserId, id, query, cancellationToken);

    [HttpPost("activities/{id:guid}/kudos")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ApiError(StatusCodes.Status404NotFound, ErrorCodes.NotFound)]
    [ApiError(StatusCodes.Status422UnprocessableEntity, ErrorCodes.BusinessRuleViolation)]
    public async Task<IActionResult> GiveKudosAsync(Guid id, CancellationToken cancellationToken)
    {
        await social.GiveKudosAsync(CurrentUserId, id, cancellationToken);
        return NoContent();
    }

    [HttpDelete("activities/{id:guid}/kudos")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> RemoveKudosAsync(Guid id, CancellationToken cancellationToken)
    {
        await social.RemoveKudosAsync(CurrentUserId, id, cancellationToken);
        return NoContent();
    }

    [HttpGet("activities/{id:guid}/comments")]
    [ApiError(StatusCodes.Status404NotFound, ErrorCodes.NotFound)]
    public Task<CommentPage> ListCommentsAsync(Guid id, [FromQuery] SocialPageQuery query, CancellationToken cancellationToken) =>
        social.ListCommentsAsync(CurrentUserId, id, query, cancellationToken);

    [HttpPost("activities/{id:guid}/comments")]
    [ProducesResponseType<CommentResponse>(StatusCodes.Status201Created)]
    [ApiError(StatusCodes.Status404NotFound, ErrorCodes.NotFound)]
    public async Task<ActionResult<CommentResponse>> CommentAsync(Guid id, CreateCommentRequest request, CancellationToken cancellationToken) =>
        StatusCode(StatusCodes.Status201Created, await social.CommentAsync(CurrentUserId, id, request, cancellationToken));

    [HttpDelete("comments/{id:guid}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ApiError(StatusCodes.Status403Forbidden, ErrorCodes.Forbidden)]
    [ApiError(StatusCodes.Status404NotFound, ErrorCodes.NotFound)]
    public async Task<IActionResult> DeleteCommentAsync(Guid id, CancellationToken cancellationToken)
    {
        await social.DeleteCommentAsync(CurrentUserId, id, cancellationToken);
        return NoContent();
    }

    private Guid CurrentUserId => Guid.Parse(User.FindFirst(JwtRegisteredClaimNames.Sub)!.Value);
}
