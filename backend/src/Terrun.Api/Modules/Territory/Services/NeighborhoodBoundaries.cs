using System.Security.Cryptography;
using System.Text;
using NetTopologySuite;
using NetTopologySuite.Geometries;
using Terrun.Api.Modules.Territory.Contracts;

namespace Terrun.Api.Modules.Territory.Services;

// #217 (D-72, D-75): the id and the boundary of a neighborhood from its GeoJSON
public static class NeighborhoodBoundaries
{
    private const int _wgs84Srid = 4326;
    private static readonly GeometryFactory _geometry = NtsGeometryServices.Instance.CreateGeometryFactory(_wgs84Srid);

    // RFC 4122 URL namespace, the one the CTZ-94 migration used for its fixed ids
    private static readonly Guid _urlNamespace = Guid.Parse("6ba7b811-9dad-11d1-80b4-00c04fd430c8");

    // D-72: UUID v5 of "terrun:neighborhood:{country}:{slug}", so a neighborhood has the same id in every environment
    public static Guid IdFor(string country, string slug)
    {
        Span<byte> name = stackalloc byte[16];
        _urlNamespace.TryWriteBytes(name, bigEndian: true, out _);
        var hash = SHA1.HashData([.. name, .. Encoding.UTF8.GetBytes($"terrun:neighborhood:{country}:{slug}")]);
        hash[6] = (byte)((hash[6] & 0x0F) | 0x50);
        hash[8] = (byte)((hash[8] & 0x3F) | 0x80);
        return new Guid(hash.AsSpan(0, 16), bigEndian: true);
    }

    // GeoJSON MultiPolygon ([lon, lat]) to geometry; the validator has already checked the shape of the coordinates
    public static MultiPolygon ToMultiPolygon(NeighborhoodGeometry geometry) =>
        _geometry.CreateMultiPolygon([.. geometry.Coordinates.Select(polygon =>
        {
            var rings = polygon.Select(ring => _geometry.CreateLinearRing([.. ring.Select(p => new Coordinate(p[0], p[1]))])).ToList();
            return _geometry.CreatePolygon(rings[0], [.. rings.Skip(1)]);
        })]);
}
