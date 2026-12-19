using System.Security.Cryptography;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.IdentityModel.Protocols;
using Microsoft.IdentityModel.Protocols.OpenIdConnect;
using Microsoft.IdentityModel.Tokens;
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

    [Fact]
    public async Task VerifyAsync_RotatedKeyPublishedAfterInitialCache_RefreshesJwksAndAcceptsToken()
    {
        using var initialRsa = RSA.Create(2048);
        using var rotatedRsa = RSA.Create(2048);
        var initialKey = new RsaSecurityKey(initialRsa) { KeyId = "google-kid-initial" };
        var rotatedKey = new RsaSecurityKey(rotatedRsa) { KeyId = "google-kid-rotated" };

        var manager = new RotatableOidcConfigurationManager(initialKey);
        var verifier = new GoogleIdTokenVerifier(
            new GoogleAuthOptions { ClientIds = [GoogleTestKeyFixture.DefaultClientId] },
            manager,
            _clock,
            NullLogger<GoogleIdTokenVerifier>.Instance);

        // Warm the cached JWKS with the initial key
        var firstToken = _keys.CreateIdToken(
            "sub-initial",
            "runner1@example.test",
            _clock.GetUtcNow(),
            overrideCredentials: new SigningCredentials(initialKey, SecurityAlgorithms.RsaSha256));
        var firstClaims = await verifier.VerifyAsync(firstToken, Ct);
        Assert.Equal("sub-initial", firstClaims.Subject);
        Assert.Equal(0, manager.RefreshRequests);

        // Google publishes a new key in JWKS, which only becomes visible once RequestRefresh() is called
        manager.PublishNextKeyOnRefresh(rotatedKey);
        var rotatedToken = _keys.CreateIdToken(
            "sub-rotated",
            "runner2@example.test",
            _clock.GetUtcNow(),
            overrideCredentials: new SigningCredentials(rotatedKey, SecurityAlgorithms.RsaSha256));

        var rotatedClaims = await verifier.VerifyAsync(rotatedToken, Ct);

        Assert.Equal("sub-rotated", rotatedClaims.Subject);
        Assert.Equal("runner2@example.test", rotatedClaims.Email);
        Assert.Equal(1, manager.RefreshRequests);
        Assert.Equal(3, manager.GetConfigurationCalls);
    }

    [Fact]
    public async Task VerifyAsync_UnknownKidStillMissingAfterRefresh_Throws401AfterSingleRefreshAndIgnoresNonRsa()
    {
        using var initialRsa = RSA.Create(2048);
        var initialKey = new RsaSecurityKey(initialRsa) { KeyId = "google-kid-initial" };
        var manager = new RotatableOidcConfigurationManager(initialKey);
        var verifier = new GoogleIdTokenVerifier(
            new GoogleAuthOptions { ClientIds = [GoogleTestKeyFixture.DefaultClientId] },
            manager,
            _clock,
            NullLogger<GoogleIdTokenVerifier>.Instance);

        // Non-RS256 token (HS256 confusion attempt) never triggers a JWKS refresh
        var hmacToken = _keys.CreateIdToken(
            "sub-hmac",
            "hmac@example.test",
            _clock.GetUtcNow(),
            overrideCredentials: GoogleTestKeyFixture.CreateHmacCredentials());
        await Assert.ThrowsAsync<UnauthorizedException>(() => verifier.VerifyAsync(hmacToken, Ct));
        Assert.Equal(0, manager.RefreshRequests);

        // Unknown RS256 kid refreshes once and fails closed with 401 INVALID_TOKEN when Google still does not publish it
        var unknownRsaToken = _keys.CreateIdToken(
            "sub-unknown",
            "unknown@example.test",
            _clock.GetUtcNow(),
            overrideCredentials: GoogleTestKeyFixture.CreateDifferentRsaCredentials());
        var exception = await Assert.ThrowsAsync<UnauthorizedException>(() => verifier.VerifyAsync(unknownRsaToken, Ct));
        Assert.Equal(ErrorCodes.InvalidToken, exception.Code);
        Assert.Equal(1, manager.RefreshRequests);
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

    private sealed class RotatableOidcConfigurationManager(SecurityKey initialKey) : IConfigurationManager<OpenIdConnectConfiguration>
    {
        private readonly List<SecurityKey> _activeKeys = [initialKey];
        private SecurityKey? _pendingPublishedKey;
        private bool _refreshRequested;

        public int GetConfigurationCalls { get; private set; }

        public int RefreshRequests { get; private set; }

        public void PublishNextKeyOnRefresh(SecurityKey nextKey) => _pendingPublishedKey = nextKey;

        public Task<OpenIdConnectConfiguration> GetConfigurationAsync(CancellationToken cancel)
        {
            GetConfigurationCalls++;
            if (_refreshRequested)
            {
                _refreshRequested = false;
                if (_pendingPublishedKey is not null && !_activeKeys.Contains(_pendingPublishedKey))
                {
                    _activeKeys.Add(_pendingPublishedKey);
                }
            }

            var configuration = new OpenIdConnectConfiguration { Issuer = GoogleTestKeyFixture.DefaultIssuer };
            foreach (var key in _activeKeys)
            {
                configuration.SigningKeys.Add(key);
            }

            return Task.FromResult(configuration);
        }

        public void RequestRefresh()
        {
            RefreshRequests++;
            _refreshRequested = true;
        }
    }
}
