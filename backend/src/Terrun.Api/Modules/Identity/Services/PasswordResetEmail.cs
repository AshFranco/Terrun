using System.Net;
using Terrun.Infrastructure.Email;

namespace Terrun.Api.Modules.Identity.Services;

// User-facing copy is in Spanish (standards §1.1); display name is HTML-encoded before embedding
internal static class PasswordResetEmail
{
    private const string _subject = "Tu código para restablecer tu contraseña en Terrun";

    public static EmailMessage Build(string to, string displayName, string code)
    {
        var text = $"""
            Hola, {displayName}:

            Tu código para restablecer tu contraseña de Terrun es {code}.
            Escríbelo en la app para elegir una contraseña nueva. Vence en 1 hora.

            Si no pediste restablecer tu contraseña, ignora este correo: tu cuenta sigue segura.
            """;

        var safeName = WebUtility.HtmlEncode(displayName);
        var html = $"""
            <p>Hola, {safeName}:</p>
            <p>Tu código para restablecer tu contraseña de Terrun es:</p>
            <p style="font-size:28px;font-weight:bold;letter-spacing:6px">{code}</p>
            <p>Escríbelo en la app para elegir una contraseña nueva. Vence en 1 hora.</p>
            <p>Si no pediste restablecer tu contraseña, ignora este correo: tu cuenta sigue segura.</p>
            """;

        return new EmailMessage(to, _subject, text, html, EmailKind.PasswordReset, SecretForDevelopment: code);
    }
}
