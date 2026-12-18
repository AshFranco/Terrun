using Microsoft.AspNetCore.Mvc;
using Microsoft.IdentityModel.JsonWebTokens;
using Terrun.Api.Modules.Profiles.Contracts;
using Terrun.Api.Modules.Profiles.Services;
using Terrun.Api.Web;
using Terrun.Domain.Errors;

namespace Terrun.Api.Modules.Profiles.Controllers;

// LLD §3.2 (M2). The user always comes from the token: there is no id in the route to tamper with (§7.2)
[ApiController]
[Route("me")]
public sealed class MeController(ProfileService profiles, ProfilePhotoService photos) : ControllerBase
{
    [HttpGet]
    [ApiError(StatusCodes.Status404NotFound, ErrorCodes.NotFound)]
    public Task<MeResponse> GetAsync(CancellationToken cancellationToken) =>
        profiles.GetMeAsync(CurrentUserId, cancellationToken);

    [HttpPatch("profile")]
    [ApiError(StatusCodes.Status404NotFound, ErrorCodes.NotFound)]
    [ApiError(StatusCodes.Status409Conflict, ErrorCodes.HandleTaken)]
    public Task<MeResponse> UpdateProfileAsync(UpdateProfileRequest request, CancellationToken cancellationToken) =>
        profiles.UpdateProfileAsync(CurrentUserId, request, HttpContext.Connection.RemoteIpAddress, cancellationToken);

    // CTZ-78 (RF-11): replaces units, default visibility, auto-pause, voice cues and alert toggles
    [HttpPut("preferences")]
    [ApiError(StatusCodes.Status404NotFound, ErrorCodes.NotFound)]
    public Task<MeResponse> UpdatePreferencesAsync(UpdatePreferencesRequest request, CancellationToken cancellationToken) =>
        profiles.UpdatePreferencesAsync(CurrentUserId, request, cancellationToken);

    // CTZ-105 (D-50): signed URL to upload the photo straight to the bucket; it fixes the type and the exact size
    [HttpPost("photo/upload-url")]
    [ApiError(StatusCodes.Status503ServiceUnavailable, ErrorCodes.ServiceUnavailable)]
    public PhotoUploadUrlResponse CreatePhotoUploadUrl(PhotoUploadUrlRequest request) =>
        photos.CreateUploadUrl(CurrentUserId, request);

    // Confirms the upload: the profile points to the key only after the API checks the file in the bucket
    [HttpPut("photo")]
    [ApiError(StatusCodes.Status404NotFound, ErrorCodes.NotFound)]
    [ApiError(StatusCodes.Status503ServiceUnavailable, ErrorCodes.ServiceUnavailable)]
    public Task<MeResponse> SetPhotoAsync(SetPhotoRequest request, CancellationToken cancellationToken) =>
        photos.SetAsync(CurrentUserId, request, cancellationToken);

    [HttpDelete("photo")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ApiError(StatusCodes.Status404NotFound, ErrorCodes.NotFound)]
    public async Task<IActionResult> RemovePhotoAsync(CancellationToken cancellationToken)
    {
        await photos.RemoveAsync(CurrentUserId, cancellationToken);
        return NoContent();
    }

    private Guid CurrentUserId => Guid.Parse(User.FindFirst(JwtRegisteredClaimNames.Sub)!.Value);
}
