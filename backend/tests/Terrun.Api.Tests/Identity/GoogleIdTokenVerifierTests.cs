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
    public async Task VerifyAsync_RealConfigurationManager_RefreshesDirectlyOnFirstRotatedKeyAndThrottlesForFiveMinutes()
    {
        using var initialRsa = RSA.Create(2048);
        using var rotatedRsa = RSA.Create(2048);
        using var thirdRsa = RSA.Create(2048);
        var initialKey = new RsaSecurityKey(initialRsa) { KeyId = "google-kid-initial" };
        var rotatedKey = new RsaSecurityKey(rotatedRsa) { KeyId = "google-kid-rotated" };
        var thirdKey = new RsaSecurityKey(thirdRsa) { KeyId = "google-kid-third" };

        var retriever = new FakeOidcConfigurationRetriever(initialKey);
        using var verifier = new GoogleIdTokenVerifier(
            new GoogleAuthOptions { ClientIds = [GoogleTestKeyFixture.DefaultClientId] },
            retriever,
            new NoOpDocumentRetriever(),
            _clock,
            NullLogger<GoogleIdTokenVerifier>.Instance);

        // 1. Warm the real IdentityModel ConfigurationManager cache with the initial key
        var firstToken = _keys.CreateIdToken(
            "sub-initial",
            "runner1@example.test",
            _clock.GetUtcNow(),
            overrideCredentials: new SigningCredentials(initialKey, SecurityAlgorithms.RsaSha256));
        var firstClaims = await verifier.VerifyAsync(firstToken, Ct);
        Assert.Equal("sub-initial", firstClaims.Subject);
        Assert.Equal(1, retriever.Calls);

        // 2. Google rotates to a new key; real ConfigurationManager still returns the cached old config
        retriever.PublishKey(rotatedKey);
        var rotatedToken = _keys.CreateIdToken(
            "sub-rotated",
            "runner2@example.test",
            _clock.GetUtcNow(),
            overrideCredentials: new SigningCredentials(rotatedKey, SecurityAlgorithms.RsaSha256));

        // Direct JWKS fetch succeeds on the very first sign-in after key rotation
        var rotatedClaims = await verifier.VerifyAsync(rotatedToken, Ct);
        Assert.Equal("sub-rotated", rotatedClaims.Subject);
        Assert.Equal("runner2@example.test", rotatedClaims.Email);
        var callsAfterFirstRotation = retriever.Calls;
        Assert.True(callsAfterFirstRotation >= 2);

        // 3. Within the 5-minute cooldown, fabricated RS256 kids fail closed with 401 without forcing direct downloads.
        // Note: the first GetConfigurationAsync after step 2's RequestRefresh() lets IdentityModel's real
        // ConfigurationManager perform its one background sync; subsequent unknown kids trigger zero downloads.
        _clock.Advance(TimeSpan.FromMinutes(1));
        var unknownToken1 = _keys.CreateIdToken(
            "sub-attacker-1",
            "attacker1@example.test",
            _clock.GetUtcNow(),
            overrideCredentials: GoogleTestKeyFixture.CreateDifferentRsaCredentials());
        var unknownEx1 = await Assert.ThrowsAsync<UnauthorizedException>(() => verifier.VerifyAsync(unknownToken1, Ct));
        Assert.Equal(ErrorCodes.InvalidToken, unknownEx1.Code);

        for (var attempt = 0; attempt < 3; attempt++)
        {
            var spamToken = _keys.CreateIdToken(
                $"sub-spam-{attempt}",
                "spam@example.test",
                _clock.GetUtcNow(),
                overrideCredentials: GoogleTestKeyFixture.CreateDifferentRsaCredentials());
            var spamEx = await Assert.ThrowsAsync<UnauthorizedException>(() => verifier.VerifyAsync(spamToken, Ct));
            Assert.Equal(ErrorCodes.InvalidToken, spamEx.Code);
        }

        // At most one background ConfigurationManager refresh from step 2's RequestRefresh(); zero direct downloads
        Assert.InRange(retriever.Calls - callsAfterFirstRotation, 0, 1);
        var callsBeforeNextRotation = retriever.Calls;

        // 4. Once the 5-minute cooldown elapses, a subsequent key rotation refreshes directly and succeeds
        _clock.Advance(GoogleIdTokenVerifier.DirectRefreshCooldown);
        retriever.PublishKey(thirdKey);
        var thirdToken = _keys.CreateIdToken(
            "sub-third",
            "runner3@example.test",
            _clock.GetUtcNow(),
            overrideCredentials: new SigningCredentials(thirdKey, SecurityAlgorithms.RsaSha256));

        var thirdClaims = await verifier.VerifyAsync(thirdToken, Ct);
        Assert.Equal("sub-third", thirdClaims.Subject);
        Assert.True(retriever.Calls > callsBeforeNextRotation);
    }

    [Fact]
    public async Task VerifyAsync_RealConfigurationManager_HmacTokenWithUnknownKidNeverTriggersDirectRefresh()
    {
        using var initialRsa = RSA.Create(2048);
        var initialKey = new RsaSecurityKey(initialRsa) { KeyId = "google-kid-initial" };
        var retriever = new FakeOidcConfigurationRetriever(initialKey);
        using var verifier = new GoogleIdTokenVerifier(
            new GoogleAuthOptions { ClientIds = [GoogleTestKeyFixture.DefaultClientId] },
            retriever,
            new NoOpDocumentRetriever(),
            _clock,
            NullLogger<GoogleIdTokenVerifier>.Instance);

        var hmacToken = _keys.CreateIdToken(
            "sub-hmac",
            "hmac@example.test",
            _clock.GetUtcNow(),
            overrideCredentials: GoogleTestKeyFixture.CreateHmacCredentials());

        var exception = await Assert.ThrowsAsync<UnauthorizedException>(() => verifier.VerifyAsync(hmacToken, Ct));
        Assert.Equal(ErrorCodes.InvalidToken, exception.Code);
        Assert.Equal(1, retriever.Calls);
    }

    [Fact]
    public async Task VerifyAsync_RealConfigurationManager_RevokedKeyAfterCooldown_Returns401()
    {
        using var initialRsa = RSA.Create(2048);
        using var rotatedRsa = RSA.Create(2048);
        var initialKey = new RsaSecurityKey(initialRsa) { KeyId = "google-kid-initial" };
        var rotatedKey = new RsaSecurityKey(rotatedRsa) { KeyId = "google-kid-rotated" };

        var retriever = new FakeOidcConfigurationRetriever(initialKey);
        using var verifier = new GoogleIdTokenVerifier(
            new GoogleAuthOptions { ClientIds = [GoogleTestKeyFixture.DefaultClientId] },
            retriever,
            new NoOpDocumentRetriever(),
            _clock,
            NullLogger<GoogleIdTokenVerifier>.Instance);

        // 1. Warm cache with initialKey, then serve rotatedKey only on the direct JWKS fetch so
        // _directConfiguration caches rotatedKey while ConfigurationManager's async RequestRefresh()
        // (which uses wall-clock time) never caches the soon-to-be-revoked key
        await verifier.VerifyAsync(
            _keys.CreateIdToken(
                "sub-1",
                "runner1@example.test",
                _clock.GetUtcNow(),
                overrideCredentials: new SigningCredentials(initialKey, SecurityAlgorithms.RsaSha256)),
            Ct);

        retriever.PublishKeyForNextFetchOnly(rotatedKey);
        var rotatedToken = _keys.CreateIdToken(
            "sub-2",
            "runner2@example.test",
            _clock.GetUtcNow(),
            overrideCredentials: new SigningCredentials(rotatedKey, SecurityAlgorithms.RsaSha256));
        var claims = await verifier.VerifyAsync(rotatedToken, Ct);
        Assert.Equal("sub-2", claims.Subject);

        // 2. rotatedKey is no longer in the JWKS; once the 5-minute cooldown elapses,
        // _directConfiguration must refresh and reject tokens signed with the revoked key (401)
        _clock.Advance(GoogleIdTokenVerifier.DirectRefreshCooldown + TimeSpan.FromSeconds(1));

        var exception = await Assert.ThrowsAsync<UnauthorizedException>(() => verifier.VerifyAsync(rotatedToken, Ct));
        Assert.Equal(ErrorCodes.InvalidToken, exception.Code);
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

    private sealed class FakeOidcConfigurationRetriever(SecurityKey initialKey)
        : IConfigurationRetriever<OpenIdConnectConfiguration>
    {
        private readonly Lock _sync = new();
        private readonly List<SecurityKey> _keys = [initialKey];
        private readonly List<SecurityKey> _nextFetchOnlyKeys = [];
        private int _calls;

        public int Calls => Volatile.Read(ref _calls);

        public void PublishKey(SecurityKey key)
        {
            lock (_sync)
            {
                _keys.Add(key);
            }
        }

        public void PublishKeyForNextFetchOnly(SecurityKey key)
        {
            lock (_sync)
            {
                _nextFetchOnlyKeys.Add(key);
            }
        }

        public Task<OpenIdConnectConfiguration> GetConfigurationAsync(
            string address,
            IDocumentRetriever retriever,
            CancellationToken cancel)
        {
            Interlocked.Increment(ref _calls);
            var configuration = new OpenIdConnectConfiguration { Issuer = GoogleTestKeyFixture.DefaultIssuer };
            lock (_sync)
            {
                foreach (var key in _keys)
                {
                    configuration.SigningKeys.Add(key);
                }

                foreach (var key in _nextFetchOnlyKeys)
                {
                    configuration.SigningKeys.Add(key);
                }

                _nextFetchOnlyKeys.Clear();
            }

            return Task.FromResult(configuration);
        }
    }

    private sealed class NoOpDocumentRetriever : IDocumentRetriever
    {
        public Task<string> GetDocumentAsync(string address, CancellationToken cancel) =>
            Task.FromResult("{}");
    }
}
