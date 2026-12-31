using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.IdentityModel.JsonWebTokens;
using Terrun.Api.Modules.Moderation.Contracts;
using Terrun.Api.Modules.Moderation.Services;
using Terrun.Api.Web;
using Terrun.Domain.Errors;

namespace Terrun.Api.Modules.Moderation.Controllers;

// LLD §3.2 (M12, CTZ-77; P-33)
[ApiController]
[Route("reports")]
public sealed class ReportsController(ReportService reports) : ControllerBase
{
    [HttpPost]
    [ProducesResponseType<ReportCreatedResponse>(StatusCodes.Status201Created)]
    [ApiError(StatusCodes.Status404NotFound, ErrorCodes.NotFound)]
    [ApiError(StatusCodes.Status422UnprocessableEntity, ErrorCodes.BusinessRuleViolation)]
    public async Task<ActionResult<ReportCreatedResponse>> CreateAsync(CreateReportRequest request, CancellationToken cancellationToken) =>
        StatusCode(
            StatusCodes.Status201Created,
            await reports.CreateAsync(Guid.Parse(User.FindFirst(JwtRegisteredClaimNames.Sub)!.Value), request, cancellationToken));
}

[ApiController]
[Route("admin/reports")]
[Authorize(Roles = ModerationModule.StaffRoles)]
[ApiError(StatusCodes.Status403Forbidden, ErrorCodes.Forbidden)]
public sealed class AdminReportsController(ReportService reports) : ControllerBase
{
    [HttpGet]
    public Task<IReadOnlyList<ReportResponse>> ListAsync([FromQuery] ReportListQuery query, CancellationToken cancellationToken) =>
        reports.ListAsync(query, cancellationToken);

    [HttpPost("{id:guid}/resolve")]
    [ApiError(StatusCodes.Status404NotFound, ErrorCodes.NotFound)]
    [ApiError(StatusCodes.Status409Conflict, ErrorCodes.ReviewAlreadyResolved)]
    [ApiError(StatusCodes.Status422UnprocessableEntity, ErrorCodes.BusinessRuleViolation)]
    public Task<ReportResponse> ResolveAsync(Guid id, ResolveReportRequest request, CancellationToken cancellationToken) =>
        reports.ResolveAsync(
            Guid.Parse(User.FindFirst(JwtRegisteredClaimNames.Sub)!.Value), id, request, HttpContext.Connection.RemoteIpAddress, cancellationToken);
}
