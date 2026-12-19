using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Terrun.Api.Tests.Persistence;
using Terrun.Domain.Identity;
using Terrun.Infrastructure.Email;

namespace Terrun.Api.Tests.Identity;

// CTZ-15 (RF-03, LLD §2.3, §3.2, §7.1, §7.3, D-26): password recovery and reset security suite
[Collection(MigratedDatabaseCollection.Name)]
public sealed class PasswordResetTests(MigratedDatabaseFixture database) : IAsyncLifetime
{
    private const string _newStrongPassword = "Nuevo-Mirador-2026!Seguro";

    private AuthTestApp _app = null!;

    public ValueTask InitializeAsync()
    {
        _app = new AuthTestApp(database);
        return ValueTask.CompletedTask;
    }

    public ValueTask DisposeAsync() => _app.DisposeAsync();

    [Fact]
    public async Task ForgotPassword_ExistingEmail_Returns202SendsSixDigitCodeAndStoresOnlyHash()
    {
        var email = AuthTestApp.NewEmail();
        await _app.RegisterOkAsync(email);

        var response = await _app.ForgotPasswordAsync($"  {email.ToUpperInvariant()}  ");

        Assert.Equal(HttpStatusCode.Accepted, response.StatusCode);
        var code = _app.LastResetCodeFor(email);
        Assert.Equal(6, code.Length);

        var storedToken = await _app.QueryAsync(db => db.VerificationTokens
            .AsNoTracking()
            .SingleAsync(t => t.Type == TokenType.PasswordReset && db.Users.Any(u => u.Id == t.UserId && u.Email == email), AuthTestApp.Ct));
        Assert.Equal(32, storedToken.TokenHash.Length);
        Assert.NotEqual(Encoding.UTF8.GetBytes(code), storedToken.TokenHash);
        Assert.InRange((storedToken.ExpiresAt - _app.Clock.GetUtcNow().AddHours(1)).Duration(), TimeSpan.Zero, TimeSpan.FromMilliseconds(1));
        Assert.Equal(1, await CountAuditAsync(email, "password_reset_requested"));
    }

    [Fact]
    public async Task ForgotPassword_UnknownSuspendedOrDeletedAccount_Returns202AndSendsNothing()
    {
        var suspendedEmail = AuthTestApp.NewEmail();
        var deletedEmail = AuthTestApp.NewEmail();
        await _app.RegisterOkAsync(suspendedEmail);
        await _app.RegisterOkAsync(deletedEmail);
        await SetStatusAsync(suspendedEmail, UserStatus.Suspended);
        await SetStatusAsync(deletedEmail, UserStatus.Deleted);
        var before = _app.Mailbox.Messages.Count;

        var unknownResponse = await _app.ForgotPasswordAsync(AuthTestApp.NewEmail());
        var suspendedResponse = await _app.ForgotPasswordAsync(suspendedEmail);
        var deletedResponse = await _app.ForgotPasswordAsync(deletedEmail);

        Assert.Equal(HttpStatusCode.Accepted, unknownResponse.StatusCode);
        Assert.Equal(HttpStatusCode.Accepted, suspendedResponse.StatusCode);
        Assert.Equal(HttpStatusCode.Accepted, deletedResponse.StatusCode);
        Assert.Equal(before, _app.Mailbox.Messages.Count);
    }

    [Fact]
    public async Task ForgotPassword_WhenEmailSenderThrows_StillReturns202WithoutLeakingAccountExistence()
    {
        await using var failingApp = new AuthTestApp(
            database,
            services => services.AddScoped<IEmailSender, ThrowingEmailSender>());
        var email = AuthTestApp.NewEmail();
        await failingApp.RegisterOkAsync(email);

        var existingResponse = await failingApp.ForgotPasswordAsync(email);
        var unknownResponse = await failingApp.ForgotPasswordAsync(AuthTestApp.NewEmail());

        Assert.Equal(HttpStatusCode.Accepted, existingResponse.StatusCode);
        Assert.Equal(HttpStatusCode.Accepted, unknownResponse.StatusCode);
    }

