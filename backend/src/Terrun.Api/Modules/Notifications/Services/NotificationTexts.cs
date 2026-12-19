namespace Terrun.Api.Modules.Notifications.Services;

// Texts the runner reads on the phone (lock screen and P-27). They are product copy, so they are in Spanish like the
// texts of the app (standards §1); the app can also build its own text from the type and the data
public static class NotificationTexts
{
    public const string ZoneStolenTitle = "Te robaron una zona";

    public static string ZoneStolenBody(string thiefHandle) =>
        $"@{thiefHandle} ahora domina una de tus zonas. ¡Sal a correr y recupérala!";

    public const string AchievementTitle = "¡Nuevo logro!";

    public static string AchievementBody(string name, int xp) => $"Desbloqueaste «{name}» (+{xp} XP).";

    public const string ChallengeCompletedTitle = "¡Reto completado!";

    public static string ChallengeCompletedBody(string title, int xp) => $"Completaste «{title}» (+{xp} XP).";

    public const string ChallengeNewTitle = "Nuevo reto";

    public static string ChallengeNewBody(string title) => $"Empezó una nueva edición de «{title}». ¡Inscríbete!";

    public const string NeighborhoodRulerGainedTitle = "¡Nueva corona!";

    public static string NeighborhoodRulerGainedBody(string neighborhood, int zones) =>
        $"Dominas {zones} zonas de {neighborhood}: la corona del barrio es tuya.";

    public const string NeighborhoodRulerLostTitle = "Perdiste una corona";

    public static string NeighborhoodRulerLostBody(string neighborhood, string? newRulerHandle) => newRulerHandle is null
        ? $"Ya no dominas suficientes zonas de {neighborhood} para llevar su corona. ¡Sal a recuperarlas!"
        : $"@{newRulerHandle} ahora lleva la corona de {neighborhood}. ¡Sal a recuperarla!";
}
