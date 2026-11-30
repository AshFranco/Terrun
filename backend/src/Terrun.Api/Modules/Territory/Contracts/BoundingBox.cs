using System.Globalization;

namespace Terrun.Api.Modules.Territory.Contracts;

// LLD §3.3: "minLon,minLat,maxLon,maxLat". A box that crosses the antimeridian is not supported (no city of the game
// is near it)
public readonly record struct BoundingBox(double MinLon, double MinLat, double MaxLon, double MaxLat)
{
    public static bool TryParse(string? value, out BoundingBox box)
    {
        box = default;
        var parts = value?.Split(',');
        if (parts is not { Length: 4 })
        {
            return false;
        }

        var numbers = new double[4];
        for (var i = 0; i < 4; i++)
        {
            if (!double.TryParse(parts[i].Trim(), NumberStyles.Float, CultureInfo.InvariantCulture, out numbers[i]) || !double.IsFinite(numbers[i]))
            {
                return false;
            }
        }

        box = new BoundingBox(numbers[0], numbers[1], numbers[2], numbers[3]);
        return box.MinLon is >= -180 and <= 180 && box.MaxLon is >= -180 and <= 180
            && box.MinLat is >= -90 and <= 90 && box.MaxLat is >= -90 and <= 90
            && box.MinLon < box.MaxLon && box.MinLat < box.MaxLat;
    }
}
