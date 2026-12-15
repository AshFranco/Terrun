using System.Globalization;
using System.Security.Cryptography;
using System.Text;

namespace Terrun.Api.Modules.Profiles.Photos;

// AWS Signature Version 4 in the query string ("presigned URL"), which R2 and MinIO accept. Every header passed here is
// signed, so whoever uses the URL must send exactly those values: that is how the upload URL fixes the content type and
// the size (CTZ-105). The body is not signed (UNSIGNED-PAYLOAD), as with any presigned upload
public static class S3RequestSigner
{
    private const string _algorithm = "AWS4-HMAC-SHA256";
    private const string _service = "s3";
    private const string _unsignedPayload = "UNSIGNED-PAYLOAD";

    public static Uri Presign(
        HttpMethod method,
        Uri objectUri,
        IReadOnlyDictionary<string, string> headers,
        TimeSpan lifetime,
        DateTimeOffset now,
        S3Credentials credentials)
    {
        var amzDate = now.UtcDateTime.ToString("yyyyMMdd'T'HHmmss'Z'", CultureInfo.InvariantCulture);
        var date = amzDate[..8];
        var scope = $"{date}/{credentials.Region}/{_service}/aws4_request";

        var signedHeaders = new SortedDictionary<string, string>(StringComparer.Ordinal) { ["host"] = objectUri.Authority };
        foreach (var (name, value) in headers)
        {
            signedHeaders[name.ToLowerInvariant()] = value.Trim();
        }

        var signedHeaderNames = string.Join(';', signedHeaders.Keys);
        var query = new SortedDictionary<string, string>(StringComparer.Ordinal)
        {
            ["X-Amz-Algorithm"] = _algorithm,
            ["X-Amz-Credential"] = $"{credentials.AccessKey}/{scope}",
            ["X-Amz-Date"] = amzDate,
            ["X-Amz-Expires"] = ((long)lifetime.TotalSeconds).ToString(CultureInfo.InvariantCulture),
            ["X-Amz-SignedHeaders"] = signedHeaderNames,
        };
        var canonicalQuery = string.Join('&', query.Select(p => $"{Encode(p.Key)}={Encode(p.Value)}"));

        var canonicalRequest = string.Join('\n',
            method.Method,
            CanonicalPath(objectUri),
            canonicalQuery,
            string.Concat(signedHeaders.Select(h => $"{h.Key}:{h.Value}\n")),
            signedHeaderNames,
            _unsignedPayload);
        var stringToSign = string.Join('\n', _algorithm, amzDate, scope, Hex(SHA256.HashData(Encoding.UTF8.GetBytes(canonicalRequest))));

        var key = Hmac(Encoding.UTF8.GetBytes("AWS4" + credentials.SecretKey), date);
        key = Hmac(key, credentials.Region);
        key = Hmac(key, _service);
        key = Hmac(key, "aws4_request");
        var signature = Hex(Hmac(key, stringToSign));

        var builder = new UriBuilder(objectUri) { Query = $"{canonicalQuery}&X-Amz-Signature={signature}" };
        return builder.Uri;
    }

    // Each path segment is encoded on its own so the "/" between them stays
    private static string CanonicalPath(Uri uri) =>
        string.Join('/', uri.AbsolutePath.Split('/').Select(segment => Encode(Uri.UnescapeDataString(segment))));

    // RFC 3986: only A-Z, a-z, 0-9, '-', '.', '_' and '~' stay as they are; the rest goes as %XX in upper case
    private static string Encode(string value)
    {
        var builder = new StringBuilder(value.Length);
        foreach (var b in Encoding.UTF8.GetBytes(value))
        {
            var c = (char)b;
            if (char.IsAsciiLetterOrDigit(c) || c is '-' or '.' or '_' or '~')
            {
                builder.Append(c);
            }
            else
            {
                builder.Append('%').Append(b.ToString("X2", CultureInfo.InvariantCulture));
            }
        }

        return builder.ToString();
    }

    private static byte[] Hmac(byte[] key, string data) => HMACSHA256.HashData(key, Encoding.UTF8.GetBytes(data));

    private static string Hex(byte[] bytes) => Convert.ToHexStringLower(bytes);
}

public sealed record S3Credentials(string AccessKey, string SecretKey, string Region);
