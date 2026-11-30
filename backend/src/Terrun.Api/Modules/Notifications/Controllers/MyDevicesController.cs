using Microsoft.AspNetCore.Mvc;
using Microsoft.IdentityModel.JsonWebTokens;
using Terrun.Api.Modules.Notifications.Contracts;
using Terrun.Api.Modules.Notifications.Services;

namespace Terrun.Api.Modules.Notifications.Controllers;

// LLD §3.2 (M10): the push tokens of the caller's phones (P-06 registers it, logout removes it)
[ApiController]
[Route("me/devices")]
public sealed class MyDevicesController(DeviceRegistry devices) : ControllerBase
{
    [HttpPost]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> RegisterAsync(RegisterDeviceRequest request, CancellationToken cancellationToken)
    {
        await devices.RegisterAsync(CurrentUserId, request, cancellationToken);
        return NoContent();
    }

    // The token goes URL-encoded: ExponentPushToken%5Bxxxx%5D
    [HttpDelete("{token}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> UnregisterAsync(string token, CancellationToken cancellationToken)
    {
        await devices.UnregisterAsync(CurrentUserId, token, cancellationToken);
        return NoContent();
    }

    private Guid CurrentUserId => Guid.Parse(User.FindFirst(JwtRegisteredClaimNames.Sub)!.Value);
}
