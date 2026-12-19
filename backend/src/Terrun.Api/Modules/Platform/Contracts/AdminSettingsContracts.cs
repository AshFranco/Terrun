using System.Text.Json;

namespace Terrun.Api.Modules.Platform.Contracts;

// LLD §3.3 (M13, D-76): the parameters of the game as an admin sees them; value is the stored JSON
public sealed record SystemSettingResponse(string Key, JsonElement Value, string Description, bool IsPublic, Guid? UpdatedBy, DateTimeOffset UpdatedAt);

public sealed record UpdateSystemSettingRequest(JsonElement Value);
