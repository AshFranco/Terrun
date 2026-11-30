using Microsoft.AspNetCore.Mvc;
using Microsoft.IdentityModel.JsonWebTokens;
using Terrun.Api.Modules.Territory.Contracts;
using Terrun.Api.Modules.Territory.Services;

namespace Terrun.Api.Modules.Territory.Controllers;

// LLD §3.2 (M5): the territory of the caller (P-15)
[ApiController]
[Route("me")]
public sealed class MyTerritoryController(TerritoryQueryService territory) : ControllerBase
{
    [HttpGet("territory")]
    public Task<TerritorySummaryResponse> SummaryAsync(CancellationToken cancellationToken) =>
        territory.SummaryAsync(CurrentUserId, cancellationToken);

    [HttpGet("conquests")]
    public Task<ConquestPage> ConquestsAsync([FromQuery] ConquestListQuery query, CancellationToken cancellationToken) =>
        territory.ConquestsAsync(CurrentUserId, query, cancellationToken);

    [HttpGet("owned-zones")]
    public Task<IReadOnlyList<OwnedZoneItem>> OwnedZonesAsync(CancellationToken cancellationToken) =>
        territory.OwnedZonesAsync(CurrentUserId, cancellationToken);

    private Guid CurrentUserId => Guid.Parse(User.FindFirst(JwtRegisteredClaimNames.Sub)!.Value);
}
