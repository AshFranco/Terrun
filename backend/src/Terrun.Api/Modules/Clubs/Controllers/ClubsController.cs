using Microsoft.AspNetCore.Mvc;
using Microsoft.IdentityModel.JsonWebTokens;
using Terrun.Api.Modules.Clubs.Contracts;
using Terrun.Api.Modules.Clubs.Services;
using Terrun.Api.Web;
using Terrun.Domain.Errors;

namespace Terrun.Api.Modules.Clubs.Controllers;

// LLD §3.2 (M7, CTZ-69, RF-29; P-20, P-21, P-22)
[ApiController]
public sealed class ClubsController(ClubService clubs) : ControllerBase
{
    [HttpGet("clubs")]
    public Task<IReadOnlyList<ClubSummaryResponse>> SearchAsync([FromQuery] ClubSearchQuery query, CancellationToken cancellationToken) =>
        clubs.SearchAsync(CurrentUserId, query, cancellationToken);

    [HttpGet("me/clubs")]
    public Task<IReadOnlyList<ClubSummaryResponse>> MineAsync(CancellationToken cancellationToken) =>
        clubs.MineAsync(CurrentUserId, cancellationToken);

    [HttpPost("clubs")]
    [ProducesResponseType<ClubDetailResponse>(StatusCodes.Status201Created)]
    public async Task<ActionResult<ClubDetailResponse>> CreateAsync(CreateClubRequest request, CancellationToken cancellationToken)
    {
        var created = await clubs.CreateAsync(CurrentUserId, request, cancellationToken);
        return StatusCode(StatusCodes.Status201Created, created);
    }

    [HttpGet("clubs/{id:guid}")]
    [ApiError(StatusCodes.Status404NotFound, ErrorCodes.NotFound)]
    public Task<ClubDetailResponse> GetAsync(Guid id, CancellationToken cancellationToken) =>
        clubs.GetDetailAsync(CurrentUserId, id, cancellationToken);

    [HttpPatch("clubs/{id:guid}")]
    [ApiError(StatusCodes.Status403Forbidden, ErrorCodes.Forbidden)]
    [ApiError(StatusCodes.Status404NotFound, ErrorCodes.NotFound)]
    public Task<ClubDetailResponse> UpdateAsync(Guid id, UpdateClubRequest request, CancellationToken cancellationToken) =>
        clubs.UpdateAsync(CurrentUserId, id, request, cancellationToken);

    [HttpDelete("clubs/{id:guid}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ApiError(StatusCodes.Status403Forbidden, ErrorCodes.Forbidden)]
    [ApiError(StatusCodes.Status404NotFound, ErrorCodes.NotFound)]
    public async Task<IActionResult> DeleteAsync(Guid id, CancellationToken cancellationToken)
    {
        await clubs.DeleteAsync(CurrentUserId, id, cancellationToken);
        return NoContent();
    }

    [HttpPost("clubs/join")]
    [ApiError(StatusCodes.Status404NotFound, ErrorCodes.NotFound)]
    public Task<ClubDetailResponse> JoinByCodeAsync(JoinClubByCodeRequest request, CancellationToken cancellationToken) =>
        clubs.JoinByCodeAsync(CurrentUserId, request.Code, cancellationToken);

    [HttpPost("clubs/{id:guid}/members")]
    [ApiError(StatusCodes.Status404NotFound, ErrorCodes.NotFound)]
    public Task<ClubDetailResponse> JoinAsync(Guid id, CancellationToken cancellationToken) =>
        clubs.JoinAsync(CurrentUserId, id, cancellationToken);

    [HttpDelete("clubs/{id:guid}/members/me")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ApiError(StatusCodes.Status404NotFound, ErrorCodes.NotFound)]
    [ApiError(StatusCodes.Status422UnprocessableEntity, ErrorCodes.BusinessRuleViolation)]
    public async Task<IActionResult> LeaveAsync(Guid id, CancellationToken cancellationToken)
    {
        await clubs.LeaveAsync(CurrentUserId, id, cancellationToken);
        return NoContent();
    }

    [HttpGet("clubs/{id:guid}/members")]
    [ApiError(StatusCodes.Status404NotFound, ErrorCodes.NotFound)]
    public Task<IReadOnlyList<ClubMemberResponse>> ListMembersAsync(Guid id, CancellationToken cancellationToken) =>
        clubs.ListMembersAsync(CurrentUserId, id, cancellationToken);

    [HttpPatch("clubs/{id:guid}/members/{userId:guid}")]
    [ApiError(StatusCodes.Status403Forbidden, ErrorCodes.Forbidden)]
    [ApiError(StatusCodes.Status404NotFound, ErrorCodes.NotFound)]
    [ApiError(StatusCodes.Status422UnprocessableEntity, ErrorCodes.BusinessRuleViolation)]
    public Task<ClubMemberResponse> UpdateMemberAsync(
        Guid id,
        Guid userId,
        UpdateClubMemberRequest request,
        CancellationToken cancellationToken) =>
        clubs.UpdateMemberAsync(CurrentUserId, id, userId, request, cancellationToken);

    [HttpDelete("clubs/{id:guid}/members/{userId:guid}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ApiError(StatusCodes.Status403Forbidden, ErrorCodes.Forbidden)]
    [ApiError(StatusCodes.Status404NotFound, ErrorCodes.NotFound)]
    [ApiError(StatusCodes.Status422UnprocessableEntity, ErrorCodes.BusinessRuleViolation)]
    public async Task<IActionResult> RemoveMemberAsync(Guid id, Guid userId, CancellationToken cancellationToken)
    {
        await clubs.RemoveMemberAsync(CurrentUserId, id, userId, cancellationToken);
        return NoContent();
    }

    [HttpGet("clubs/{id:guid}/territory")]
    [ApiError(StatusCodes.Status404NotFound, ErrorCodes.NotFound)]
    public Task<ClubTerritoryResponse> TerritoryAsync(Guid id, CancellationToken cancellationToken) =>
        clubs.TerritoryAsync(id, cancellationToken);

    private Guid CurrentUserId => Guid.Parse(User.FindFirst(JwtRegisteredClaimNames.Sub)!.Value);
}
