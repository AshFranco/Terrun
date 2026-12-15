using System.Numerics;

namespace Terrun.Engine.Territory;

// LLD §2.3 zone_progress.cell_mask: bit n = the runner has visited sub-cell n (0..6) of the zone, in any activity
public static class ZoneMask
{
    public const int Full = (1 << H3Grid.SubCellsPerZone) - 1;

    public static int Of(IEnumerable<int> positions) => positions.Aggregate(0, (mask, position) => mask | Bit(position));

    public static int Bit(int position) =>
        position is >= 0 and < H3Grid.SubCellsPerZone
            ? 1 << position
            : throw new ArgumentOutOfRangeException(nameof(position), position, "A sub-cell position goes from 0 to 6.");

    public static int Count(int mask) => BitOperations.PopCount((uint)(mask & Full));

    // RF-20: a zone is conquered for good when the runner has visited at least territory.conquest_threshold sub-cells
    public static bool IsConquered(int mask, int threshold) => Count(mask) >= threshold;
}
