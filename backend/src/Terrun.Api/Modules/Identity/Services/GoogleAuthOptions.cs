using Microsoft.Extensions.Configuration;

namespace Terrun.Api.Modules.Identity.Services;

// LLD §7.1 and §7.4 (RF-04, CTZ-52): Google__ClientIds lists the OAuth client IDs (Android, iOS, Web) allowed as "aud"
public sealed class GoogleAuthOptions
{
    public const string SectionName = "Google";
    public const string DefaultMetadataAddress = "https://accounts.google.com/.well-known/openid-configuration";

    public string MetadataAddress { get; set; } = DefaultMetadataAddress;

    public IReadOnlyList<string> ClientIds { get; set; } = [];

    public bool IsConfigured => ClientIds.Count > 0;

    // Supports both JSON/env array bindings (Google__ClientIds__0) and comma-separated values (Google__ClientIds=a,b,c)
    public static void Bind(GoogleAuthOptions options, IConfiguration configuration)
    {
        var section = configuration.GetSection(SectionName);
        var metadataAddress = section[nameof(MetadataAddress)];
        if (!string.IsNullOrWhiteSpace(metadataAddress))
        {
            options.MetadataAddress = metadataAddress.Trim();
        }

        var clientIds = new HashSet<string>(StringComparer.Ordinal);
        var scalar = section[nameof(ClientIds)];
        if (!string.IsNullOrWhiteSpace(scalar))
        {
            foreach (var part in scalar.Split([',', ';'], StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries))
            {
                clientIds.Add(part);
            }
        }

        foreach (var child in section.GetSection(nameof(ClientIds)).GetChildren())
        {
            if (!string.IsNullOrWhiteSpace(child.Value))
            {
                clientIds.Add(child.Value.Trim());
            }
        }

        options.ClientIds = [.. clientIds];
    }
}
