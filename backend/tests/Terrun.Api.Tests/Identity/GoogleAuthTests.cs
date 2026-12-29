using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Terrun.Api.Modules.Identity.Services;
using Terrun.Api.Tests.Persistence;
using Terrun.Domain.Errors;
using Terrun.Domain.Identity;
using Terrun.Infrastructure.Persistence;

namespace Terrun.Api.Tests.Identity;

// CTZ-52 (M1, RF-04, LLD §7.1): POST /api/v1/auth/google end-to-end with real RSA OIDC verification, safe linking
// only to verified accounts, Law 172-13 consents on first signup, and security guards
[Collection(MigratedDatabaseCollection.Name)]
public sealed class GoogleAuthTests(MigratedDatabaseFixture database) : IAsyncLifetime
{
    private readonly GoogleTestKeyFixture _keys = new();
    private AuthTestApp _app = null!;

    public ValueTask InitializeAsync()
    {
        _app = CreateApp(clientIds: GoogleTestKeyFixture.DefaultClientId);
        return ValueTask.CompletedTask;
    }

    public async ValueTask DisposeAsync()
    {
        await _app.DisposeAsync();
        _keys.Dispose();
    }

    [Fact]
    public async Task WrongAudienceToken_Returns401InvalidTokenAndAuditsFailure()
    {
        var token = _keys.CreateIdToken(
            $"sub-{Guid.NewGuid():N}",
            AuthTestApp.NewEmail(),
            _app.Clock.GetUtcNow(),
            audience: "wrong-client.apps.googleusercontent.com");

        var response = await PostGoogleAsync(_app, new { idToken = token });

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
        Assert.Equal(ErrorCodes.InvalidToken, await AuthTestApp.CodeOfAsync(response));

        var hasAudit = await _app.QueryAsync(db =>
            db.AuditLogs.AnyAsync(a => a.Action == AuditTrail.LoginFailed, AuthTestApp.Ct));
        Assert.True(hasAudit);
    }

    [Fact]
    public async Task NewRunner_RequiresConsentsThenCreatesVerifiedAccountAndSignsInAgainWithoutConsents()
    {
        var sub = $"sub-{Guid.NewGuid():N}";
        var email = AuthTestApp.NewEmail();
        var token = _keys.CreateIdToken(sub, email, _app.Clock.GetUtcNow(), name: "Carlos Runner");

        // First-time signup without consents -> 400 CONSENT_REQUIRED
        var noConsents = await PostGoogleAsync(_app, new { idToken = token });
        Assert.Equal(HttpStatusCode.BadRequest, noConsents.StatusCode);
        Assert.Equal(ErrorCodes.ConsentRequired, await AuthTestApp.CodeOfAsync(noConsents));

        // With current legal consents -> 200 OK and creates verified passwordless account
        var legalIds = await _app.CurrentLegalDocumentIdsAsync();
        var signup = await PostGoogleAsync(_app, new
        {
            idToken = token,
            acceptedLegalDocumentIds = legalIds,
            appVersion = "0.1.0",
            device = "Pixel 6",
        });
        Assert.Equal(HttpStatusCode.OK, signup.StatusCode);
        var created = await signup.Content.ReadFromJsonAsync<JsonElement>(AuthTestApp.Ct);
        var userId = created.GetProperty("user").GetProperty("id").GetGuid();
        var generatedHandle = created.GetProperty("user").GetProperty("handle").GetString();
        Assert.Equal(email, created.GetProperty("user").GetProperty("email").GetString());
        Assert.NotNull(generatedHandle);
        Assert.Matches("^corredor_[a-z0-9]{6}$", generatedHandle);
        Assert.DoesNotContain(email.Split('@')[0], generatedHandle, StringComparison.OrdinalIgnoreCase);
        Assert.True(created.GetProperty("user").GetProperty("isEmailVerified").GetBoolean());
        Assert.False(string.IsNullOrWhiteSpace(created.GetProperty("accessToken").GetString()));

        var dbState = await _app.QueryAsync(async db => new
        {
            User = await db.Users.SingleAsync(u => u.Id == userId, AuthTestApp.Ct),
            Link = await db.ExternalLogins.SingleAsync(e => e.UserId == userId, AuthTestApp.Ct),
            ConsentsCount = await db.Consents.CountAsync(c => c.UserId == userId, AuthTestApp.Ct),
        });
        Assert.Null(dbState.User.PasswordHash);
        Assert.True(dbState.User.IsEmailVerified);
        Assert.Equal(LoginProvider.Google, dbState.Link.Provider);
        Assert.Equal(sub, dbState.Link.Subject);
        Assert.Equal(legalIds.Length, dbState.ConsentsCount);

        // Subsequent sign-in with same Google sub succeeds WITHOUT sending consents again
        var returning = await PostGoogleAsync(_app, new { idToken = token });
        Assert.Equal(HttpStatusCode.OK, returning.StatusCode);
        var returned = await returning.Content.ReadFromJsonAsync<JsonElement>(AuthTestApp.Ct);
        Assert.Equal(userId, returned.GetProperty("user").GetProperty("id").GetGuid());
    }

