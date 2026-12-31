using Microsoft.AspNetCore.Mvc;
using Microsoft.IdentityModel.JsonWebTokens;
using Terrun.Api.Modules.Profiles.Contracts;
using Terrun.Api.Modules.Profiles.Services;
using Terrun.Api.Web;
using Terrun.Domain.Errors;

namespace Terrun.Api.Modules.Profiles.Controllers;

// LLD §3.2 (M2, CTZ-75)
[ApiController]
[Route("me/privacy-zones")]
public sealed class PrivacyZonesController(PrivacyZoneService zones) : ControllerBase
{
    [HttpGet]
    public Task<IReadOnlyList<PrivacyZoneResponse>> ListAsync(CancellationToken cancellationToken) =>
        zones.ListAsync(CurrentUserId, cancellationToken);

    [HttpPost]
    [ProducesResponseType<PrivacyZoneResponse>(StatusCodes.Status201Created)]
    [ApiError(StatusCodes.Status422UnprocessableEntity, ErrorCodes.BusinessRuleViolation)]
    public async Task<ActionResult<PrivacyZoneResponse>> CreateAsync(CreatePrivacyZoneRequest request, CancellationToken cancellationToken) =>
        StatusCode(StatusCodes.Status201Created, await zones.CreateAsync(CurrentUserId, request, cancellationToken));

    [HttpDelete("{id:guid}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ApiError(StatusCodes.Status404NotFound, ErrorCodes.NotFound)]
    public async Task<IActionResult> DeleteAsync(Guid id, CancellationToken cancellationToken)
    {
        await zones.DeleteAsync(CurrentUserId, id, cancellationToken);
        return NoContent();
    }

    private Guid CurrentUserId => Guid.Parse(User.FindFirst(JwtRegisteredClaimNames.Sub)!.Value);
}
