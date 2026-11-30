namespace Terrun.Api.Modules.Notifications.Push;

// LLD §8: Expo__AccessToken is optional (only needed if the Expo project enables "enhanced push security")
public sealed class ExpoOptions
{
    public const string SectionName = "Expo";

    public string? AccessToken { get; set; }

    public Uri PushUrl { get; set; } = new("https://exp.host/--/api/v2/push/send");

    public Uri ReceiptsUrl { get; set; } = new("https://exp.host/--/api/v2/push/getReceipts");
}
