using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.IdentityModel.JsonWebTokens;
using Terrun.Api.Modules.Territory.Contracts;
using Terrun.Api.Modules.Territory.Services;
using Terrun.Api.Web;
using Terrun.Domain.Errors;

namespace Terrun.Api.Modules.Territory.Controllers;

// LLD §3.2 (M5, #217, D-75): only admins. Swagger is off in production (§7.3), so there the file is sent with
// scripts/admin/import-neighborhoods.sh
[ApiController]
[Route("admin/neighborhoods")]
[Authorize(Roles = "admin")]
[ApiError(StatusCodes.Status403Forbidden, ErrorCodes.Forbidden)]
public sealed class AdminNeighborhoodsController(NeighborhoodImportService imports) : ControllerBase
{
    [HttpPost("import")]
    [RequestSizeLimit(_maxFileBytes)]
    public Task<NeighborhoodImportResponse> ImportAsync(NeighborhoodImportRequest request, CancellationToken cancellationToken)
    {
        var adminId = Guid.Parse(User.FindFirst(JwtRegisteredClaimNames.Sub)!.Value);
        return imports.ImportAsync(adminId, request, HttpContext.Connection.RemoteIpAddress, cancellationToken);
    }

    // Hand-drawn boundaries weigh a few KB each (the 6 of CTZ-94, 6 KB in all); official ones (ONE, OSM) carry many more vertices
    private const long _maxFileBytes = 8 * 1024 * 1024;
}
