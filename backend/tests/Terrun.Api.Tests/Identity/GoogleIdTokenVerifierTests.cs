using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.IdentityModel.Protocols;
using Microsoft.IdentityModel.Protocols.OpenIdConnect;
using Terrun.Api.Modules.Identity.Services;
using Terrun.Domain.Errors;

namespace Terrun.Api.Tests.Identity;

// CTZ-52 (LLD §7.1): cryptographic unit tests for GoogleIdTokenVerifier (signature, aud, iss, exp, alg, email_verified)
public sealed class GoogleIdTokenVerifierTests : IDisposable
{
    private readonly GoogleTestKeyFixture _keys = new();
    private readonly MovableClock _clock = new(new DateTimeOffset(2026, 12, 15, 20, 0, 0, TimeSpan.Zero));

    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    public void Dispose() => _keys.Dispose();

    [Theory]
    [InlineData("https://accounts.google.com")]
    [InlineData("accounts.google.com")]
    public async Task VerifyAsync_ValidToken_ReturnsClaims(string issuer)
    {
        var verifier = CreateVerifier([GoogleTestKeyFixture.DefaultClientId, "terrun-ios.apps.googleusercontent.com"]);
        var token = _keys.CreateIdToken("google-sub-123", "corredor@example.test", _clock.GetUtcNow(), issuer: issuer, name: "Ana Pérez");

        var claims = await verifier.VerifyAsync(token, Ct);

        Assert.Equal("google-sub-123", claims.Subject);
        Assert.Equal("corredor@example.test", claims.Email);
        Assert.True(claims.EmailVerified);
        Assert.Equal("Ana Pérez", claims.DisplayName);
    }

    [Fact]
    public async Task VerifyAsync_WrongAudience_Throws401InvalidToken()
    {
        var verifier = CreateVerifier([GoogleTestKeyFixture.DefaultClientId]);
        var token = _keys.CreateIdToken("sub-1", "a@example.test", _clock.GetUtcNow(), audience: "other-app.apps.googleusercontent.com");

        var exception = await Assert.ThrowsAsync<UnauthorizedException>(() => verifier.VerifyAsync(token, Ct));
        Assert.Equal(ErrorCodes.InvalidToken, exception.Code);
    }

    [Fact]
    public async Task VerifyAsync_WrongIssuer_Throws401InvalidToken()
    {
        var verifier = CreateVerifier([GoogleTestKeyFixture.DefaultClientId]);
        var token = _keys.CreateIdToken("sub-1", "a@example.test", _clock.GetUtcNow(), issuer: "https://evil.example");

        var exception = await Assert.ThrowsAsync<UnauthorizedException>(() => verifier.VerifyAsync(token, Ct));
        Assert.Equal(ErrorCodes.InvalidToken, exception.Code);
    }

    [Fact]
    public async Task VerifyAsync_ExpiredToken_Throws401InvalidToken()
    {
        var verifier = CreateVerifier([GoogleTestKeyFixture.DefaultClientId]);
        var token = _keys.CreateIdToken("sub-1", "a@example.test", _clock.GetUtcNow(), lifetime: TimeSpan.FromMinutes(5));
        _clock.Advance(TimeSpan.FromMinutes(6));

        var exception = await Assert.ThrowsAsync<UnauthorizedException>(() => verifier.VerifyAsync(token, Ct));
        Assert.Equal(ErrorCodes.InvalidToken, exception.Code);
    }

    [Fact]
    public async Task VerifyAsync_InvalidSignature_Throws401InvalidToken()
    {
        var verifier = CreateVerifier([GoogleTestKeyFixture.DefaultClientId]);
        var token = _keys.CreateIdToken(
            "sub-1",
            "a@example.test",
            _clock.GetUtcNow(),
            overrideCredentials: GoogleTestKeyFixture.CreateDifferentRsaCredentials());

        var exception = await Assert.ThrowsAsync<UnauthorizedException>(() => verifier.VerifyAsync(token, Ct));
        Assert.Equal(ErrorCodes.InvalidToken, exception.Code);
    }

    [Fact]
    public async Task VerifyAsync_HmacAlgorithmConfusion_Throws401InvalidToken()
    {
        var verifier = CreateVerifier([GoogleTestKeyFixture.DefaultClientId]);
        var token = _keys.CreateIdToken(
            "sub-1",
            "a@example.test",
            _clock.GetUtcNow(),
            overrideCredentials: GoogleTestKeyFixture.CreateHmacCredentials());

        var exception = await Assert.ThrowsAsync<UnauthorizedException>(() => verifier.VerifyAsync(token, Ct));
        Assert.Equal(ErrorCodes.InvalidToken, exception.Code);
    }

    [Theory]
    [InlineData(false)]
    [InlineData(null)]
    public async Task VerifyAsync_UnverifiedEmail_Throws401InvalidToken(bool? emailVerified)
    {
        var verifier = CreateVerifier([GoogleTestKeyFixture.DefaultClientId]);
        var token = _keys.CreateIdToken("sub-1", "a@example.test", _clock.GetUtcNow(), emailVerified: emailVerified);

        var exception = await Assert.ThrowsAsync<UnauthorizedException>(() => verifier.VerifyAsync(token, Ct));
        Assert.Equal(ErrorCodes.InvalidToken, exception.Code);
    }

    [Fact]
    public async Task VerifyAsync_WhenClientIdsNotConfigured_Throws503ServiceUnavailable()
    {
        var verifier = CreateVerifier([]);
        var token = _keys.CreateIdToken("sub-1", "a@example.test", _clock.GetUtcNow());

        await Assert.ThrowsAsync<ServiceUnavailableException>(() => verifier.VerifyAsync(token, Ct));
    }

    [Fact]
    public async Task VerifyAsync_WhenOidcDiscoveryFails_FailsClosedWith503ServiceUnavailable()
    {
        var options = new GoogleAuthOptions { ClientIds = [GoogleTestKeyFixture.DefaultClientId] };
        var verifier = new GoogleIdTokenVerifier(options, new FailingOidcConfigurationManager(), _clock, NullLogger<GoogleIdTokenVerifier>.Instance);
        var token = _keys.CreateIdToken("sub-1", "a@example.test", _clock.GetUtcNow());

        await Assert.ThrowsAsync<ServiceUnavailableException>(() => verifier.VerifyAsync(token, Ct));
    }

    [Fact]
    public void GoogleAuthOptionsBind_SupportsCommaSeparatedAndIndexedClientIds()
    {
        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Google:ClientIds"] = "android-id, ios-id ; web-id",
                ["Google:ClientIds:0"] = "extra-id",
            })
            .Build();

        var options = new GoogleAuthOptions();
        GoogleAuthOptions.Bind(options, config);

        Assert.Equal(4, options.ClientIds.Count);
        Assert.Contains("android-id", options.ClientIds);
        Assert.Contains("ios-id", options.ClientIds);
        Assert.Contains("web-id", options.ClientIds);
        Assert.Contains("extra-id", options.ClientIds);
    }

    private GoogleIdTokenVerifier CreateVerifier(IReadOnlyList<string> clientIds) =>
        new(
            new GoogleAuthOptions { ClientIds = clientIds },
            _keys.ConfigurationManager,
            _clock,
            NullLogger<GoogleIdTokenVerifier>.Instance);

    private sealed class FailingOidcConfigurationManager : IConfigurationManager<OpenIdConnectConfiguration>
    {
        public Task<OpenIdConnectConfiguration> GetConfigurationAsync(CancellationToken cancel) =>
            throw new HttpRequestException("Simulated OIDC discovery outage");

        public void RequestRefresh()
        {
        }
    }
}
