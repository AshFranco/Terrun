using Microsoft.AspNetCore.Mvc;
using Microsoft.IdentityModel.JsonWebTokens;
using Terrun.Api.Modules.Territory.Contracts;
using Terrun.Api.Modules.Territory.Services;
using Terrun.Api.Web;
using Terrun.Domain.Errors;

namespace Terrun.Api.Modules.Territory.Controllers;

// LLD §3.2 (M5, CTZ-94, RF-23): the neighborhoods of the map and the detail of one, with its king or queen (P-07, P-34)
[ApiController]
[Route("neighborhoods")]
public sealed class NeighborhoodsController(NeighborhoodQueryService neighborhoods) : ControllerBase
{
    [HttpGet]
    public Task<NeighborhoodFeatureCollection> MapAsync([FromQuery] NeighborhoodMapQuery query, CancellationToken cancellationToken)
    {
        BoundingBox? box = BoundingBox.TryParse(query.Bbox, out var area) ? area : null;
        return neighborhoods.MapAsync(box, cancellationToken);
    }

    [HttpGet("{id:guid}")]
    [ApiError(StatusCodes.Status404NotFound, ErrorCodes.NotFound)]
    public Task<NeighborhoodDetailResponse> DetailAsync(Guid id, CancellationToken cancellationToken) =>
        neighborhoods.DetailAsync(CurrentUserId, id, cancellationToken);

    private Guid CurrentUserId => Guid.Parse(User.FindFirst(JwtRegisteredClaimNames.Sub)!.Value);
}
