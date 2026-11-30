using Terrun.Api.Modules.Platform.Services;
using Terrun.Engine.Progression;

namespace Terrun.Api.Modules.Progression.Services;

// LLD §2.4: the XP of each thing and the level curve, read from system_setting (never fixed in the code)
public sealed class ProgressionSettings(SystemSettingsReader settings)
{
    private static readonly string[] _xpKeys =
    [
        SystemSettingsReader.XpPerKm,
        SystemSettingsReader.XpConquest,
        SystemSettingsReader.XpOwnership,
        SystemSettingsReader.XpSteal,
    ];

    public async Task<XpRules> XpRulesAsync(CancellationToken cancellationToken)
    {
        var values = await settings.GetNumbersAsync(_xpKeys, cancellationToken);
        return new XpRules(
            PerKm: (int)values[SystemSettingsReader.XpPerKm],
            Conquest: (int)values[SystemSettingsReader.XpConquest],
            Ownership: (int)values[SystemSettingsReader.XpOwnership],
            Steal: (int)values[SystemSettingsReader.XpSteal]);
    }

    public async Task<LevelCurve> LevelCurveAsync(CancellationToken cancellationToken)
    {
        var curve = await settings.GetAsync<CurveSetting>(SystemSettingsReader.XpLevelCurve, cancellationToken);
        return new LevelCurve(curve.Base, curve.Exponent);
    }

    private sealed record CurveSetting(double Base, double Exponent);
}
