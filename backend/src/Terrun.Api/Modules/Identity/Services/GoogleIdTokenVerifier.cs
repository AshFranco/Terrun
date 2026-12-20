using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Protocols;
using Microsoft.IdentityModel.Protocols.OpenIdConnect;
using Microsoft.IdentityModel.Tokens;
using Terrun.Api.Modules.Identity.Validators;
using Terrun.Domain.Errors;

namespace Terrun.Api.Modules.Identity.Services;

public sealed record GoogleUserClaims(string Subject, string Email, bool EmailVerified, string? DisplayName);

public interface IGoogleTokenVerifier
{
    Task<GoogleUserClaims> VerifyAsync(string idToken, CancellationToken cancellationToken);
}

// LLD §7.1 (RF-04, CTZ-52): validates RS256 signature against Google OIDC JWKS, aud (configured client IDs), iss, exp
// and email_verified=true. Never trusts client-decoded claims or unverified Google emails
public sealed class GoogleIdTokenVerifier : IGoogleTokenVerifier, IDisposable
{
    public static readonly TimeSpan DirectRefreshCooldown = TimeSpan.FromMinutes(5);

    private static readonly string[] _validIssuers = ["https://accounts.google.com", "accounts.google.com"];
    private static readonly TimeSpan _clockSkew = TimeSpan.FromSeconds(30);

    private readonly GoogleAuthOptions _options;
    private readonly IConfigurationManager<OpenIdConnectConfiguration> _configurationManager;
    private readonly IConfigurationRetriever<OpenIdConnectConfiguration>? _retriever;
    private readonly IDocumentRetriever? _documentRetriever;
    private readonly TimeProvider _clock;
    private readonly ILogger<GoogleIdTokenVerifier> _logger;
    private readonly JsonWebTokenHandler _handler = new() { MapInboundClaims = false };
    private readonly SemaphoreSlim _directRefreshLock = new(1, 1);

    private DateTimeOffset? _lastDirectRefreshAt;
    private OpenIdConnectConfiguration? _directConfiguration;

    public GoogleIdTokenVerifier(
        IOptions<GoogleAuthOptions> options,
        TimeProvider clock,
        ILogger<GoogleIdTokenVerifier> logger)
        : this(
            options.Value,
            new OpenIdConnectConfigurationRetriever(),
            new HttpDocumentRetriever { RequireHttps = true },
            clock,
            logger)
    {
    }

    public GoogleIdTokenVerifier(
        GoogleAuthOptions options,
        IConfigurationRetriever<OpenIdConnectConfiguration> retriever,
        IDocumentRetriever documentRetriever,
        TimeProvider clock,
        ILogger<GoogleIdTokenVerifier> logger)
        : this(
            options,
            new ConfigurationManager<OpenIdConnectConfiguration>(options.MetadataAddress, retriever, documentRetriever),
            retriever,
            documentRetriever,
            clock,
            logger)
    {
    }

    public GoogleIdTokenVerifier(
        GoogleAuthOptions options,
        IConfigurationManager<OpenIdConnectConfiguration> configurationManager,
        TimeProvider clock,
        ILogger<GoogleIdTokenVerifier> logger)
        : this(options, configurationManager, retriever: null, documentRetriever: null, clock, logger)
    {
    }

    private GoogleIdTokenVerifier(
        GoogleAuthOptions options,
        IConfigurationManager<OpenIdConnectConfiguration> configurationManager,
        IConfigurationRetriever<OpenIdConnectConfiguration>? retriever,
        IDocumentRetriever? documentRetriever,
        TimeProvider clock,
        ILogger<GoogleIdTokenVerifier> logger)
    {
        _options = options;
        _configurationManager = configurationManager;
        _retriever = retriever;
        _documentRetriever = documentRetriever;
        _clock = clock;
        _logger = logger;
    }

    public void Dispose() => _directRefreshLock.Dispose();

    public async Task<GoogleUserClaims> VerifyAsync(string idToken, CancellationToken cancellationToken)
    {
        if (!_options.IsConfigured)
        {
            throw new ServiceUnavailableException("Google Sign-In is not configured on this server.");
        }

        var configuration = await LoadConfigurationAsync(cancellationToken);
        var initialKeys = MergeSigningKeys(configuration.SigningKeys, Volatile.Read(ref _directConfiguration)?.SigningKeys);
        var result = await _handler.ValidateTokenAsync(idToken, BuildValidationParameters(initialKeys));

        // Issue #211: in IdentityModel 8.x, ConfigurationManager.GetConfigurationAsync() returns the cached keys
        // immediately after RequestRefresh() while refreshing asynchronously in the background. On an unknown RS256
        // kid, fetch the JWKS directly (rate-limited to once per 5 minutes under a SemaphoreSlim) so the very first
        // sign-in after key rotation succeeds, then trigger RequestRefresh() to sync the ConfigurationManager cache
        if (!result.IsValid && ShouldRefreshSigningKeys(result, idToken, initialKeys))
        {
            var refreshed = await TryFetchDirectConfigurationAsync(cancellationToken);
            if (refreshed is not null)
            {
                result = await _handler.ValidateTokenAsync(idToken, BuildValidationParameters(refreshed.SigningKeys));
            }
        }

        if (!result.IsValid)
        {
            throw InvalidToken();
        }

        var subject = ReadStringClaim(result.Claims, JwtRegisteredClaimNames.Sub);
        var email = ReadStringClaim(result.Claims, JwtRegisteredClaimNames.Email);
        var emailVerified = ReadBooleanClaim(result.Claims, "email_verified");
        var displayName = ReadStringClaim(result.Claims, "name");

        if (string.IsNullOrWhiteSpace(subject)
            || subject.Length > 255
            || string.IsNullOrWhiteSpace(email)
            || email.Length > AuthRules.EmailMaxLength
            || !emailVerified)
        {
            throw InvalidToken();
        }

        return new GoogleUserClaims(
            subject.Trim(),
            email.Trim(),
            EmailVerified: true,
            string.IsNullOrWhiteSpace(displayName) ? null : displayName.Trim());
    }

