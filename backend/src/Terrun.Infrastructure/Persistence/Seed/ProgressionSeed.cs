using Terrun.Domain.Progression;

namespace Terrun.Infrastructure.Persistence.Seed;

// CTZ-37 (docs/producto/logros-y-retos.md, Diana) loaded by CTZ-70. Fixed ids, so the seed is the same in every database.
// The challenges are global, created by the system (created_by null) and recurring: the first edition starts on
// 2026-12-01 at 00:00 AST and ChallengeCloseJob opens the next one when it ends (D-47)
internal static class ProgressionSeed
{
    private static readonly DateTimeOffset _firstEdition = new(2026, 12, 1, 0, 0, 0, TimeSpan.FromHours(-4));

    public static readonly Achievement[] Achievements =
    [
        Achievement("7e70a000-0000-4000-8000-000000000001", 1, "first_footprint", "Primera huella", AchievementCategory.Consistency, "Completaste tu primera actividad en Terrun. Toda ruta empieza aquí.", "footsteps-outline", """{"metric":"total_activities","threshold":1}""", 50),
        Achievement("7e70a000-0000-4000-8000-000000000002", 2, "steady_pulse", "Pulso constante", AchievementCategory.Consistency, "Cinco salidas registradas: ya estás construyendo tu propio ritmo.", "pulse-outline", """{"metric":"total_activities","threshold":5}""", 100),
        Achievement("7e70a000-0000-4000-8000-000000000003", 3, "unstoppable_habit", "Hábito en marcha", AchievementCategory.Consistency, "Quince actividades completadas. Moverte ya es parte de tu semana.", "repeat-outline", """{"metric":"total_activities","threshold":15}""", 200),
        Achievement("7e70a000-0000-4000-8000-000000000004", 4, "two_week_spark", "Doble semana activa", AchievementCategory.Consistency, "Dos semanas seguidas saliendo al menos una vez. Tu constancia se nota.", "flame-outline", """{"metric":"streak_weeks","threshold":2}""", 100),
        Achievement("7e70a000-0000-4000-8000-000000000005", 5, "golden_month", "Mes de oro", AchievementCategory.Consistency, "Cuatro semanas consecutivas en movimiento, a tu ritmo y sin rendirte.", "calendar-outline", """{"metric":"streak_weeks","threshold":4}""", 250),
        Achievement("7e70a000-0000-4000-8000-000000000006", 6, "first_territory", "Bandera plantada", AchievementCategory.Territory, "Conquistaste tu primera zona (5 de 7 sub-celdas). Ya dejaste marca en el mapa.", "flag-outline", """{"metric":"zones_conquered","threshold":1}""", 50),
        Achievement("7e70a000-0000-4000-8000-000000000007", 7, "neighborhood_trail", "Rutas del barrio", AchievementCategory.Territory, "Cinco zonas conquistadas: empiezas a conocer cada esquina de tu sector.", "map-outline", """{"metric":"zones_conquered","threshold":5}""", 150),
        Achievement("7e70a000-0000-4000-8000-000000000008", 8, "urban_compass", "Brújula urbana", AchievementCategory.Territory, "Quince zonas en tu historial. Ninguna calle te detiene.", "compass-outline", """{"metric":"zones_conquered","threshold":15}""", 300),
        Achievement("7e70a000-0000-4000-8000-000000000009", 9, "city_atlas", "Atlas viviente", AchievementCategory.Territory, "Treinta zonas conquistadas: convertiste la ciudad en tu propio tablero.", "globe-outline", """{"metric":"zones_conquered","threshold":30}""", 500),
        Achievement("7e70a000-0000-4000-8000-000000000010", 10, "home_turf", "Cancha propia", AchievementCategory.Territory, "Tomaste el dominio activo de tu primera zona en los últimos 30 días.", "shield-outline", """{"metric":"zones_owned","threshold":1}""", 75),
        Achievement("7e70a000-0000-4000-8000-000000000011", 11, "sector_bastion", "Bastión del sector", AchievementCategory.Territory, "Dominas cinco zonas a la vez. Tu presencia manda en el mapa.", "shield-checkmark-outline", """{"metric":"zones_owned","threshold":5}""", 200),
        Achievement("7e70a000-0000-4000-8000-000000000012", 12, "territory_shift", "Cambio de mando", AchievementCategory.Territory, "Superaste la marca reciente de otra persona y tomaste el dominio de su zona.", "swap-horizontal-outline", """{"metric":"total_steals","threshold":1}""", 75),
        Achievement("7e70a000-0000-4000-8000-000000000013", 13, "bold_challenger", "Espíritu retador", AchievementCategory.Territory, "Cinco dominios disputados y ganados con esfuerzo propio en la calle.", "trophy-outline", """{"metric":"total_steals","threshold":5}""", 200),
        Achievement("7e70a000-0000-4000-8000-000000000014", 14, "five_k_milestone", "Meta 5K", AchievementCategory.Distance, "Recorriste 5 km en una sola salida, a tu propio paso.", "ribbon-outline", """{"metric":"activity_distance_m","threshold":5000}""", 100),
        Achievement("7e70a000-0000-4000-8000-000000000015", 15, "ten_k_milestone", "Horizonte 10K", AchievementCategory.Distance, "Alcanzaste los 10 km en una misma actividad. Gran resistencia.", "medal-outline", """{"metric":"activity_distance_m","threshold":10000}""", 200),
        Achievement("7e70a000-0000-4000-8000-000000000016", 16, "half_marathon_feat", "Espíritu 21K", AchievementCategory.Distance, "Completaste la distancia de medio maratón (21,1 km) en una sola jornada.", "star-outline", """{"metric":"activity_distance_m","threshold":21097}""", 400),
        Achievement("7e70a000-0000-4000-8000-000000000017", 17, "distance_25k", "Veinticinco en ruta", AchievementCategory.Distance, "Sumaste 25 km acumulados explorando tus calles.", "trail-sign-outline", """{"metric":"total_distance_m","threshold":25000}""", 150),
        Achievement("7e70a000-0000-4000-8000-000000000018", 18, "distance_100k", "Centenario urbano", AchievementCategory.Distance, "¡100 km acumulados en Terrun! Cada kilómetro cuenta en tu historia.", "diamond-outline", """{"metric":"total_distance_m","threshold":100000}""", 350),
        Achievement("7e70a000-0000-4000-8000-000000000019", 19, "dawn_patrol", "Al alba", AchievementCategory.Special, "Saliste antes de las 7:00 a. m. mientras la ciudad apenas despertaba.", "sunny-outline", """{"metric":"started_before_hour","threshold":7}""", 100),
        Achievement("7e70a000-0000-4000-8000-000000000020", 20, "rising_legend", "Ascenso nivel 5", AchievementCategory.Special, "Alcanzaste el nivel 5 sumando constancia, distancia y territorio.", "trending-up-outline", """{"metric":"level","threshold":5}""", 200),
    ];

