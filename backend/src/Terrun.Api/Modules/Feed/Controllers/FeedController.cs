using Microsoft.AspNetCore.Mvc;
using Microsoft.IdentityModel.JsonWebTokens;
using Terrun.Api.Modules.Feed.Contracts;
using Terrun.Api.Modules.Feed.Services;

namespace Terrun.Api.Modules.Feed.Controllers;

// LLD §3.2 (M6): the community feed (P-14)
[ApiController]
[Route("feed")]
public sealed class FeedController(FeedService feed) : ControllerBase
{
    [HttpGet]
    public Task<FeedPage> GetAsync([FromQuery] FeedQuery query, CancellationToken cancellationToken) =>
        feed.PageAsync(CurrentUserId, query, cancellationToken);

    private Guid CurrentUserId => Guid.Parse(User.FindFirst(JwtRegisteredClaimNames.Sub)!.Value);
}
