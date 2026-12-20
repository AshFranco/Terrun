using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.IdentityModel.JsonWebTokens;
using Terrun.Api.Modules.Progression.Contracts;
using Terrun.Api.Modules.Progression.Services;
using Terrun.Api.Web;
using Terrun.Domain.Errors;

namespace Terrun.Api.Modules.Progression.Controllers;

// LLD §3.2 (M8, D-77): only admins
[ApiController]
[Route("admin/challenges")]
[Authorize(Roles = "admin")]
[ApiError(StatusCodes.Status403Forbidden, ErrorCodes.Forbidden)]
public sealed class AdminChallengesController(AdminCatalogService catalog) : ControllerBase
{
    [HttpGet]
    public Task<IReadOnlyList<AdminChallengeResponse>> ListAsync(CancellationToken cancellationToken) => catalog.ListChallengesAsync(cancellationToken);

    [HttpGet("{id:guid}")]
    [ApiError(StatusCodes.Status404NotFound, ErrorCodes.NotFound)]
    public Task<AdminChallengeResponse> DetailAsync(Guid id, CancellationToken cancellationToken) => catalog.ChallengeAsync(id, cancellationToken);

    [HttpPost]
    [ProducesResponseType<AdminChallengeResponse>(StatusCodes.Status201Created)]
    public async Task<ActionResult<AdminChallengeResponse>> CreateAsync(AdminChallengeRequest request, CancellationToken cancellationToken)
    {
        var challenge = await catalog.CreateChallengeAsync(AdminId(), request, HttpContext.Connection.RemoteIpAddress, cancellationToken);
        return Created($"/api/v1/admin/challenges/{challenge.Id}", challenge);
    }

    [HttpPut("{id:guid}")]
    [ApiError(StatusCodes.Status404NotFound, ErrorCodes.NotFound)]
    [ApiError(StatusCodes.Status422UnprocessableEntity, ErrorCodes.BusinessRuleViolation)]
    public Task<AdminChallengeResponse> UpdateAsync(Guid id, AdminChallengeRequest request, CancellationToken cancellationToken) =>
        catalog.UpdateChallengeAsync(AdminId(), id, request, HttpContext.Connection.RemoteIpAddress, cancellationToken);

    [HttpDelete("{id:guid}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ApiError(StatusCodes.Status404NotFound, ErrorCodes.NotFound)]
    public async Task<IActionResult> DeleteAsync(Guid id, CancellationToken cancellationToken)
    {
        await catalog.DeleteChallengeAsync(AdminId(), id, HttpContext.Connection.RemoteIpAddress, cancellationToken);
        return NoContent();
    }

    private Guid AdminId() => Guid.Parse(User.FindFirst(JwtRegisteredClaimNames.Sub)!.Value);
}

[ApiController]
[Route("admin/achievements")]
[Authorize(Roles = "admin")]
[ApiError(StatusCodes.Status403Forbidden, ErrorCodes.Forbidden)]
public sealed class AdminAchievementsController(AdminCatalogService catalog) : ControllerBase
{
    [HttpGet]
    public Task<IReadOnlyList<AdminAchievementResponse>> ListAsync(CancellationToken cancellationToken) => catalog.ListAchievementsAsync(cancellationToken);

    [HttpGet("{id:guid}")]
    [ApiError(StatusCodes.Status404NotFound, ErrorCodes.NotFound)]
    public Task<AdminAchievementResponse> DetailAsync(Guid id, CancellationToken cancellationToken) => catalog.AchievementAsync(id, cancellationToken);

    [HttpPost]
    [ProducesResponseType<AdminAchievementResponse>(StatusCodes.Status201Created)]
    public async Task<ActionResult<AdminAchievementResponse>> CreateAsync(AdminAchievementRequest request, CancellationToken cancellationToken)
    {
        var achievement = await catalog.CreateAchievementAsync(AdminId(), request, HttpContext.Connection.RemoteIpAddress, cancellationToken);
        return Created($"/api/v1/admin/achievements/{achievement.Id}", achievement);
    }

    [HttpPut("{id:guid}")]
    [ApiError(StatusCodes.Status404NotFound, ErrorCodes.NotFound)]
    public Task<AdminAchievementResponse> UpdateAsync(Guid id, AdminAchievementRequest request, CancellationToken cancellationToken) =>
        catalog.UpdateAchievementAsync(AdminId(), id, request, HttpContext.Connection.RemoteIpAddress, cancellationToken);

    [HttpDelete("{id:guid}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ApiError(StatusCodes.Status404NotFound, ErrorCodes.NotFound)]
    public async Task<IActionResult> DeleteAsync(Guid id, CancellationToken cancellationToken)
    {
        await catalog.DeleteAchievementAsync(AdminId(), id, HttpContext.Connection.RemoteIpAddress, cancellationToken);
        return NoContent();
    }

    private Guid AdminId() => Guid.Parse(User.FindFirst(JwtRegisteredClaimNames.Sub)!.Value);
}
