using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.IdentityModel.JsonWebTokens;
using Terrun.Api.Modules.Identity.Contracts;
using Terrun.Api.Modules.Identity.Services;
using Terrun.Api.Web;
using Terrun.Domain.Errors;

namespace Terrun.Api.Modules.Identity.Controllers;

// LLD §3.2 (M1, CTZ-76): what the runner does with their own account. All of it is slow or checks a password, so it has
// the limit of the sign-in endpoints
[ApiController]
[Route("me")]
[EnableRateLimiting(RateLimitingSetup.AuthPolicy)]
public sealed class MyAccountController(AuthService auth, AccountDeletionService deletions, DataExportService exports) : ControllerBase
{
    // Closes every session and answers a new one for this phone
    [HttpPut("password")]
    [ApiError(StatusCodes.Status422UnprocessableEntity, ErrorCodes.BusinessRuleViolation)]
    public Task<AuthResponse> ChangePasswordAsync(ChangePasswordRequest request, CancellationToken cancellationToken) =>
        auth.ChangePasswordAsync(CurrentUserId, request, HttpContext.Connection.RemoteIpAddress, cancellationToken);

    [HttpGet("export")]
    [ProducesResponseType<FileStreamResult>(StatusCodes.Status200OK, DataExportService.ContentType)]
    public async Task<IActionResult> ExportAsync(CancellationToken cancellationToken)
    {
        var (content, fileName) = await exports.ExportAsync(CurrentUserId, HttpContext.Connection.RemoteIpAddress, cancellationToken);
        return File(content, DataExportService.ContentType, fileName);
    }

    [HttpDelete]
    [ProducesResponseType<AccountDeletionResponse>(StatusCodes.Status202Accepted)]
    public async Task<ActionResult<AccountDeletionResponse>> DeleteAsync([FromBody] DeleteMyAccountRequest request, CancellationToken cancellationToken) =>
        Accepted(await deletions.RequestOwnAsync(CurrentUserId, request, HttpContext.Connection.RemoteIpAddress, cancellationToken));

    private Guid CurrentUserId => Guid.Parse(User.FindFirst(JwtRegisteredClaimNames.Sub)!.Value);
}
