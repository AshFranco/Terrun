using Microsoft.AspNetCore.Mvc;
using Microsoft.IdentityModel.JsonWebTokens;
using Terrun.Api.Modules.Progression.Contracts;
using Terrun.Api.Modules.Progression.Services;

namespace Terrun.Api.Modules.Progression.Controllers;

// LLD §3.2 (M8): the caller's level and XP (P-24; the progress bar of P-15 and P-09, CTZ-57)
[ApiController]
[Route("me")]
public sealed class MyXpController(XpQueryService xp) : ControllerBase
{
    [HttpGet("xp")]
    public Task<XpResponse> GetAsync([FromQuery] XpListQuery query, CancellationToken cancellationToken) =>
        xp.MineAsync(CurrentUserId, query, cancellationToken);

    private Guid CurrentUserId => Guid.Parse(User.FindFirst(JwtRegisteredClaimNames.Sub)!.Value);
}
