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
public sealed class GoogleIdTokenVerifier : IGoogleTokenVerifier
{
    private static readonly string[] _validIssuers = ["https://accounts.google.com", "accounts.google.com"];
    private static readonly TimeSpan _clockSkew = TimeSpan.FromSeconds(30);

    private readonly GoogleAuthOptions _options;
    private readonly IConfigurationManager<OpenIdConnectConfiguration> _configurationManager;
    private readonly TimeProvider _clock;
    private readonly ILogger<GoogleIdTokenVerifier> _logger;
    private readonly JsonWebTokenHandler _handler = new() { MapInboundClaims = false };

    public GoogleIdTokenVerifier(
        IOptions<GoogleAuthOptions> options,
        TimeProvider clock,
        ILogger<GoogleIdTokenVerifier> logger)
        : this(options.Value, CreateConfigurationManager(options.Value), clock, logger)
    {
    }

    public GoogleIdTokenVerifier(
        GoogleAuthOptions options,
        IConfigurationManager<OpenIdConnectConfiguration> configurationManager,
        TimeProvider clock,
        ILogger<GoogleIdTokenVerifier> logger)
    {
        _options = options;
        _configurationManager = configurationManager;
        _clock = clock;
        _logger = logger;
    }

    public async Task<GoogleUserClaims> VerifyAsync(string idToken, CancellationToken cancellationToken)
    {
        if (!_options.IsConfigured)
        {
            throw new ServiceUnavailableException("Google Sign-In is not configured on this server.");
        }

        var configuration = await LoadConfigurationAsync(cancellationToken);
        var result = await _handler.ValidateTokenAsync(idToken, BuildValidationParameters(configuration.SigningKeys));

        // Issue #211: when Google rotates its JWKS signing keys, a valid RS256 token arrives with an unknown kid before the
        // 12-hour automatic cache interval elapses. Request a refresh (throttled by ConfigurationManager.RefreshInterval)
        // and retry once against the updated key set
        if (!result.IsValid && ShouldRefreshSigningKeys(result, idToken, configuration.SigningKeys))
        {
            _configurationManager.RequestRefresh();
            configuration = await LoadConfigurationAsync(cancellationToken);
            result = await _handler.ValidateTokenAsync(idToken, BuildValidationParameters(configuration.SigningKeys));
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

    private static ConfigurationManager<OpenIdConnectConfiguration> CreateConfigurationManager(GoogleAuthOptions options) =>
        new(
            options.MetadataAddress,
            new OpenIdConnectConfigurationRetriever(),
            new HttpDocumentRetriever { RequireHttps = true });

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
