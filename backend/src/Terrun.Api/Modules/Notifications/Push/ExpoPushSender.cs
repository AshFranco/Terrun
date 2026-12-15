using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.Extensions.Options;

namespace Terrun.Api.Modules.Notifications.Push;

// LLD §6 (CTZ-62): Expo Push API, up to 100 messages per request. Each message gets a ticket, and later a receipt;
// DeviceNotRegistered in either means the token must be deactivated (D-45)
public sealed class ExpoPushSender(HttpClient http, IOptions<ExpoOptions> options) : IPushSender
{
    public const int MaxMessagesPerRequest = 100;
    public const int MaxReceiptsPerRequest = 1000;

    public async Task<IReadOnlyList<PushTicket>> SendAsync(IReadOnlyList<PushMessage> messages, CancellationToken cancellationToken)
    {
        var tickets = new List<PushTicket>(messages.Count);
        foreach (var chunk in messages.Chunk(MaxMessagesPerRequest))
        {
            using var request = new HttpRequestMessage(HttpMethod.Post, options.Value.PushUrl)
            {
                Content = JsonContent.Create(chunk.Select(m => new { to = m.To, title = m.Title, body = m.Body, data = m.Data, sound = "default" })),
            };
            var data = await PostAsync(request, cancellationToken);
            tickets.AddRange(chunk.Select((_, i) => i < data.GetArrayLength()
                ? new PushTicket(ToStatus(data[i]), data[i].TryGetProperty("id", out var id) ? id.GetString() : null)
                : new PushTicket(PushTicketStatus.Failed)));
        }

        return tickets;
    }

    public async Task<IReadOnlyDictionary<string, PushTicketStatus>> GetReceiptsAsync(IReadOnlyList<string> ticketIds, CancellationToken cancellationToken)
    {
        var receipts = new Dictionary<string, PushTicketStatus>();
        foreach (var chunk in ticketIds.Chunk(MaxReceiptsPerRequest))
        {
            using var request = new HttpRequestMessage(HttpMethod.Post, options.Value.ReceiptsUrl) { Content = JsonContent.Create(new { ids = chunk }) };
            var data = await PostAsync(request, cancellationToken);
            foreach (var receipt in data.EnumerateObject())
            {
                receipts[receipt.Name] = ToStatus(receipt.Value);
            }
        }

        return receipts;
    }

    private async Task<JsonElement> PostAsync(HttpRequestMessage request, CancellationToken cancellationToken)
    {
        if (!string.IsNullOrWhiteSpace(options.Value.AccessToken))
        {
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", options.Value.AccessToken);
        }

        using var response = await http.SendAsync(request, cancellationToken);
        response.EnsureSuccessStatusCode();
        return (await response.Content.ReadFromJsonAsync<JsonElement>(cancellationToken)).GetProperty("data");
    }

    private static PushTicketStatus ToStatus(JsonElement ticket)
    {
        if (ticket.TryGetProperty("status", out var status) && status.GetString() == "ok")
        {
            return PushTicketStatus.Ok;
        }

        return ticket.TryGetProperty("details", out var details)
            && details.TryGetProperty("error", out var error)
            && error.GetString() == "DeviceNotRegistered"
                ? PushTicketStatus.DeviceNotRegistered
                : PushTicketStatus.Failed;
    }
}