    [Fact]
    public async Task ForgotPassword_DisplayNameWithHtml_HtmlEncodesNameInEmailBody()
    {
        var email = AuthTestApp.NewEmail();
        var register = await _app.Client.PostAsJsonAsync("/api/v1/auth/register", new
        {
            email,
            password = AuthTestApp.StrongPassword,
            displayName = "<script>alert(1)</script>",
            handle = AuthTestApp.NewHandle(),
            acceptedLegalDocumentIds = await _app.CurrentLegalDocumentIdsAsync(),
        }, AuthTestApp.Ct);
        register.EnsureSuccessStatusCode();

        var response = await _app.ForgotPasswordAsync(email);

        Assert.Equal(HttpStatusCode.Accepted, response.StatusCode);
        var message = _app.Mailbox.Messages.Last(m => m.To == email && m.Kind == EmailKind.PasswordReset);
        Assert.DoesNotContain("<script>", message.HtmlBody, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("&lt;script&gt;alert(1)&lt;/script&gt;", message.HtmlBody, StringComparison.Ordinal);
    }

    [Fact]
    public async Task ForgotPassword_ConcurrentBurstAndCooldown_SendsOnlyOneCodeAndPreservesEmailVerificationCode()
    {
        var email = AuthTestApp.NewEmail();
        await _app.RegisterOkAsync(email);
        var verificationCode = _app.LastCodeFor(email);

        var burst = await Task.WhenAll(Enumerable.Range(0, 5).Select(_ => _app.ForgotPasswordAsync(email)));
        Assert.All(burst, r => Assert.Equal(HttpStatusCode.Accepted, r.StatusCode));
        Assert.Equal(1, _app.Mailbox.Messages.Count(m => m.To == email && m.Kind == EmailKind.PasswordReset));
        var firstResetCode = _app.LastResetCodeFor(email);

        // Requesting a password reset must not invalidate a pending email verification code
        Assert.Equal(HttpStatusCode.NoContent, (await _app.VerifyAsync(email, verificationCode)).StatusCode);

        _app.Clock.Advance(TimeSpan.FromSeconds(61));
        Assert.Equal(HttpStatusCode.Accepted, (await _app.ForgotPasswordAsync(email)).StatusCode);
        Assert.Equal(2, _app.Mailbox.Messages.Count(m => m.To == email && m.Kind == EmailKind.PasswordReset));
        var secondResetCode = _app.LastResetCodeFor(email);

        if (firstResetCode != secondResetCode)
        {
            Assert.Equal("VERIFICATION_CODE_INVALID", await AuthTestApp.CodeOfAsync(await _app.ResetPasswordAsync(email, firstResetCode, _newStrongPassword)));
        }

        Assert.Equal(HttpStatusCode.NoContent, (await _app.ResetPasswordAsync(email, secondResetCode, _newStrongPassword)).StatusCode);
    }

    [Fact]
    public async Task ResetPassword_ValidCode_UpdatesPasswordRevokesAllSessionsAndCutsActiveAccessTokens()
    {
        var email = AuthTestApp.NewEmail();
        var deviceASession = await _app.RegisterOkAsync(email);
        var deviceARotated = await (await _app.RefreshAsync(Token(deviceASession, "refreshToken")))
            .Content.ReadFromJsonAsync<JsonElement>(AuthTestApp.Ct);
        var deviceBSession = await (await _app.LoginAsync(email))
            .Content.ReadFromJsonAsync<JsonElement>(AuthTestApp.Ct);

        await _app.ForgotPasswordAsync(email);
        var code = _app.LastResetCodeFor(email);

        var resetResponse = await _app.ResetPasswordAsync(email, code, _newStrongPassword);

        Assert.Equal(HttpStatusCode.NoContent, resetResponse.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await _app.LoginAsync(email, AuthTestApp.StrongPassword)).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await _app.LoginAsync(email, _newStrongPassword)).StatusCode);

