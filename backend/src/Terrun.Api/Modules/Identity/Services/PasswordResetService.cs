using System.Globalization;
using System.Net;
using System.Security.Cryptography;
using System.Text;
using Microsoft.EntityFrameworkCore;
using Terrun.Api.Modules.Identity.Contracts;
using Terrun.Domain.Errors;
using Terrun.Domain.Identity;
using Terrun.Infrastructure.Email;
using Terrun.Infrastructure.Persistence;
using Terrun.Infrastructure.Security;

namespace Terrun.Api.Modules.Identity.Services;

// CTZ-15 (RF-03, LLD §2.3, §3.2, §7.1, §7.3, D-26): 6-digit password reset code valid for 1 hour, single-use and locked
// after 5 wrong attempts. Resetting bumps security_version (cutting active JWTs) and revokes every refresh token
public sealed partial class PasswordResetService(
    TerrunDbContext db,
    IPasswordHasher passwordHasher,
    IEmailSender emailSender,
    TimeProvider clock,
    ILogger<PasswordResetService> logger)
{
    private const int _maxAttempts = 5;
    private const int _codeUpperBound = 1_000_000;
    private static readonly TimeSpan _validity = TimeSpan.FromHours(1);
    private static readonly TimeSpan _requestCooldown = TimeSpan.FromSeconds(60);

    // Always completes silently when no active account matches, preventing account enumeration
    public async Task RequestAsync(string email, IPAddress? ip, CancellationToken cancellationToken)
    {
        var normalizedEmail = email.Trim();
        var user = await db.Users.AsNoTracking()
            .Where(u => u.Email == normalizedEmail)
            .Select(u => new { u.Id, u.Email, u.Status })
            .SingleOrDefaultAsync(cancellationToken);

        if (user is null || user.Status != UserStatus.Active)
        {
            return;
        }

        string code;
        await using (var transaction = await db.Database.BeginTransactionAsync(cancellationToken))
        {
            await AcquireLockAsync(user.Id, cancellationToken);

            var now = clock.GetUtcNow();
            var active = db.VerificationTokens.Where(t =>
                t.UserId == user.Id && t.Type == TokenType.PasswordReset && t.UsedAt == null && t.ExpiresAt > now);
            if (await active.AnyAsync(t => t.CreatedAt > now - _requestCooldown, cancellationToken))
            {
                return;
            }

            await active.ExecuteUpdateAsync(set => set.SetProperty(t => t.ExpiresAt, now), cancellationToken);

            var tokenId = Guid.CreateVersion7();
            code = RandomNumberGenerator.GetInt32(_codeUpperBound).ToString("D6", CultureInfo.InvariantCulture);
            db.VerificationTokens.Add(new VerificationToken
            {
                Id = tokenId,
                UserId = user.Id,
                Type = TokenType.PasswordReset,
                TokenHash = HashOf(tokenId, user.Id, code),
                ExpiresAt = now.Add(_validity),
            });
            db.Record(AuditTrail.PasswordResetRequested, user.Id, ip);
            await db.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);
        }

        var displayName = await db.Profiles.AsNoTracking()
            .Where(p => p.UserId == user.Id)
            .Select(p => p.DisplayName)
            .SingleAsync(cancellationToken);
        await SendAsync(user.Email, displayName, code, cancellationToken);
    }

    public async Task ResetAsync(ResetPasswordRequest request, IPAddress? ip, CancellationToken cancellationToken)
    {
        var normalizedEmail = request.Email.Trim();
        var target = await db.Users.AsNoTracking()
            .Where(u => u.Email == normalizedEmail)
            .Select(u => new { u.Id, u.Status })
            .SingleOrDefaultAsync(cancellationToken);

        if (target is null || target.Status != UserStatus.Active)
        {
            throw InvalidCode();
        }

        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        await AcquireLockAsync(target.Id, cancellationToken);

        var user = await db.Users.SingleAsync(u => u.Id == target.Id, cancellationToken);
        if (user.Status != UserStatus.Active)
        {
            throw InvalidCode();
        }

        var now = clock.GetUtcNow();
        var token = await db.VerificationTokens
            .Where(t => t.UserId == user.Id && t.Type == TokenType.PasswordReset
                && t.UsedAt == null && t.ExpiresAt > now && t.AttemptCount < _maxAttempts)
            .OrderByDescending(t => t.CreatedAt)
            .FirstOrDefaultAsync(cancellationToken)
            ?? throw InvalidCode();

        if (!CryptographicOperations.FixedTimeEquals(token.TokenHash, HashOf(token.Id, user.Id, request.Code)))
        {
            token.AttemptCount = (short)(token.AttemptCount + 1);
            await db.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);
            throw InvalidCode();
        }

        token.UsedAt = now;
        user.PasswordHash = passwordHasher.Hash(request.NewPassword);
        user.SecurityVersion += 1;

        // D-65: proving possession of the password-reset code sent to the inbox also verifies an unverified email
        if (!user.IsEmailVerified)
        {
            user.IsEmailVerified = true;
            await db.VerificationTokens
                .Where(t => t.UserId == user.Id && t.Type == TokenType.EmailVerification && t.UsedAt == null && t.ExpiresAt > now)
                .ExecuteUpdateAsync(set => set.SetProperty(t => t.ExpiresAt, now), cancellationToken);
            db.Record(AuditTrail.EmailVerified, user.Id, ip);
        }

        await db.RefreshTokens
            .Where(t => t.UserId == user.Id && t.RevokedAt == null)
            .ExecuteUpdateAsync(set => set.SetProperty(t => t.RevokedAt, now), cancellationToken);
        db.Record(AuditTrail.PasswordReset, user.Id, ip);
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
    }

    private Task AcquireLockAsync(Guid userId, CancellationToken cancellationToken) =>
        db.Database.ExecuteSqlAsync($"SELECT pg_advisory_xact_lock(hashtextextended({"password_reset:" + userId}, 0))", cancellationToken);

    private async Task SendAsync(string email, string displayName, string code, CancellationToken cancellationToken)
    {
        try
        {
            await emailSender.SendAsync(PasswordResetEmail.Build(email, displayName, code), cancellationToken);
        }
        catch (Exception exception) when (exception is not OperationCanceledException)
        {
            LogSendFailed(logger, exception);
        }
    }

    // Includes tokenId and token purpose so hashes never collide across resets or with email_verification codes
    private static byte[] HashOf(Guid tokenId, Guid userId, string code) =>
        SHA256.HashData(Encoding.UTF8.GetBytes($"{tokenId:N}:{userId:N}:password_reset:{code}"));

    private static InvalidRequestException InvalidCode() =>
        new(ErrorCodes.VerificationCodeInvalid, "The password reset code is wrong, expired or used up.");

    [LoggerMessage(Level = LogLevel.Error, Message = "The password reset email could not be sent")]
    private static partial void LogSendFailed(ILogger logger, Exception exception);
}
