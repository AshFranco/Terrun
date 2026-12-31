using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Terrun.Api.Tests.Infrastructure;

namespace Terrun.Api.Tests.Platform;

public sealed class OpenApiTests
{
    [Fact]
    public async Task GetOpenApiDocument_OutsideProduction_ReturnsOpenApi31()
    {
        await using var factory = new TerrunApiFactory(TerrunApiFactory.UnreachableDatabase);
        using var client = factory.CreateClient();

        var response = await client.GetAsync("/openapi/v1.json", TestContext.Current.CancellationToken);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Contains("\"openapi\": \"3.1", await response.Content.ReadAsStringAsync(TestContext.Current.CancellationToken), StringComparison.Ordinal);
    }

    [Fact]
    public async Task GetSwaggerUi_OutsideProduction_ReturnsPage()
    {
        await using var factory = new TerrunApiFactory(TerrunApiFactory.UnreachableDatabase);
        using var client = factory.CreateClient();

        var response = await client.GetAsync("/swagger/index.html", TestContext.Current.CancellationToken);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    [Fact]
    public async Task GetOpenApiDocument_Always_DeclaresBearerOnlyOnProtectedOperations()
    {
        await using var factory = new TerrunApiFactory(TerrunApiFactory.UnreachableDatabase);
        using var client = factory.CreateClient();

        var document = await client.GetFromJsonAsync<JsonElement>("/openapi/v1.json", TestContext.Current.CancellationToken);
        var paths = document.GetProperty("paths");

        Assert.Equal("bearer", document.GetProperty("components").GetProperty("securitySchemes").GetProperty("Bearer").GetProperty("scheme").GetString());
        Assert.True(paths.GetProperty("/api/v1/auth/logout").GetProperty("post").TryGetProperty("security", out _));
        Assert.False(paths.GetProperty("/api/v1/auth/login").GetProperty("post").TryGetProperty("security", out _));
        Assert.False(paths.GetProperty("/api/v1/auth/forgot-password").GetProperty("post").TryGetProperty("security", out _));
        Assert.False(paths.GetProperty("/api/v1/auth/reset-password").GetProperty("post").TryGetProperty("security", out _));
    }

    // LLD §3.1: query parameters in camelCase and GeoJSON "type" always present, as the app types read them (CTZ-32)
    [Fact]
    public async Task GetOpenApiDocument_ActivityEndpoints_UseCamelCaseQueriesAndARequiredGeoJsonType()
    {
        await using var factory = new TerrunApiFactory(TerrunApiFactory.UnreachableDatabase);
        using var client = factory.CreateClient();

        var document = await client.GetFromJsonAsync<JsonElement>("/openapi/v1.json", TestContext.Current.CancellationToken);
        var parameters = document.GetProperty("paths").GetProperty("/api/v1/me/activities").GetProperty("get").GetProperty("parameters")
            .EnumerateArray().Select(p => p.GetProperty("name").GetString());
        var routeRequired = document.GetProperty("components").GetProperty("schemas").GetProperty("RouteResponse").GetProperty("required")
            .EnumerateArray().Select(r => r.GetString());

        Assert.Equal(["type", "from", "to", "limit", "cursor"], parameters);
        Assert.Contains("type", routeRequired);
    }

    // CTZ-17 (LLD §3.2): public legal/settings endpoints have no bearer requirement, /me/consents requires bearer, and
    // their typed schemas are published for npm run api:types
    [Fact]
    public async Task GetOpenApiDocument_LegalAndPublicSettingsEndpoints_DeclareExpectedSecurityAndSchemas()
    {
        await using var factory = new TerrunApiFactory(TerrunApiFactory.UnreachableDatabase);
        using var client = factory.CreateClient();

        var document = await client.GetFromJsonAsync<JsonElement>("/openapi/v1.json", TestContext.Current.CancellationToken);
        var paths = document.GetProperty("paths");
        var schemas = document.GetProperty("components").GetProperty("schemas");

        Assert.False(paths.GetProperty("/api/v1/legal/current").GetProperty("get").TryGetProperty("security", out _));
        Assert.False(paths.GetProperty("/api/v1/settings/public").GetProperty("get").TryGetProperty("security", out _));
        Assert.True(paths.GetProperty("/api/v1/me/consents").GetProperty("post").TryGetProperty("security", out _));
        Assert.True(schemas.TryGetProperty("LegalDocumentResponse", out _));
        Assert.True(schemas.TryGetProperty("AcceptConsentsRequest", out _));
        Assert.True(schemas.TryGetProperty("ConsentResponse", out _));
        Assert.True(schemas.TryGetProperty("PublicSettingsResponse", out var publicSettings));
        Assert.True(publicSettings.GetProperty("properties").TryGetProperty("territory", out _));
        Assert.True(publicSettings.GetProperty("properties").TryGetProperty("activity", out _));
        Assert.True(publicSettings.GetProperty("properties").TryGetProperty("xp", out _));
        Assert.True(publicSettings.GetProperty("properties").TryGetProperty("privacy", out _));
    }

    // CTZ-41 (LLD §3.3, D-41): the map endpoints publish camelCase queries, the 422 of a box too large and the zone
    // statuses of the app in snake_case
    [Fact]
    public async Task GetOpenApiDocument_TerritoryEndpoints_DeclareQueriesErrorsAndZoneStatuses()
    {
        await using var factory = new TerrunApiFactory(TerrunApiFactory.UnreachableDatabase);
        using var client = factory.CreateClient();

        var document = await client.GetFromJsonAsync<JsonElement>("/openapi/v1.json", TestContext.Current.CancellationToken);
        var paths = document.GetProperty("paths");
        var map = paths.GetProperty("/api/v1/zones").GetProperty("get");
        var conquests = paths.GetProperty("/api/v1/me/conquests").GetProperty("get");
        var statuses = document.GetProperty("components").GetProperty("schemas").GetProperty("ZoneStatus").GetProperty("enum");

        Assert.Equal(["bbox"], map.GetProperty("parameters").EnumerateArray().Select(p => p.GetProperty("name").GetString()));
        Assert.True(map.GetProperty("responses").TryGetProperty("422", out _));
        Assert.True(map.TryGetProperty("security", out _));
        Assert.Equal(["limit", "cursor"], conquests.GetProperty("parameters").EnumerateArray().Select(p => p.GetProperty("name").GetString()));
        Assert.True(paths.TryGetProperty("/api/v1/zones/{h3}", out _));
        Assert.True(paths.TryGetProperty("/api/v1/me/territory", out _));
        Assert.True(paths.TryGetProperty("/api/v1/zones/{h3}/events", out _));
        Assert.True(paths.TryGetProperty("/api/v1/me/owned-zones", out _));
        Assert.Equal(["limit", "cursor", "scope"], paths.GetProperty("/api/v1/feed").GetProperty("get").GetProperty("parameters").EnumerateArray().Select(p => p.GetProperty("name").GetString()));
        Assert.True(paths.TryGetProperty("/api/v1/me/devices", out _));
        Assert.True(paths.TryGetProperty("/api/v1/achievements", out _));
        Assert.True(paths.TryGetProperty("/api/v1/users/{id}/achievements", out _));
        Assert.Equal(["status"], paths.GetProperty("/api/v1/challenges").GetProperty("get").GetProperty("parameters").EnumerateArray().Select(p => p.GetProperty("name").GetString()));
        Assert.True(paths.GetProperty("/api/v1/challenges/{id}/enrollment").GetProperty("post").GetProperty("responses").TryGetProperty("422", out _));
        Assert.True(paths.TryGetProperty("/api/v1/challenges/{id}/standings", out _));
        Assert.True(paths.TryGetProperty("/api/v1/me/devices/{token}", out _));
        Assert.True(paths.TryGetProperty("/api/v1/me/notifications/unread-count", out _));
        Assert.True(paths.GetProperty("/api/v1/me/notifications/{id}/read").GetProperty("post").GetProperty("responses").TryGetProperty("404", out _));
        Assert.True(paths.TryGetProperty("/api/v1/me/notifications/read-all", out _));
        Assert.Equal(["limit", "cursor"], paths.GetProperty("/api/v1/me/notifications").GetProperty("get").GetProperty("parameters").EnumerateArray().Select(p => p.GetProperty("name").GetString()));
        Assert.Equal(["limit", "cursor"], paths.GetProperty("/api/v1/me/xp").GetProperty("get").GetProperty("parameters").EnumerateArray().Select(p => p.GetProperty("name").GetString()));
        Assert.Equal(["free", "in_progress", "conquered", "owned_by_me", "owned_by_other"], statuses.EnumerateArray().Select(v => v.GetString()));
    }

    // D-42: with strict number handling no schema offers "string" as an alternative to a number, so the app types say
    // number (not number | string)
    [Fact]
    public async Task GetOpenApiDocument_AnyNumber_IsTypedOnlyAsANumber()
    {
        await using var factory = new TerrunApiFactory(TerrunApiFactory.UnreachableDatabase);
        using var client = factory.CreateClient();

        var document = await client.GetFromJsonAsync<JsonElement>("/openapi/v1.json", TestContext.Current.CancellationToken);
        var mixed = new List<string>();
        CollectNumberOrString(document, "$", mixed);

        Assert.Empty(mixed);
    }

    private static void CollectNumberOrString(JsonElement element, string path, List<string> found)
    {
        if (element.ValueKind == JsonValueKind.Object)
        {
            if (element.TryGetProperty("type", out var type) && type.ValueKind == JsonValueKind.Array)
            {
                var types = type.EnumerateArray().Select(t => t.GetString()).ToList();
                if (types.Contains("string") && (types.Contains("number") || types.Contains("integer")))
                {
                    found.Add(path);
                }
            }

            foreach (var property in element.EnumerateObject())
            {
                CollectNumberOrString(property.Value, $"{path}.{property.Name}", found);
            }
        }
        else if (element.ValueKind == JsonValueKind.Array)
        {
            var index = 0;
            foreach (var item in element.EnumerateArray())
            {
                CollectNumberOrString(item, $"{path}[{index++}]", found);
            }
        }
    }
}
