using Microsoft.AspNetCore.Mvc;
using Microsoft.IdentityModel.JsonWebTokens;
using Terrun.Api.Modules.Progression.Contracts;
using Terrun.Api.Modules.Progression.Services;
using Terrun.Api.Web;
using Terrun.Domain.Errors;

namespace Terrun.Api.Modules.Progression.Controllers;

// LLD §3.2 (M8): the catalog of medals with the caller's state (P-24) and the medals of another runner (P-16)
[ApiController]
public sealed class AchievementsController(AchievementQueryService achievements) : ControllerBase
{
    [HttpGet("achievements")]
    public Task<IReadOnlyList<AchievementResponse>> CatalogAsync(CancellationToken cancellationToken) =>
        achievements.CatalogAsync(CurrentUserId, cancellationToken);

    [HttpGet("users/{id:guid}/achievements")]
    [ApiError(StatusCodes.Status404NotFound, ErrorCodes.NotFound)]
    public Task<IReadOnlyList<EarnedAchievementResponse>> EarnedByAsync(Guid id, CancellationToken cancellationToken) =>
        achievements.EarnedByAsync(CurrentUserId, id, cancellationToken);

    private Guid CurrentUserId => Guid.Parse(User.FindFirst(JwtRegisteredClaimNames.Sub)!.Value);
}
