using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.IdentityModel.JsonWebTokens;
using Terrun.Api.Modules.Leaderboards.Contracts;
using Terrun.Api.Modules.Leaderboards.Services;
using Terrun.Api.Web;
using Terrun.Domain.Errors;

namespace Terrun.Api.Modules.Leaderboards.Controllers;

// LLD §3.2 (M9, RF-27, CTZ-42, D-78): P-23 and the neighborhood table of P-34
[ApiController]
[Route("leaderboards")]
[Authorize]
public sealed class LeaderboardsController(LeaderboardService leaderboards) : ControllerBase
{
    [HttpGet]
    [ApiError(StatusCodes.Status404NotFound, ErrorCodes.NotFound)]
    public Task<LeaderboardResponse> LiveAsync([FromQuery] LeaderboardQuery query, CancellationToken cancellationToken) =>
        leaderboards.LiveAsync(UserId(), query, cancellationToken);

    [HttpGet("history")]
    [ApiError(StatusCodes.Status404NotFound, ErrorCodes.NotFound)]
    public Task<LeaderboardResponse> HistoryAsync([FromQuery] LeaderboardHistoryQuery query, CancellationToken cancellationToken) =>
        leaderboards.HistoryAsync(UserId(), query, cancellationToken);

    private Guid UserId() => Guid.Parse(User.FindFirst(JwtRegisteredClaimNames.Sub)!.Value);
}
