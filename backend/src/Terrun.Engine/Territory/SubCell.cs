namespace Terrun.Engine.Territory;

// LLD §4.2: a sub-cell (H3 resolution zone + 1) touched by a route, its zone (the H3 parent) and its position 0..6
// inside the zone, which is the bit it sets in zone_progress.cell_mask
public sealed record SubCell(long ZoneH3, long CellH3, int Position);
