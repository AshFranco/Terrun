using System.Globalization;
using System.Net;
using System.Security.Cryptography;
using System.Text;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using Terrun.Api.Modules.Identity.Contracts;
using Terrun.Api.Modules.Identity.Validators;
using Terrun.Domain.Errors;
using Terrun.Domain.Identity;
using Terrun.Domain.Profiles;
using Terrun.Infrastructure.Persistence;

namespace Terrun.Api.Modules.Identity.Services;

// LLD §3.2 and §7.1 (RF-04, CTZ-52): Google OIDC sign-in, safe linking to verified existing accounts and first-time
// registration with Law 172-13 consent evidence
public sealed class GoogleAuthService(
    TerrunDbContext db,
    IGoogleTokenVerifier verifier,
    AccessTokenIssuer accessTokens,
    RefreshTokenService refreshTokens,
    LegalConsentService legalConsents,
    TimeProvider clock)
{
    private const string _externalLoginUniqueConstraint = "uk_external_login_provider_subject";
    private const string _emailUniqueConstraint = "uk_app_user_email";
    private const string _handleUniqueConstraint = "uk_profile_handle";

    public async Task<AuthResponse> AuthenticateAsync(GoogleAuthRequest request, IPAddress? ip, CancellationToken cancellationToken)
    {
        GoogleUserClaims claims;
        try
        {
            claims = await verifier.VerifyAsync(request.IdToken, cancellationToken);
        }
        catch (UnauthorizedException)
        {
            db.Record(AuditTrail.LoginFailed, userId: null, ip);
            await db.SaveChangesAsync(cancellationToken);
            throw;
        }

        // 1. Returning Google user: matched by immutable (provider, sub)
        var existingLogin = await db.ExternalLogins.SingleOrDefaultAsync(
            e => e.Provider == LoginProvider.Google && e.Subject == claims.Subject,
            cancellationToken);
        if (existingLogin is not null)
        {
            var linkedUser = await db.Users.SingleAsync(u => u.Id == existingLogin.UserId, cancellationToken);
            await EnsureCanSignInAsync(linkedUser, ip, cancellationToken);
            if (!string.Equals(existingLogin.Email, claims.Email, StringComparison.OrdinalIgnoreCase))
            {
                existingLogin.Email = claims.Email;
            }

            return await CompleteSignInAsync(linkedUser, ip, request.Device, cancellationToken);
        }

        // 2. Existing account with the same email: link ONLY if the email is already verified (prevents pre-hijacking)
        var existingUser = await db.Users.SingleOrDefaultAsync(u => u.Email == claims.Email, cancellationToken);
        if (existingUser is not null)
        {
            await EnsureCanSignInAsync(existingUser, ip, cancellationToken);
            if (!existingUser.IsEmailVerified)
            {
                db.Record(AuditTrail.LoginFailed, existingUser.Id, ip);
                await db.SaveChangesAsync(cancellationToken);
                throw new ForbiddenException(
                    ErrorCodes.EmailNotVerified,
                    "Verify your email address before linking Google Sign-In.");
            }

            db.ExternalLogins.Add(new ExternalLogin
            {
                Id = Guid.CreateVersion7(),
                UserId = existingUser.Id,
                Provider = LoginProvider.Google,
                Subject = claims.Subject,
                Email = claims.Email,
            });
            return await CompleteSignInAsync(existingUser, ip, request.Device, cancellationToken, ignoreDuplicateExternalLogin: true);
        }

        // 3. Brand-new runner signing up via Google: Law 172-13 requires current legal consents before creating the account
        return await RegisterNewUserAsync(claims, request, ip, cancellationToken);
    }

    private async Task EnsureCanSignInAsync(AppUser user, IPAddress? ip, CancellationToken cancellationToken)
    {
        if (user.Status == UserStatus.Deleted)
        {
            db.Record(AuditTrail.LoginFailed, user.Id, ip);
            await db.SaveChangesAsync(cancellationToken);
            throw new UnauthorizedException(ErrorCodes.InvalidToken, "The Google ID token is not valid.");
        }

        if (user.Status == UserStatus.Suspended)
        {
            db.Record(AuditTrail.LoginFailed, user.Id, ip);
            await db.SaveChangesAsync(cancellationToken);
            throw new ForbiddenException(ErrorCodes.UserSuspended, "The account is suspended.");
        }
    }

    private async Task<AuthResponse> CompleteSignInAsync(
        AppUser user,
        IPAddress? ip,
        string? device,
        CancellationToken cancellationToken,
        bool ignoreDuplicateExternalLogin = false)
    {
        user.LastLoginAt = clock.GetUtcNow();
        var profile = await db.Profiles.SingleAsync(p => p.UserId == user.Id, cancellationToken);
        var response = IssueSession(user, profile, ip, device);
        db.Record(AuditTrail.LoginSucceeded, user.Id, ip);

        try
        {
            await db.SaveChangesAsync(cancellationToken);
            return response;
        }
        catch (DbUpdateException exception) when (ignoreDuplicateExternalLogin && IsUniqueViolation(exception, _externalLoginUniqueConstraint))
        {
            throw new ConflictException(ErrorCodes.ConcurrencyConflict, "Google Sign-In link already exists; please try again.");
        }
    }

    private async Task<AuthResponse> RegisterNewUserAsync(
        GoogleUserClaims claims,
        GoogleAuthRequest request,
        IPAddress? ip,
        CancellationToken cancellationToken)
    {
        var legalDocumentIds = await legalConsents.RequireCurrentVersionsAsync(
            request.AcceptedLegalDocumentIds ?? [],
            cancellationToken);

        var handle = await ResolveHandleAsync(request.Handle, claims.Email, cancellationToken);
        var displayName = ResolveDisplayName(claims);

        var now = clock.GetUtcNow();
        var user = new AppUser
        {
            Id = Guid.CreateVersion7(),
            Email = claims.Email,
            PasswordHash = null,
            IsEmailVerified = true,
            LastLoginAt = now,
        };
        var profile = new Profile
        {
            UserId = user.Id,
            DisplayName = displayName,
            Handle = handle,
        };

        db.Users.Add(user);
        db.ExternalLogins.Add(new ExternalLogin
        {
            Id = Guid.CreateVersion7(),
            UserId = user.Id,
            Provider = LoginProvider.Google,
            Subject = claims.Subject,
            Email = claims.Email,
        });
        db.Profiles.Add(profile);
        db.UserPreferences.Add(new UserPreference { UserId = user.Id });
        db.UserStats.Add(new UserStats { UserId = user.Id });
        legalConsents.Record(user.Id, legalDocumentIds, ConsentMethod.Registration, request.AppVersion, ip);
        var response = IssueSession(user, profile, ip, request.Device);
        db.Record(AuditTrail.UserRegistered, user.Id, ip);

        try
        {
            await db.SaveChangesAsync(cancellationToken);
            return response;
        }
        catch (DbUpdateException exception) when (exception.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation } unique)
        {
            throw unique.ConstraintName switch
            {
                _handleUniqueConstraint => new ConflictException(ErrorCodes.HandleTaken, "The handle is already taken."),
                _emailUniqueConstraint or _externalLoginUniqueConstraint =>
                    new ConflictException(ErrorCodes.ConcurrencyConflict, "The account was just created; please sign in again."),
                _ => exception,
            };
        }
    }

    private async Task<string> ResolveHandleAsync(string? requestedHandle, string email, CancellationToken cancellationToken)
    {
        if (!string.IsNullOrWhiteSpace(requestedHandle))
        {
            var normalized = AuthRules.NormalizeHandle(requestedHandle);
            if (await db.Profiles.AnyAsync(p => p.Handle == normalized, cancellationToken))
            {
                throw new ConflictException(ErrorCodes.HandleTaken, "The handle is already taken.");
            }

            return normalized;
        }

        var localPart = email.Split('@')[0];
        var baseHandle = SanitizeHandleBase(localPart);
        if (!await db.Profiles.AnyAsync(p => p.Handle == baseHandle, cancellationToken))
        {
            return baseHandle;
        }

        for (var attempt = 0; attempt < 8; attempt++)
        {
            var suffix = RandomNumberGenerator.GetInt32(1000, 10000).ToString(CultureInfo.InvariantCulture);
            var prefixLength = Math.Min(baseHandle.Length, 30 - suffix.Length - 1);
            var candidate = $"{baseHandle[..prefixLength].TrimEnd('.')}_{suffix}";
            if (!await db.Profiles.AnyAsync(p => p.Handle == candidate, cancellationToken))
            {
                return candidate;
            }
        }

        return $"runner_{Guid.NewGuid():N}"[..20];
    }

    private static string SanitizeHandleBase(string raw)
    {
        var builder = new StringBuilder(30);
        foreach (var ch in raw.ToLowerInvariant())
        {
            if (builder.Length == 30)
            {
                break;
            }

            if (char.IsAsciiLetterLower(ch) || char.IsAsciiDigit(ch) || ch is '_' or '.')
            {
                builder.Append(ch);
            }
            else if (ch is '-' or ' ')
            {
                builder.Append('_');
            }
        }

        var cleaned = builder.ToString().Trim('.');
        if (cleaned.Length < 3)
        {
            cleaned = $"runner_{RandomNumberGenerator.GetInt32(1000, 10000)}";
        }

        return cleaned.Length > 30 ? cleaned[..30].TrimEnd('.') : cleaned;
    }

    private static string ResolveDisplayName(GoogleUserClaims claims)
    {
        var candidate = !string.IsNullOrWhiteSpace(claims.DisplayName)
            ? claims.DisplayName.Trim()
            : claims.Email.Split('@')[0].Trim();

        if (string.IsNullOrWhiteSpace(candidate))
        {
            return "Runner";
        }

        return candidate.Length > AuthRules.DisplayNameMaxLength
            ? candidate[..AuthRules.DisplayNameMaxLength].TrimEnd()
            : candidate;
    }

    private AuthResponse IssueSession(AppUser user, Profile profile, IPAddress? ip, string? device)
    {
        var (refreshToken, refreshExpiresAt) = refreshTokens.Issue(user.Id, familyId: Guid.CreateVersion7(), ip, device);
        var (accessToken, accessExpiresAt) = accessTokens.Issue(user);
        return new AuthResponse(
            accessToken,
            accessExpiresAt,
            refreshToken,
            refreshExpiresAt,
            new AuthUserResponse(user.Id, user.Email, profile.DisplayName, profile.Handle, user.IsEmailVerified, user.Role));
    }

    private static bool IsUniqueViolation(DbUpdateException exception, string constraintName) =>
        exception.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation } unique
        && unique.ConstraintName == constraintName;
}
