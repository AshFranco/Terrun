using System.Collections.Concurrent;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Terrun.Api.Modules.Identity.Services;
using Terrun.Api.Modules.Notifications.Push;
using Terrun.Api.Tests.Infrastructure;
using Terrun.Api.Tests.Persistence;
using Terrun.Infrastructure.Email;
using Terrun.Infrastructure.Persistence;

namespace Terrun.Api.Tests.Identity;

// The API on the migrated test database, with a mail box that keeps every email so the tests can read the code
public sealed partial class AuthTestApp : IAsyncDisposable
{
    public const string StrongPassword = "Corre-Piantini-2026!";

    private readonly TerrunApiFactory _factory;

    public AuthTestApp(MigratedDatabaseFixture database, Action<IServiceCollection>? services = null, Dictionary<string, string?>? settings = null)
    {
        var allSettings = new Dictionary<string, string?> { ["RateLimiting:AuthPerIpPerMinute"] = "10000" };
        foreach (var (key, value) in settings ?? [])
        {
            allSettings[key] = value;
        }

        _factory = new TerrunApiFactory(database.ConnectionString)
        {
            Settings = allSettings,
            TestServices = collection =>
            {
                collection.AddSingleton(Mailbox);
                collection.AddScoped<IEmailSender>(provider => provider.GetRequiredService<CapturingEmailSender>());
                collection.AddSingleton(Push);
                collection.AddScoped<IPushSender>(provider => provider.GetRequiredService<CapturingPushSender>());
                collection.AddSingleton<TimeProvider>(Clock);
                services?.Invoke(collection);
            },
        };
        Client = _factory.CreateClient();
    }

    public IServiceProvider Services => _factory.Services;

    public HttpClient Client { get; }

    public CapturingEmailSender Mailbox { get; } = new();

    // CTZ-62: no test talks to Expo; this records the messages and answers with the tickets each test chooses
    public CapturingPushSender Push { get; } = new();

    public MovableClock Clock { get; } = new(DateTimeOffset.UtcNow);

    public static CancellationToken Ct => TestContext.Current.CancellationToken;

    public static string NewEmail() => $"runner-{Guid.NewGuid():N}@example.test";

    public static string NewHandle() => $"r{Guid.NewGuid():N}"[..20];

    public async Task<Guid[]> CurrentLegalDocumentIdsAsync()
    {
        await using var scope = _factory.Services.CreateAsyncScope();
        var current = await scope.ServiceProvider.GetRequiredService<LegalConsentService>().GetCurrentAsync(Ct);
        return [.. current.Select(d => d.Id)];
    }

    public async Task<HttpResponseMessage> RegisterAsync(string email, string? handle = null, string password = StrongPassword, Guid[]? legalIds = null) =>
        await Client.PostAsJsonAsync("/api/v1/auth/register", new
        {
            email,
            password,
            displayName = "Runner Test",
            handle = handle ?? NewHandle(),
            acceptedLegalDocumentIds = legalIds ?? await CurrentLegalDocumentIdsAsync(),
            appVersion = "0.1.0",
            device = "Test device",
        }, Ct);

    public async Task<JsonElement> RegisterOkAsync(string email)
    {
        var response = await RegisterAsync(email);
        response.EnsureSuccessStatusCode();
        return await response.Content.ReadFromJsonAsync<JsonElement>(Ct);
    }

    public Task<HttpResponseMessage> LoginAsync(string email, string password = StrongPassword) =>
        Client.PostAsJsonAsync("/api/v1/auth/login", new { email, password }, Ct);

    public Task<HttpResponseMessage> RefreshAsync(string refreshToken) =>
        Client.PostAsJsonAsync("/api/v1/auth/refresh", new { refreshToken }, Ct);

    public Task<HttpResponseMessage> LogoutAsync(string accessToken, string refreshToken)
    {
        var request = new HttpRequestMessage(HttpMethod.Post, "/api/v1/auth/logout") { Content = JsonContent.Create(new { refreshToken }) };
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", accessToken);
        return Client.SendAsync(request, Ct);
    }

