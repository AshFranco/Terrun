namespace Terrun.Api.Modules.Notifications.Services;

// Texts the runner reads on the phone (lock screen and P-27). They are product copy, so they are in Spanish like the
// texts of the app (standards §1); the app can also build its own text from the type and the data
public static class NotificationTexts
{
    public const string ZoneStolenTitle = "Te robaron una zona";

    public static string ZoneStolenBody(string thiefHandle) =>
        $"@{thiefHandle} ahora domina una de tus zonas. ¡Sal a correr y recupérala!";
}
