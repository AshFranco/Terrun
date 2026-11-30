using Microsoft.AspNetCore.Mvc;
using Microsoft.IdentityModel.JsonWebTokens;
using Terrun.Api.Modules.Progression.Contracts;
using Terrun.Api.Modules.Progression.Services;
using Terrun.Api.Web;
using Terrun.Domain.Errors;

namespace Terrun.Api.Modules.Progression.Controllers;

// LLD §3.2 (M8): challenges (P-25, P-26)
[ApiController]
[Route("challenges")]
public sealed class ChallengesController(ChallengeService challenges) : ControllerBase
{
    [HttpGet]
    public Task<IReadOnlyList<ChallengeResponse>> ListAsync([FromQuery] ChallengeListQuery query, CancellationToken cancellationToken) =>
        challenges.ListAsync(CurrentUserId, query.Status, cancellationToken);

    [HttpGet("{id:guid}")]
    [ApiError(StatusCodes.Status404NotFound, ErrorCodes.NotFound)]
    public Task<ChallengeResponse> DetailAsync(Guid id, CancellationToken cancellationToken) =>
        challenges.DetailAsync(CurrentUserId, id, cancellationToken);

    [HttpPost("{id:guid}/enrollment")]
    [ApiError(StatusCodes.Status404NotFound, ErrorCodes.NotFound)]
    [ApiError(StatusCodes.Status422UnprocessableEntity, ErrorCodes.BusinessRuleViolation)]
    public Task<ChallengeResponse> EnrollAsync(Guid id, CancellationToken cancellationToken) =>
        challenges.EnrollAsync(CurrentUserId, id, cancellationToken);

    [HttpDelete("{id:guid}/enrollment")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ApiError(StatusCodes.Status404NotFound, ErrorCodes.NotFound)]
    [ApiError(StatusCodes.Status422UnprocessableEntity, ErrorCodes.BusinessRuleViolation)]
    public async Task<IActionResult> LeaveAsync(Guid id, CancellationToken cancellationToken)
    {
        await challenges.LeaveAsync(CurrentUserId, id, cancellationToken);
        return NoContent();
    }

    [HttpGet("{id:guid}/standings")]
    [ApiError(StatusCodes.Status404NotFound, ErrorCodes.NotFound)]
    public Task<IReadOnlyList<ChallengeStanding>> StandingsAsync(Guid id, CancellationToken cancellationToken) =>
        challenges.StandingsAsync(CurrentUserId, id, cancellationToken);

    private Guid CurrentUserId => Guid.Parse(User.FindFirst(JwtRegisteredClaimNames.Sub)!.Value);
}