    public Task<HttpResponseMessage> VerifyAsync(string email, string code) =>
        Client.PostAsJsonAsync("/api/v1/auth/verify-email", new { email, code }, Ct);

    public Task<HttpResponseMessage> ForgotPasswordAsync(string email) =>
        Client.PostAsJsonAsync("/api/v1/auth/forgot-password", new { email }, Ct);

    public Task<HttpResponseMessage> ResetPasswordAsync(string email, string code, string newPassword) =>
        Client.PostAsJsonAsync("/api/v1/auth/reset-password", new { email, code, newPassword }, Ct);

    public string LastCodeFor(string email) =>
        SixDigits().Match(Mailbox.Messages.Last(m => m.To == email).TextBody).Value;

    public string LastResetCodeFor(string email) =>
        SixDigits().Match(Mailbox.Messages.Last(m => m.To == email && m.Kind == EmailKind.PasswordReset).TextBody).Value;

    public async Task<T> QueryAsync<T>(Func<TerrunDbContext, Task<T>> query)
    {
        await using var scope = _factory.Services.CreateAsyncScope();
        return await query(scope.ServiceProvider.GetRequiredService<TerrunDbContext>());
    }

    public static async Task<string?> CodeOfAsync(HttpResponseMessage response) =>
        (await response.Content.ReadFromJsonAsync<JsonElement>(Ct)).GetProperty("code").GetString();

    public async ValueTask DisposeAsync()
    {
        Client.Dispose();
        await _factory.DisposeAsync();
    }

    [GeneratedRegex(@"\b\d{6}\b")]
    private static partial Regex SixDigits();
}

public sealed class CapturingEmailSender : IEmailSender
{
    private readonly ConcurrentQueue<EmailMessage> _messages = new();

    public IReadOnlyCollection<EmailMessage> Messages => _messages;

    public Task SendAsync(EmailMessage message, CancellationToken cancellationToken)
    {
        _messages.Enqueue(message);
        return Task.CompletedTask;
    }
}

public sealed class MovableClock(DateTimeOffset start) : TimeProvider
{
    private DateTimeOffset _now = start;

    public override DateTimeOffset GetUtcNow() => _now;

    public void Advance(TimeSpan by) => _now = _now.Add(by);
}

public sealed class CapturingPushSender : IPushSender
{
    private readonly ConcurrentQueue<PushMessage> _messages = new();
    private readonly ConcurrentDictionary<string, string> _ticketTokens = new();

    public IReadOnlyCollection<PushMessage> Messages => _messages;

    // The ticket for each message (Ok by default); a test can make some tokens unregistered or failing
    public Func<PushMessage, PushTicketStatus> Ticket { get; set; } = _ => PushTicketStatus.Ok;

    // The receipt of an accepted message, by its token (Ok by default)
    public Func<string, PushTicketStatus> Receipt { get; set; } = _ => PushTicketStatus.Ok;

    // How many of the next calls fail as if Expo did not answer
    public int FailNextCalls { get; set; }

    public Task<IReadOnlyList<PushTicket>> SendAsync(IReadOnlyList<PushMessage> messages, CancellationToken cancellationToken)
    {
        if (FailNextCalls > 0)
        {
            FailNextCalls--;
            throw new HttpRequestException("Expo is not answering (test)");
        }

        var tickets = new List<PushTicket>();
        foreach (var message in messages)
        {
            _messages.Enqueue(message);
            var status = Ticket(message);
            var id = status == PushTicketStatus.Ok ? Guid.NewGuid().ToString() : null;
            if (id is not null)
            {
                _ticketTokens[id] = message.To;
            }

            tickets.Add(new PushTicket(status, id));
        }

        return Task.FromResult<IReadOnlyList<PushTicket>>(tickets);
    }

    public Task<IReadOnlyDictionary<string, PushTicketStatus>> GetReceiptsAsync(IReadOnlyList<string> ticketIds, CancellationToken cancellationToken) =>
        Task.FromResult<IReadOnlyDictionary<string, PushTicketStatus>>(ticketIds
            .Where(_ticketTokens.ContainsKey)
            .ToDictionary(id => id, id => Receipt(_ticketTokens[id])));
}
