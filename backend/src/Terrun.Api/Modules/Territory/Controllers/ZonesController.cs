using Microsoft.AspNetCore.Mvc;
using Microsoft.IdentityModel.JsonWebTokens;
using Terrun.Api.Modules.Territory.Contracts;
using Terrun.Api.Modules.Territory.Services;
using Terrun.Api.Web;
using Terrun.Domain.Errors;

namespace Terrun.Api.Modules.Territory.Controllers;

// LLD §3.2 (M5): the map of zones, the sheet of one zone and its history (RF-19, RF-21, RF-22)
[ApiController]
[Route("zones")]
public sealed class ZonesController(TerritoryQueryService territory) : ControllerBase
{
    [HttpGet]
    [ApiError(StatusCodes.Status422UnprocessableEntity, ErrorCodes.BboxTooLarge)]
    public Task<ZoneFeatureCollection> MapAsync([FromQuery] ZoneMapQuery query, CancellationToken cancellationToken)
    {
        BoundingBox.TryParse(query.Bbox, out var box);
        return territory.MapAsync(CurrentUserId, box, cancellationToken);
    }

    [HttpGet("{h3}")]
    public Task<ZoneDetailResponse> DetailAsync(string h3, CancellationToken cancellationToken) =>
        territory.DetailAsync(CurrentUserId, h3, cancellationToken);

    [HttpGet("{h3}/events")]
    public Task<IReadOnlyList<ZoneEventResponse>> EventsAsync(string h3, [FromQuery] ZoneEventListQuery query, CancellationToken cancellationToken) =>
        territory.EventsAsync(h3, query, cancellationToken);

    private Guid CurrentUserId => Guid.Parse(User.FindFirst(JwtRegisteredClaimNames.Sub)!.Value);
}