    [Fact]
    public async Task NewRunner_NeverLeaksEmailIntoGeneratedHandleOrFallbackDisplayName()
    {
        var legalIds = await _app.CurrentLegalDocumentIdsAsync();

        // 1. Null Google `name` claim -> neutral handle `corredor_xxxxxx` and fallback displayName `Corredor`
        var secretLocalA = $"secreto.correo.{Guid.NewGuid():N}"[..26];
        var emailA = $"{secretLocalA}@terrun.test";
        var tokenA = _keys.CreateIdToken($"sub-{Guid.NewGuid():N}", emailA, _app.Clock.GetUtcNow(), name: null);

        var signupA = await PostGoogleAsync(_app, new { idToken = tokenA, acceptedLegalDocumentIds = legalIds });
        Assert.Equal(HttpStatusCode.OK, signupA.StatusCode);
        var userA = (await signupA.Content.ReadFromJsonAsync<JsonElement>(AuthTestApp.Ct)).GetProperty("user");
        var handleA = userA.GetProperty("handle").GetString()!;
        var displayNameA = userA.GetProperty("displayName").GetString()!;

        Assert.Matches("^corredor_[a-z0-9]{6}$", handleA);
        Assert.Equal("Corredor", displayNameA);
        Assert.DoesNotContain("secreto", handleA, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("secreto", displayNameA, StringComparison.OrdinalIgnoreCase);

        // 2. Google `name` claim set to the email address itself -> still sanitized to `Corredor`, zero email leak
        var secretLocalB = $"privado.personal.{Guid.NewGuid():N}"[..26];
        var emailB = $"{secretLocalB}@terrun.test";
        var tokenB = _keys.CreateIdToken($"sub-{Guid.NewGuid():N}", emailB, _app.Clock.GetUtcNow(), name: emailB);

        var signupB = await PostGoogleAsync(_app, new { idToken = tokenB, acceptedLegalDocumentIds = legalIds });
        Assert.Equal(HttpStatusCode.OK, signupB.StatusCode);
        var userB = (await signupB.Content.ReadFromJsonAsync<JsonElement>(AuthTestApp.Ct)).GetProperty("user");
        var handleB = userB.GetProperty("handle").GetString()!;
        var displayNameB = userB.GetProperty("displayName").GetString()!;

        Assert.Matches("^corredor_[a-z0-9]{6}$", handleB);
        Assert.NotEqual(handleA, handleB);
        Assert.Equal("Corredor", displayNameB);
        Assert.DoesNotContain("privado", handleB, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("privado", displayNameB, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task ExistingVerifiedAccount_LinksGoogleLoginAndPreservesUserIdAndHandle()
    {
        var email = AuthTestApp.NewEmail();
        var handle = AuthTestApp.NewHandle();
        var registered = await _app.RegisterAsync(email, handle: handle);
        registered.EnsureSuccessStatusCode();
        var originalUser = (await registered.Content.ReadFromJsonAsync<JsonElement>(AuthTestApp.Ct)).GetProperty("user");
        var originalId = originalUser.GetProperty("id").GetGuid();

        var verify = await _app.VerifyAsync(email, _app.LastCodeFor(email));
        verify.EnsureSuccessStatusCode();

        var sub = $"sub-{Guid.NewGuid():N}";
        var token = _keys.CreateIdToken(sub, email, _app.Clock.GetUtcNow());

        // No consents required because account already exists and is verified
        var linked = await PostGoogleAsync(_app, new { idToken = token });
        Assert.Equal(HttpStatusCode.OK, linked.StatusCode);
        var session = await linked.Content.ReadFromJsonAsync<JsonElement>(AuthTestApp.Ct);
        Assert.Equal(originalId, session.GetProperty("user").GetProperty("id").GetGuid());
        Assert.Equal(handle, session.GetProperty("user").GetProperty("handle").GetString());

        var externalExists = await _app.QueryAsync(db =>
            db.ExternalLogins.AnyAsync(e => e.UserId == originalId && e.Provider == LoginProvider.Google && e.Subject == sub, AuthTestApp.Ct));
        Assert.True(externalExists);
    }

    [Fact]
    public async Task ExistingUnverifiedAccount_RefusesLinkWith403EmailNotVerified()
    {
        var email = AuthTestApp.NewEmail();
        var registered = await _app.RegisterAsync(email);
        registered.EnsureSuccessStatusCode();
        var originalId = (await registered.Content.ReadFromJsonAsync<JsonElement>(AuthTestApp.Ct))
            .GetProperty("user").GetProperty("id").GetGuid();

        var token = _keys.CreateIdToken($"sub-{Guid.NewGuid():N}", email, _app.Clock.GetUtcNow());
        var response = await PostGoogleAsync(_app, new { idToken = token });

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
        Assert.Equal(ErrorCodes.EmailNotVerified, await AuthTestApp.CodeOfAsync(response));

        // Security invariant: no ExternalLogin row was created for the unverified account
        var externalExists = await _app.QueryAsync(db =>
            db.ExternalLogins.AnyAsync(e => e.UserId == originalId, AuthTestApp.Ct));
        Assert.False(externalExists);
    }

    [Fact]
    public async Task SuspendedAndDeletedAccounts_AreBlocked()
    {
        var email = AuthTestApp.NewEmail();
        var sub = $"sub-{Guid.NewGuid():N}";
        var token = _keys.CreateIdToken(sub, email, _app.Clock.GetUtcNow());
        var legalIds = await _app.CurrentLegalDocumentIdsAsync();

        var signup = await PostGoogleAsync(_app, new { idToken = token, acceptedLegalDocumentIds = legalIds });
        signup.EnsureSuccessStatusCode();
        var userId = (await signup.Content.ReadFromJsonAsync<JsonElement>(AuthTestApp.Ct))
            .GetProperty("user").GetProperty("id").GetGuid();

        // Suspend account -> 403 USER_SUSPENDED
        await _app.QueryAsync(async db =>
        {
            var user = await db.Users.SingleAsync(u => u.Id == userId, AuthTestApp.Ct);
            user.Status = UserStatus.Suspended;
            await db.SaveChangesAsync(AuthTestApp.Ct);
            return 0;
        });

        var suspendedResponse = await PostGoogleAsync(_app, new { idToken = token });
        Assert.Equal(HttpStatusCode.Forbidden, suspendedResponse.StatusCode);
        Assert.Equal(ErrorCodes.UserSuspended, await AuthTestApp.CodeOfAsync(suspendedResponse));

        // Delete account -> 401 INVALID_TOKEN
        await _app.QueryAsync(async db =>
        {
            var user = await db.Users.SingleAsync(u => u.Id == userId, AuthTestApp.Ct);
            user.Status = UserStatus.Deleted;
            await db.SaveChangesAsync(AuthTestApp.Ct);
            return 0;
        });

        var deletedResponse = await PostGoogleAsync(_app, new { idToken = token });
        Assert.Equal(HttpStatusCode.Unauthorized, deletedResponse.StatusCode);
        Assert.Equal(ErrorCodes.InvalidToken, await AuthTestApp.CodeOfAsync(deletedResponse));
    }

    [Fact]
    public async Task MissingIdToken_Returns400ValidationError_AndUnconfiguredServer_Returns503()
    {
        using var emptyBody = new StringContent("{}", Encoding.UTF8, "application/json");
        var missing = await _app.Client.PostAsync("/api/v1/auth/google", emptyBody, AuthTestApp.Ct);
        Assert.Equal(HttpStatusCode.BadRequest, missing.StatusCode);
        Assert.Equal(ErrorCodes.ValidationError, await AuthTestApp.CodeOfAsync(missing));

        await using var unconfiguredApp = CreateApp(clientIds: null);
        var token = _keys.CreateIdToken($"sub-{Guid.NewGuid():N}", AuthTestApp.NewEmail(), unconfiguredApp.Clock.GetUtcNow());
        var unavailable = await PostGoogleAsync(unconfiguredApp, new { idToken = token });
        Assert.Equal(HttpStatusCode.ServiceUnavailable, unavailable.StatusCode);
        Assert.Equal(ErrorCodes.ServiceUnavailable, await AuthTestApp.CodeOfAsync(unavailable));
    }

    private AuthTestApp CreateApp(string? clientIds) =>
        new(
            database,
            services: collection =>
            {
                collection.AddSingleton<IGoogleTokenVerifier>(provider => new GoogleIdTokenVerifier(
                    provider.GetRequiredService<IOptions<GoogleAuthOptions>>().Value,
                    _keys.ConfigurationManager,
                    provider.GetRequiredService<TimeProvider>(),
                    provider.GetRequiredService<ILogger<GoogleIdTokenVerifier>>()));
            },
            settings: clientIds is null ? null : new Dictionary<string, string?> { ["Google:ClientIds"] = clientIds });

    private static Task<HttpResponseMessage> PostGoogleAsync(AuthTestApp app, object payload) =>
        app.Client.PostAsJsonAsync("/api/v1/auth/google", payload, AuthTestApp.Ct);
}
