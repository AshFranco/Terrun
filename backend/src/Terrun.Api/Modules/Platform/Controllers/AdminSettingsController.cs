using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.IdentityModel.JsonWebTokens;
using Terrun.Api.Modules.Platform.Contracts;
using Terrun.Api.Modules.Platform.Services;
using Terrun.Api.Web;
using Terrun.Domain.Errors;

namespace Terrun.Api.Modules.Platform.Controllers;

// LLD §3.2 (M13, D-76): only admins. Swagger is off in production (§7.3), so there a parameter is changed with
// scripts/admin/settings.sh
[ApiController]
[Route("admin/settings")]
[Authorize(Roles = "admin")]
[ApiError(StatusCodes.Status403Forbidden, ErrorCodes.Forbidden)]
public sealed class AdminSettingsController(SystemSettingsAdmin settings) : ControllerBase
{
    [HttpGet]
    public Task<IReadOnlyList<SystemSettingResponse>> ListAsync(CancellationToken cancellationToken) => settings.ListAsync(cancellationToken);

    [HttpPut("{key}")]
    [ApiError(StatusCodes.Status404NotFound, ErrorCodes.NotFound)]
    public Task<SystemSettingResponse> UpdateAsync(string key, UpdateSystemSettingRequest request, CancellationToken cancellationToken)
    {
        var adminId = Guid.Parse(User.FindFirst(JwtRegisteredClaimNames.Sub)!.Value);
        return settings.UpdateAsync(adminId, key, request.Value, HttpContext.Connection.RemoteIpAddress, cancellationToken);
    }
}
