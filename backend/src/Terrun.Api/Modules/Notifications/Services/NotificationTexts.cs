namespace Terrun.Api.Modules.Notifications.Services;

// Texts the runner reads on the phone (lock screen and P-27). They are product copy, so they are in Spanish like the
// texts of the app (standards §1); the app can also build its own text from the type and the data
public static class NotificationTexts
{
    public const string ZoneStolenTitle = "Te robaron una zona";

    public static string ZoneStolenBody(string thiefHandle) =>
        $"@{thiefHandle} ahora domina una de tus zonas. ¡Sal a correr y recupérala!";

    public const string NewFollowerTitle = "Nuevo seguidor";

    public static string NewFollowerBody(string handle) => $"@{handle} empezó a seguirte.";

    public const string FollowRequestTitle = "Solicitud de seguimiento";

    public static string FollowRequestBody(string handle) => $"@{handle} quiere seguirte.";

    public const string KudosTitle = "¡Kudos!";

    public static string KudosBody(string handle) => $"@{handle} le dio kudos a tu carrera.";

    public const string CommentTitle = "Nuevo comentario";

    // The column holds 200 characters; the whole comment is in the activity. An emoji is two characters and is not cut in half
    public static string CommentBody(string handle, string comment)
    {
        const int previewLength = 120;
        if (comment.Length <= previewLength)
        {
            return $"@{handle}: {comment}";
        }

        var end = char.IsHighSurrogate(comment[previewLength - 1]) ? previewLength - 1 : previewLength;
        return $"@{handle}: {comment[..end].TrimEnd()}…";
    }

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