    public static readonly Challenge[] Challenges =
    [
        Challenge("7e70a000-0000-4000-8000-100000000001", "Desafío de Arranque: 4 salidas a tu ritmo", "Registra 4 actividades válidas caminando, trotando o corriendo en 2 semanas. Sin importar la velocidad, lo que cuenta es salir.", ChallengeMetric.Activities, 4.00m, 14, 200),
        Challenge("7e70a000-0000-4000-8000-100000000002", "Exploración de Barrio: 5 zonas nuevas", "Descubre calles nuevas y conquista 5 zonas completas (5 de 7 sub-celdas) durante el mes.", ChallengeMetric.ZonesConquered, 5.00m, 30, 300),
        Challenge("7e70a000-0000-4000-8000-100000000003", "Travesía Urbana: 25 km acumulados", "Acumula 25 km en un mes sumando todas tus salidas. Ideal para construir fondo y constancia.", ChallengeMetric.DistanceM, 25000.00m, 30, 350),
    ];

    private static Achievement Achievement(
        string id, short sortOrder, string code, string name, AchievementCategory category, string description, string icon, string rule, int xp) => new()
        {
            Id = Guid.Parse(id),
            SortOrder = sortOrder,
            Code = code,
            Name = name,
            Category = category,
            Description = description,
            Icon = icon,
            Rule = rule,
            Xp = xp,
            IsActive = true,
        };

    private static Challenge Challenge(string id, string title, string description, ChallengeMetric metric, decimal goal, short days, int xp) => new()
    {
        Id = Guid.Parse(id),
        Title = title,
        Description = description,
        Metric = metric,
        Goal = goal,
        StartsAt = _firstEdition,
        EndsAt = _firstEdition.AddDays(days),
        Xp = xp,
        RecurrenceDays = days,
        IsActive = true,
    };
}
