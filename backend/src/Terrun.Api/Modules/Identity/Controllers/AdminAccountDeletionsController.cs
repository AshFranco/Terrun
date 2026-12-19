using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.IdentityModel.JsonWebTokens;
using Terrun.Api.Modules.Identity.Contracts;
using Terrun.Api.Modules.Identity.Services;
using Terrun.Api.Web;
using Terrun.Domain.Errors;

namespace Terrun.Api.Modules.Identity.Controllers;

// LLD §3.2 (M12, #219, D-73) and §4.5: only admins. Swagger is off in production (§7.3), so there an account is deleted
// with scripts/admin/delete-account.sh
[ApiController]
[Route("admin/account-deletions")]
[Authorize(Roles = "admin")]
[ApiError(StatusCodes.Status403Forbidden, ErrorCodes.Forbidden)]
public sealed class AdminAccountDeletionsController(AccountDeletionService deletions) : ControllerBase
{
    [HttpPost]
    [ProducesResponseType<AccountDeletionResponse>(StatusCodes.Status202Accepted)]
    [ApiError(StatusCodes.Status404NotFound, ErrorCodes.NotFound)]
    public async Task<ActionResult<AccountDeletionResponse>> RequestAsync(AccountDeletionRequest request, CancellationToken cancellationToken)
    {
        var requestedBy = Guid.Parse(User.FindFirst(JwtRegisteredClaimNames.Sub)!.Value);
        var response = await deletions.RequestAsync(requestedBy, request.Email, HttpContext.Connection.RemoteIpAddress, cancellationToken);
        return Accepted(response);
    }
}