    private async Task<OpenIdConnectConfiguration> LoadConfigurationAsync(CancellationToken cancellationToken)
    {
        try
        {
            return await _configurationManager.GetConfigurationAsync(cancellationToken);
        }
        catch (Exception exception) when (exception is not OperationCanceledException)
        {
            _logger.LogWarning(exception, "Could not retrieve Google OIDC discovery metadata.");
            throw new ServiceUnavailableException("Google Sign-In is temporarily unavailable.", exception);
        }
    }

    private async Task<OpenIdConnectConfiguration?> TryFetchDirectConfigurationAsync(CancellationToken cancellationToken)
    {
        if (_retriever is null || _documentRetriever is null)
        {
            return null;
        }

        await _directRefreshLock.WaitAsync(cancellationToken);
        try
        {
            var now = _clock.GetUtcNow();
            if (_lastDirectRefreshAt is { } lastRefresh && now - lastRefresh < DirectRefreshCooldown)
            {
                return _directConfiguration;
            }

            _lastDirectRefreshAt = now;
            OpenIdConnectConfiguration fresh;
            try
            {
                fresh = await _retriever.GetConfigurationAsync(_options.MetadataAddress, _documentRetriever, cancellationToken);
            }
            catch (Exception exception) when (exception is not OperationCanceledException)
            {
                _logger.LogWarning(exception, "Could not directly refresh Google OIDC discovery metadata.");
                throw new ServiceUnavailableException("Google Sign-In is temporarily unavailable.", exception);
            }

            Volatile.Write(ref _directConfiguration, fresh);
            _configurationManager.RequestRefresh();
            return fresh;
        }
        finally
        {
            _directRefreshLock.Release();
        }
    }

    private static ICollection<SecurityKey> MergeSigningKeys(
        ICollection<SecurityKey> primary,
        ICollection<SecurityKey>? secondary)
    {
        if (secondary is null || secondary.Count == 0)
        {
            return primary;
        }

        var merged = new List<SecurityKey>(primary.Count + secondary.Count);
        merged.AddRange(primary);
        foreach (var key in secondary)
        {
            if (!merged.Any(existing => string.Equals(existing.KeyId, key.KeyId, StringComparison.Ordinal)))
            {
                merged.Add(key);
            }
        }

        return merged;
    }

    private TokenValidationParameters BuildValidationParameters(ICollection<SecurityKey> signingKeys) =>
        new()
        {
            ValidateIssuerSigningKey = true,
            IssuerSigningKeys = signingKeys,
            ValidateIssuer = true,
            ValidIssuers = _validIssuers,
            ValidateAudience = true,
            ValidAudiences = _options.ClientIds,
            ValidateLifetime = true,
            RequireExpirationTime = true,
            RequireSignedTokens = true,
            ValidAlgorithms = [SecurityAlgorithms.RsaSha256],
            ClockSkew = _clockSkew,
            LifetimeValidator = (notBefore, expires, _, _) => IsWithinLifetime(notBefore, expires),
        };

    private bool ShouldRefreshSigningKeys(TokenValidationResult result, string idToken, ICollection<SecurityKey> cachedKeys)
    {
        if (!_handler.CanReadToken(idToken))
        {
            return false;
        }

        var jwt = _handler.ReadJsonWebToken(idToken);
        if (!string.Equals(jwt.Alg, SecurityAlgorithms.RsaSha256, StringComparison.Ordinal)
            || string.IsNullOrWhiteSpace(jwt.Kid))
        {
            return false;
        }

        return result.Exception is SecurityTokenSignatureKeyNotFoundException
            || !cachedKeys.Any(key => string.Equals(key.KeyId, jwt.Kid, StringComparison.Ordinal));
    }

    private bool IsWithinLifetime(DateTime? notBefore, DateTime? expires)
    {
        var now = _clock.GetUtcNow().UtcDateTime;
        if (!expires.HasValue || now > expires.Value + _clockSkew)
        {
            return false;
        }

        return !notBefore.HasValue || now >= notBefore.Value - _clockSkew;
    }

    private static string? ReadStringClaim(IDictionary<string, object> claims, string name) =>
        claims.TryGetValue(name, out var value) ? value?.ToString() : null;

    private static bool ReadBooleanClaim(IDictionary<string, object> claims, string name)
    {
        if (!claims.TryGetValue(name, out var value) || value is null)
        {
            return false;
        }

        return value switch
        {
            bool flag => flag,
            string text => string.Equals(text, "true", StringComparison.OrdinalIgnoreCase),
            _ => false,
        };
    }

    private static UnauthorizedException InvalidToken() =>
        new(ErrorCodes.InvalidToken, "The Google ID token is not valid.");
}
