namespace Terrun.Domain.Territory;

// LLD §2.3: where the boundary of a neighborhood came from (ONE = Oficina Nacional de Estadística, OpenStreetMap or drawn
// by hand from the avenues that limit it)
public enum NeighborhoodSource
{
    One,
    Osm,
    Manual,
}
