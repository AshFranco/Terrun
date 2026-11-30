using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Terrun.Api.Modules.Notifications.Push;
using Terrun.Infrastructure.Persistence;

namespace Terrun.Api.Tests.Infrastructure;

public sealed class TerrunApiFactory(string connectionString, bool migrateOnStartup = false) : WebApplicationFactory<Program>
{
    // Port 1 is closed on every machine, so the database check fails without waiting for a timeout
    public const string UnreachableDatabase = "Host=localhost;Port=1;Database=terrun;Username=terrun;Password=unused";

    public const string TestJwtKey = "test-only-signing-key-0123456789abcdefghij";

    public string EnvironmentName { get; init; } = "Development";

    public Dictionary<string, string?> Settings { get; init; } = [];

    public Action<IServiceCollection>? TestServices { get; init; }

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment(EnvironmentName);
        builder.UseSetting("ConnectionStrings:Db", connectionString);
        builder.UseSetting(DatabaseMigrator.MigrateOnStartupKey, migrateOnStartup.ToString());

        // The tests also run as Production, where appsettings.Development.json (with the local key) is not loaded
        builder.UseSetting("Jwt:Key", TestJwtKey);
        foreach (var (key, value) in Settings)
        {
            builder.UseSetting(key, value);
        }

        // CTZ-62: no test ever talks to Expo. Tests that check the push replace this with CapturingPushSender (AuthTestApp)
        builder.ConfigureTestServices(services => services.AddScoped<IPushSender, SilentPushSender>());

        if (TestServices is not null)
        {
            builder.ConfigureTestServices(TestServices);
        }
    }
}

// Accepts every message without sending it anywhere
internal sealed class SilentPushSender : IPushSender
{
    public Task<IReadOnlyList<PushTicket>> SendAsync(IReadOnlyList<PushMessage> messages, CancellationToken cancellationToken) =>
        Task.FromResult<IReadOnlyList<PushTicket>>([.. messages.Select(_ => new PushTicket(PushTicketStatus.Ok))]);

    public Task<IReadOnlyDictionary<string, PushTicketStatus>> GetReceiptsAsync(IReadOnlyList<string> ticketIds, CancellationToken cancellationToken) =>
        Task.FromResult<IReadOnlyDictionary<string, PushTicketStatus>>(new Dictionary<string, PushTicketStatus>());
}
