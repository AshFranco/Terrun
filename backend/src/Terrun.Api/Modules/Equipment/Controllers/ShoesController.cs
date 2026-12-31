using Microsoft.AspNetCore.Mvc;
using Microsoft.IdentityModel.JsonWebTokens;
using Terrun.Api.Modules.Equipment.Contracts;
using Terrun.Api.Modules.Equipment.Services;
using Terrun.Api.Web;
using Terrun.Domain.Errors;

namespace Terrun.Api.Modules.Equipment.Controllers;

// LLD §3.2 (M4, CTZ-75)
[ApiController]
[Route("me/shoes")]
public sealed class ShoesController(ShoeService shoes) : ControllerBase
{
    [HttpGet]
    public Task<IReadOnlyList<ShoeResponse>> ListAsync(CancellationToken cancellationToken) =>
        shoes.ListAsync(CurrentUserId, cancellationToken);

    [HttpPost]
    [ProducesResponseType<ShoeResponse>(StatusCodes.Status201Created)]
    public async Task<ActionResult<ShoeResponse>> CreateAsync(CreateShoeRequest request, CancellationToken cancellationToken) =>
        StatusCode(StatusCodes.Status201Created, await shoes.CreateAsync(CurrentUserId, request, cancellationToken));

    [HttpPatch("{id:guid}")]
    [ApiError(StatusCodes.Status404NotFound, ErrorCodes.NotFound)]
    [ApiError(StatusCodes.Status422UnprocessableEntity, ErrorCodes.BusinessRuleViolation)]
    public Task<ShoeResponse> UpdateAsync(Guid id, UpdateShoeRequest request, CancellationToken cancellationToken) =>
        shoes.UpdateAsync(CurrentUserId, id, request, cancellationToken);

    [HttpDelete("{id:guid}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ApiError(StatusCodes.Status404NotFound, ErrorCodes.NotFound)]
    [ApiError(StatusCodes.Status422UnprocessableEntity, ErrorCodes.BusinessRuleViolation)]
    public async Task<IActionResult> DeleteAsync(Guid id, CancellationToken cancellationToken)
    {
        await shoes.DeleteAsync(CurrentUserId, id, cancellationToken);
        return NoContent();
    }

    private Guid CurrentUserId => Guid.Parse(User.FindFirst(JwtRegisteredClaimNames.Sub)!.Value);
}
