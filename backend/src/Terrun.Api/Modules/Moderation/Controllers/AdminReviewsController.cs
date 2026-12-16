using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.IdentityModel.JsonWebTokens;
using Terrun.Api.Modules.Moderation.Contracts;
using Terrun.Api.Modules.Moderation.Services;
using Terrun.Api.Web;
using Terrun.Domain.Errors;

namespace Terrun.Api.Modules.Moderation.Controllers;

// LLD §3.2 (M12, CTZ-77a, D-70) and §7.2: only moderators and admins. Swagger is off in production (§7.3), so there the
// reviews are resolved with scripts/moderation/reviews.sh
[ApiController]
[Route("admin/reviews")]
[Authorize(Roles = ModerationModule.StaffRoles)]
[ApiError(StatusCodes.Status403Forbidden, ErrorCodes.Forbidden)]
public sealed class AdminReviewsController(ActivityReviewService reviews) : ControllerBase
{
    [HttpGet]
    public Task<IReadOnlyList<ReviewResponse>> ListAsync([FromQuery] ReviewListQuery query, CancellationToken cancellationToken) =>
        reviews.ListAsync(query, cancellationToken);

    [HttpPost("{id:guid}/resolve")]
    [ApiError(StatusCodes.Status404NotFound, ErrorCodes.NotFound)]
    [ApiError(StatusCodes.Status409Conflict, ErrorCodes.ReviewAlreadyResolved)]
    public Task<ReviewResponse> ResolveAsync(Guid id, ResolveReviewRequest request, CancellationToken cancellationToken) =>
        reviews.ResolveAsync(CurrentUserId, id, request, HttpContext.Connection.RemoteIpAddress, cancellationToken);

    private Guid CurrentUserId => Guid.Parse(User.FindFirst(JwtRegisteredClaimNames.Sub)!.Value);
}