        // Every existing refresh token across devices and families is revoked
        Assert.Equal(HttpStatusCode.Unauthorized, (await _app.RefreshAsync(Token(deviceARotated, "refreshToken"))).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await _app.RefreshAsync(Token(deviceBSession, "refreshToken"))).StatusCode);

        // Unexpired 15-minute access tokens fail immediately because security_version increased
        using var staleMeRequest = new HttpRequestMessage(HttpMethod.Get, "/api/v1/me");
        staleMeRequest.Headers.Authorization = new AuthenticationHeaderValue("Bearer", Token(deviceBSession, "accessToken"));
        var staleMeResponse = await _app.Client.SendAsync(staleMeRequest, AuthTestApp.Ct);
        Assert.Equal(HttpStatusCode.Unauthorized, staleMeResponse.StatusCode);
        Assert.Equal("INVALID_TOKEN", await AuthTestApp.CodeOfAsync(staleMeResponse));

        Assert.Equal(1, await CountAuditAsync(email, "password_reset"));
    }

    [Fact]
    public async Task ResetPassword_ConcurrentReplayOfSameCode_SucceedsOnlyOnce()
    {
        var email = AuthTestApp.NewEmail();
        await _app.RegisterOkAsync(email);
        await _app.ForgotPasswordAsync(email);
        var code = _app.LastResetCodeFor(email);

        var outcomes = await Task.WhenAll(
            _app.ResetPasswordAsync(email, code, _newStrongPassword),
            _app.ResetPasswordAsync(email, code, "Otro-Parque-Iberoamerica-2026!"));

        Assert.Single(outcomes, r => r.StatusCode == HttpStatusCode.NoContent);
        var rejected = Assert.Single(outcomes, r => r.StatusCode == HttpStatusCode.BadRequest);
        Assert.Equal("VERIFICATION_CODE_INVALID", await AuthTestApp.CodeOfAsync(rejected));

        // Subsequent sequential reuse also fails
        var thirdAttempt = await _app.ResetPasswordAsync(email, code, _newStrongPassword);
        Assert.Equal(HttpStatusCode.BadRequest, thirdAttempt.StatusCode);
        Assert.Equal("VERIFICATION_CODE_INVALID", await AuthTestApp.CodeOfAsync(thirdAttempt));
    }

    [Fact]
    public async Task ResetPassword_AfterOneHour_IsRejected()
    {
        var email = AuthTestApp.NewEmail();
        await _app.RegisterOkAsync(email);
        await _app.ForgotPasswordAsync(email);
        var code = _app.LastResetCodeFor(email);
        _app.Clock.Advance(TimeSpan.FromHours(1) + TimeSpan.FromSeconds(1));

        var response = await _app.ResetPasswordAsync(email, code, _newStrongPassword);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal("VERIFICATION_CODE_INVALID", await AuthTestApp.CodeOfAsync(response));
        Assert.Equal(HttpStatusCode.OK, (await _app.LoginAsync(email, AuthTestApp.StrongPassword)).StatusCode);
    }

    [Fact]
    public async Task ResetPassword_ConcurrentWrongCodes_LocksAtFiveAttemptsAndRejectsRightCodeAfterward()
    {
        var email = AuthTestApp.NewEmail();
        await _app.RegisterOkAsync(email);
        await _app.ForgotPasswordAsync(email);
        var rightCode = _app.LastResetCodeFor(email);
        var wrongCode = rightCode == "000000" ? "111111" : "000000";

        var wrongOutcomes = await Task.WhenAll(
            Enumerable.Range(0, 8).Select(_ => _app.ResetPasswordAsync(email, wrongCode, _newStrongPassword)));
        Assert.All(wrongOutcomes, r => Assert.Equal(HttpStatusCode.BadRequest, r.StatusCode));

        var afterLockout = await _app.ResetPasswordAsync(email, rightCode, _newStrongPassword);
        Assert.Equal(HttpStatusCode.BadRequest, afterLockout.StatusCode);
        Assert.Equal("VERIFICATION_CODE_INVALID", await AuthTestApp.CodeOfAsync(afterLockout));

        var attempts = await _app.QueryAsync(db => db.VerificationTokens
            .Where(t => t.Type == TokenType.PasswordReset && db.Users.Any(u => u.Id == t.UserId && u.Email == email))
            .Select(t => t.AttemptCount)
            .SingleAsync(AuthTestApp.Ct));
        Assert.Equal((short)5, attempts);
    }

    [Fact]
    public async Task ResetPassword_CrossPurposeCode_RejectsEmailVerificationCodeAndViceVersa()
    {
        var email = AuthTestApp.NewEmail();
        await _app.RegisterOkAsync(email);
        var emailVerificationCode = _app.LastCodeFor(email);
        await _app.ForgotPasswordAsync(email);
        var passwordResetCode = _app.LastResetCodeFor(email);

        if (emailVerificationCode != passwordResetCode)
        {
            var verifyWithResetCode = await _app.VerifyAsync(email, passwordResetCode);
            Assert.Equal(HttpStatusCode.BadRequest, verifyWithResetCode.StatusCode);
            Assert.Equal("VERIFICATION_CODE_INVALID", await AuthTestApp.CodeOfAsync(verifyWithResetCode));
        }

        var resetWithVerifyCode = await _app.ResetPasswordAsync(email, emailVerificationCode, _newStrongPassword);
        if (emailVerificationCode != passwordResetCode)
        {
            Assert.Equal(HttpStatusCode.BadRequest, resetWithVerifyCode.StatusCode);
            Assert.Equal("VERIFICATION_CODE_INVALID", await AuthTestApp.CodeOfAsync(resetWithVerifyCode));
        }
    }

    [Fact]
    public async Task ResetPassword_WeakOrCommonPassword_Returns400ValidationErrorWithoutConsumingAttempt()
    {
        var email = AuthTestApp.NewEmail();
        await _app.RegisterOkAsync(email);
        await _app.ForgotPasswordAsync(email);
        var code = _app.LastResetCodeFor(email);

        var shortPassword = await _app.ResetPasswordAsync(email, code, "short123");
        var commonPassword = await _app.ResetPasswordAsync(email, code, "1234567890");

        Assert.Equal(HttpStatusCode.BadRequest, shortPassword.StatusCode);
        Assert.Equal("VALIDATION_ERROR", await AuthTestApp.CodeOfAsync(shortPassword));
        Assert.Equal(HttpStatusCode.BadRequest, commonPassword.StatusCode);
        Assert.Equal("VALIDATION_ERROR", await AuthTestApp.CodeOfAsync(commonPassword));

        var attempts = await _app.QueryAsync(db => db.VerificationTokens
            .Where(t => t.Type == TokenType.PasswordReset && db.Users.Any(u => u.Id == t.UserId && u.Email == email))
            .Select(t => t.AttemptCount)
            .SingleAsync(AuthTestApp.Ct));
        Assert.Equal((short)0, attempts);
        Assert.Equal(HttpStatusCode.NoContent, (await _app.ResetPasswordAsync(email, code, _newStrongPassword)).StatusCode);
    }

    [Fact]
    public async Task ResetPassword_UnknownOrSuspendedEmail_ReturnsSameInvalidCodeError()
    {
        var suspendedEmail = AuthTestApp.NewEmail();
        await _app.RegisterOkAsync(suspendedEmail);
        await _app.ForgotPasswordAsync(suspendedEmail);
        var code = _app.LastResetCodeFor(suspendedEmail);
        await SetStatusAsync(suspendedEmail, UserStatus.Suspended);

        var unknownResponse = await _app.ResetPasswordAsync(AuthTestApp.NewEmail(), "123456", _newStrongPassword);
        var suspendedResponse = await _app.ResetPasswordAsync(suspendedEmail, code, _newStrongPassword);

        Assert.Equal(HttpStatusCode.BadRequest, unknownResponse.StatusCode);
        Assert.Equal("VERIFICATION_CODE_INVALID", await AuthTestApp.CodeOfAsync(unknownResponse));
        Assert.Equal(HttpStatusCode.BadRequest, suspendedResponse.StatusCode);
        Assert.Equal("VERIFICATION_CODE_INVALID", await AuthTestApp.CodeOfAsync(suspendedResponse));
    }

    [Fact]
    public async Task ResetPassword_UnverifiedEmail_MarksEmailVerifiedOnlyWhenResetSucceeds()
    {
        var email = AuthTestApp.NewEmail();
        await _app.RegisterOkAsync(email);
        await _app.ForgotPasswordAsync(email);
        var rightCode = _app.LastResetCodeFor(email);
        var wrongCode = rightCode == "000000" ? "111111" : "000000";

        // Wrong reset code must never verify the email
        var failedReset = await _app.ResetPasswordAsync(email, wrongCode, _newStrongPassword);
        Assert.Equal(HttpStatusCode.BadRequest, failedReset.StatusCode);
        Assert.False(await _app.QueryAsync(db => db.Users.Where(u => u.Email == email).Select(u => u.IsEmailVerified).SingleAsync(AuthTestApp.Ct)));
        Assert.Equal(0, await CountAuditAsync(email, "email_verified"));

        // Valid reset verifies the email, expires pending email_verification codes and records email_verified once (D-65)
        var succeeded = await _app.ResetPasswordAsync(email, rightCode, _newStrongPassword);
        Assert.Equal(HttpStatusCode.NoContent, succeeded.StatusCode);

        var loggedIn = await (await _app.LoginAsync(email, _newStrongPassword))
            .Content.ReadFromJsonAsync<JsonElement>(AuthTestApp.Ct);
        Assert.True(loggedIn.GetProperty("user").GetProperty("isEmailVerified").GetBoolean());
        Assert.Equal(1, await CountAuditAsync(email, "email_verified"));

        var now = _app.Clock.GetUtcNow();
        var hasActiveEmailToken = await _app.QueryAsync(db => db.VerificationTokens.AnyAsync(
            t => t.Type == TokenType.EmailVerification && t.UsedAt == null && t.ExpiresAt > now
                && db.Users.Any(u => u.Id == t.UserId && u.Email == email),
            AuthTestApp.Ct));
        Assert.False(hasActiveEmailToken);

        // A second reset on the already-verified account does not duplicate the email_verified audit entry
        _app.Clock.Advance(TimeSpan.FromSeconds(61));
        await _app.ForgotPasswordAsync(email);
        var secondCode = _app.LastResetCodeFor(email);
        Assert.Equal(HttpStatusCode.NoContent, (await _app.ResetPasswordAsync(email, secondCode, "Otra-Clave-Segura-2026!")).StatusCode);
        Assert.Equal(1, await CountAuditAsync(email, "email_verified"));
    }

    private static string Token(JsonElement session, string name) => session.GetProperty(name).GetString()!;

    private Task<int> SetStatusAsync(string email, UserStatus status) =>
        _app.QueryAsync(db => db.Users.Where(u => u.Email == email)
            .ExecuteUpdateAsync(set => set.SetProperty(u => u.Status, status), AuthTestApp.Ct));

    private Task<int> CountAuditAsync(string email, string action) =>
        _app.QueryAsync(db => db.AuditLogs.CountAsync(
            a => a.Action == action && db.Users.Any(u => u.Id == a.UserId && u.Email == email), AuthTestApp.Ct));

    private sealed class ThrowingEmailSender : IEmailSender
    {
        public Task SendAsync(EmailMessage message, CancellationToken cancellationToken) =>
            throw new HttpRequestException("Simulated SMTP outage");
    }
}
