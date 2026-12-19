using System.Security.Cryptography;
using System.Text;
using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Protocols;
using Microsoft.IdentityModel.Protocols.OpenIdConnect;
using Microsoft.IdentityModel.Tokens;

namespace Terrun.Api.Tests.Identity;

// Real RSA-2048 OIDC signing fixture so CTZ-52 tests exercise the real GoogleIdTokenVerifier without touching the network
internal sealed class GoogleTestKeyFixture : IDisposable
{
    public const string DefaultClientId = "terrun-mobile-test.apps.googleusercontent.com";
    public const string DefaultIssuer = "https://accounts.google.com";

    private readonly RSA _rsa = RSA.Create(2048);
    private readonly RsaSecurityKey _signingKey;

    public GoogleTestKeyFixture()
    {
        _signingKey = new RsaSecurityKey(_rsa) { KeyId = "google-test-kid-1" };
        ConfigurationManager = new StaticOidcConfigurationManager(_signingKey);
    }

    public IConfigurationManager<OpenIdConnectConfiguration> ConfigurationManager { get; }

    public string CreateIdToken(
        string subject,
        string email,
        DateTimeOffset now,
        string audience = DefaultClientId,
        string issuer = DefaultIssuer,
        bool? emailVerified = true,
        string? name = "Runner Google",
        TimeSpan? lifetime = null,
        SigningCredentials? overrideCredentials = null)
    {
        var claims = new Dictionary<string, object>
        {
            [JwtRegisteredClaimNames.Sub] = subject,
            [JwtRegisteredClaimNames.Email] = email,
        };
        if (emailVerified.HasValue)
        {
            claims["email_verified"] = emailVerified.Value;
        }

        if (name is not null)
        {
            claims["name"] = name;
        }

        var descriptor = new SecurityTokenDescriptor
        {
            Issuer = issuer,
            Audience = audience,
            Claims = claims,
            IssuedAt = now.UtcDateTime,
            NotBefore = now.UtcDateTime,
            Expires = (now + (lifetime ?? TimeSpan.FromMinutes(15))).UtcDateTime,
            SigningCredentials = overrideCredentials ?? new SigningCredentials(_signingKey, SecurityAlgorithms.RsaSha256),
        };

        return new JsonWebTokenHandler().CreateToken(descriptor);
    }

    public static SigningCredentials CreateDifferentRsaCredentials()
    {
        var otherRsa = RSA.Create(2048);
        return new SigningCredentials(new RsaSecurityKey(otherRsa) { KeyId = "attacker-kid" }, SecurityAlgorithms.RsaSha256);
    }

    public static SigningCredentials CreateHmacCredentials() =>
        new(
            new SymmetricSecurityKey(Encoding.UTF8.GetBytes("hmac-confusion-attack-key-0123456789abcdef")),
            SecurityAlgorithms.HmacSha256);

    public void Dispose() => _rsa.Dispose();

    private sealed class StaticOidcConfigurationManager(SecurityKey signingKey) : IConfigurationManager<OpenIdConnectConfiguration>
    {
        public Task<OpenIdConnectConfiguration> GetConfigurationAsync(CancellationToken cancel)
        {
            var configuration = new OpenIdConnectConfiguration { Issuer = DefaultIssuer };
            configuration.SigningKeys.Add(signingKey);
            return Task.FromResult(configuration);
        }

        public void RequestRefresh()
        {
        }
    }
}
