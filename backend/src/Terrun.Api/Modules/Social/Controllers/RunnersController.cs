using Microsoft.AspNetCore.Mvc;
using Microsoft.IdentityModel.JsonWebTokens;
using Terrun.Api.Modules.Activities.Contracts;
using Terrun.Api.Modules.Social.Contracts;
using Terrun.Api.Modules.Social.Services;
using Terrun.Api.Web;
using Terrun.Domain.Errors;

namespace Terrun.Api.Modules.Social.Controllers;

// LLD §3.2 (M2, M3, M5 and M6, #221): other runners
[ApiController]
[Route("users")]
public sealed class RunnersController(RunnerDirectory runners, FollowService follows) : ControllerBase
{
    [HttpGet]
    public Task<IReadOnlyList<RunnerSummaryResponse>> SearchAsync([FromQuery] RunnerSearchQuery query, CancellationToken cancellationToken) =>
        runners.SearchAsync(CurrentUserId, query, cancellationToken);

    [HttpGet("{id:guid}")]
    [ApiError(StatusCodes.Status404NotFound, ErrorCodes.NotFound)]
    public Task<RunnerProfileResponse> GetAsync(Guid id, CancellationToken cancellationToken) =>
        runners.GetAsync(CurrentUserId, id, cancellationToken);

    [HttpGet("{id:guid}/activities")]
    [ApiError(StatusCodes.Status404NotFound, ErrorCodes.NotFound)]
    public Task<ActivityPage> ActivitiesAsync(Guid id, [FromQuery] SocialPageQuery query, CancellationToken cancellationToken) =>
        runners.ActivitiesAsync(CurrentUserId, id, query, cancellationToken);

    [HttpGet("{id:guid}/territory")]
    [ApiError(StatusCodes.Status404NotFound, ErrorCodes.NotFound)]
    public Task<RunnerTerritoryResponse> TerritoryAsync(Guid id, CancellationToken cancellationToken) =>
        runners.TerritoryAsync(CurrentUserId, id, cancellationToken);

    [HttpGet("{id:guid}/followers")]
    [ApiError(StatusCodes.Status404NotFound, ErrorCodes.NotFound)]
    public Task<RunnerPage> FollowersAsync(Guid id, [FromQuery] SocialPageQuery query, CancellationToken cancellationToken) =>
        follows.FollowersAsync(CurrentUserId, id, query, cancellationToken);

    [HttpGet("{id:guid}/following")]
    [ApiError(StatusCodes.Status404NotFound, ErrorCodes.NotFound)]
    public Task<RunnerPage> FollowingAsync(Guid id, [FromQuery] SocialPageQuery query, CancellationToken cancellationToken) =>
        follows.FollowingAsync(CurrentUserId, id, query, cancellationToken);

    // Pending when the profile is private
    [HttpPost("{id:guid}/follow")]
    [ApiError(StatusCodes.Status404NotFound, ErrorCodes.NotFound)]
    [ApiError(StatusCodes.Status422UnprocessableEntity, ErrorCodes.BusinessRuleViolation)]
    public Task<FollowResponse> FollowAsync(Guid id, CancellationToken cancellationToken) =>
        follows.FollowAsync(CurrentUserId, id, cancellationToken);

    [HttpDelete("{id:guid}/follow")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> UnfollowAsync(Guid id, CancellationToken cancellationToken)
    {
        await follows.UnfollowAsync(CurrentUserId, id, cancellationToken);
        return NoContent();
    }

    [HttpPost("{id:guid}/block")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ApiError(StatusCodes.Status404NotFound, ErrorCodes.NotFound)]
    [ApiError(StatusCodes.Status422UnprocessableEntity, ErrorCodes.BusinessRuleViolation)]
    public async Task<IActionResult> BlockAsync(Guid id, CancellationToken cancellationToken)
    {
        await follows.BlockAsync(CurrentUserId, id, cancellationToken);
        return NoContent();
    }

    [HttpDelete("{id:guid}/block")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> UnblockAsync(Guid id, CancellationToken cancellationToken)
    {
        await follows.UnblockAsync(CurrentUserId, id, cancellationToken);
        return NoContent();
    }

    private Guid CurrentUserId => Guid.Parse(User.FindFirst(JwtRegisteredClaimNames.Sub)!.Value);
}
