using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.IdentityModel.JsonWebTokens;
using Terrun.Api.Modules.Moderation.Contracts;
using Terrun.Api.Modules.Moderation.Services;
using Terrun.Api.Web;
using Terrun.Domain.Errors;

namespace Terrun.Api.Modules.Moderation.Controllers;

// LLD §3.2 (M12, CTZ-77) and §7.2: moderators suspend; the role and the audit log are only for admins
[ApiController]
[Route("admin")]
[ApiError(StatusCodes.Status403Forbidden, ErrorCodes.Forbidden)]
public sealed class AdminUsersController(UserModerationService users) : ControllerBase
{
    [HttpPost("users/{id:guid}/suspend")]
    [Authorize(Roles = ModerationModule.StaffRoles)]
    [ApiError(StatusCodes.Status404NotFound, ErrorCodes.NotFound)]
    [ApiError(StatusCodes.Status422UnprocessableEntity, ErrorCodes.BusinessRuleViolation)]
    public Task<AdminUserResponse> SuspendAsync(Guid id, SuspendUserRequest request, CancellationToken cancellationToken) =>
        users.SetSuspendedAsync(CurrentUserId, id, request, HttpContext.Connection.RemoteIpAddress, cancellationToken);

    [HttpPut("users/{id:guid}/role")]
    [Authorize(Roles = ModerationModule.AdminRole)]
    [ApiError(StatusCodes.Status404NotFound, ErrorCodes.NotFound)]
    [ApiError(StatusCodes.Status422UnprocessableEntity, ErrorCodes.BusinessRuleViolation)]
    public Task<AdminUserResponse> ChangeRoleAsync(Guid id, ChangeRoleRequest request, CancellationToken cancellationToken) =>
        users.ChangeRoleAsync(CurrentUserId, id, request.Role!.Value, HttpContext.Connection.RemoteIpAddress, cancellationToken);

    [HttpGet("audit-log")]
    [Authorize(Roles = ModerationModule.AdminRole)]
    public Task<IReadOnlyList<AuditLogResponse>> AuditLogAsync([FromQuery] AuditLogQuery query, CancellationToken cancellationToken) =>
        users.AuditLogAsync(query, cancellationToken);

    private Guid CurrentUserId => Guid.Parse(User.FindFirst(JwtRegisteredClaimNames.Sub)!.Value);
}
