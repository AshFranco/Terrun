using System.Net;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Terrun.Api.Modules.Platform.Contracts;
using Terrun.Domain.Errors;
using Terrun.Infrastructure.Persistence;

namespace Terrun.Api.Modules.Platform.Services;

// LLD §3.3 (M13, D-76): an admin reads and changes the parameters of the game without touching the database. Only the
// keys of the seed exist; a new value keeps the shape of the current one (a whole number stays whole, an object keeps
// its fields) and is positive, because every rule of the game is a positive quantity. The change is audited with the
// previous value and takes effect on the next read: SystemSettingsReader has no cache
public sealed class SystemSettingsAdmin(TerrunDbContext db, TimeProvider clock)
{
    // Rules whose change would break what is already stored: the zones are H3 cells of this resolution, and a zone has 7
    // sub-cells, so a conquest needs between 1 and 7 of them
    private const int _subCellsPerZone = 7;

    public async Task<IReadOnlyList<SystemSettingResponse>> ListAsync(CancellationToken cancellationToken)
    {
        var settings = await db.SystemSettings.AsNoTracking().OrderBy(s => s.Key).ToListAsync(cancellationToken);
        return [.. settings.Select(s => new SystemSettingResponse(s.Key, Parse(s.Value), s.Description, s.IsPublic, s.UpdatedBy, s.UpdatedAt))];
    }

    public async Task<SystemSettingResponse> UpdateAsync(Guid adminId, string key, JsonElement value, IPAddress? ip, CancellationToken cancellationToken)
    {
        var setting = await db.SystemSettings.SingleOrDefaultAsync(s => s.Key == key, cancellationToken)
            ?? throw new NotFoundException($"The setting '{key}' does not exist.");
        var current = Parse(setting.Value);
        if (Problem(key, current, value) is { } problem)
        {
            throw new FieldValidationException("value", problem);
        }

        var previous = setting.Value;
        setting.Value = value.GetRawText();
        setting.UpdatedBy = adminId;
        setting.UpdatedAt = clock.GetUtcNow();
        db.RecordSettingChange(adminId, key, previous, setting.Value, ip);
        await db.SaveChangesAsync(cancellationToken);

        return new SystemSettingResponse(setting.Key, Parse(setting.Value), setting.Description, setting.IsPublic, setting.UpdatedBy, setting.UpdatedAt);
    }

    private static string? Problem(string key, JsonElement current, JsonElement value)
    {
        if (key == SystemSettingsReader.TerritoryZoneResolution)
        {
            return "territory.zone_resolution cannot change: every zone already stored is a cell of this resolution.";
        }

        // 0 turns the smoothing off, and going back to a decimal must stay possible
        if (key == SystemSettingsReader.ActivityDistanceSmoothing)
        {
            return value.ValueKind == JsonValueKind.Number && value.GetDouble() >= 0 ? null : $"{key} must be a number, 0 or more.";
        }

        if (ShapeProblem(current, value, key) is { } problem)
        {
            return problem;
        }

        return key == SystemSettingsReader.TerritoryConquestThreshold && value.GetDouble() > _subCellsPerZone
            ? $"territory.conquest_threshold cannot be more than the {_subCellsPerZone} sub-cells of a zone."
            : null;
    }

    private static string? ShapeProblem(JsonElement current, JsonElement value, string path) => current.ValueKind switch
    {
        JsonValueKind.Number when value.ValueKind != JsonValueKind.Number => $"{path} must be a number.",
        JsonValueKind.Number when value.GetDouble() <= 0 => $"{path} must be greater than 0.",
        JsonValueKind.Number when IsWhole(current) && !IsWhole(value) => $"{path} must be a whole number.",
        JsonValueKind.Number => null,
        JsonValueKind.Object when value.ValueKind != JsonValueKind.Object => $"{path} must be an object.",
        JsonValueKind.Object => ObjectProblem(current, value, path),
        _ when value.ValueKind != current.ValueKind => $"{path} must keep the type of its current value.",
        _ => null,
    };

    private static string? ObjectProblem(JsonElement current, JsonElement value, string path)
    {
        var fields = current.EnumerateObject().Select(p => p.Name).Order().ToList();
        if (!fields.SequenceEqual(value.EnumerateObject().Select(p => p.Name).Order()))
        {
            return $"{path} must have exactly the fields {string.Join(", ", fields)}.";
        }

        return current.EnumerateObject()
            .Select(field => ShapeProblem(field.Value, value.GetProperty(field.Name), $"{path}.{field.Name}"))
            .FirstOrDefault(problem => problem is not null);
    }

    private static bool IsWhole(JsonElement number) => number.TryGetInt64(out _);

    private static JsonElement Parse(string json)
    {
        using var document = JsonDocument.Parse(json);
        return document.RootElement.Clone();
    }
}
