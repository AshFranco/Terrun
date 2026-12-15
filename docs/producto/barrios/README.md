# Límites de barrios iniciales — Santo Domingo (`CTZ-93`)

**Responsable:** Diana (Product Owner) · **Fecha:** 30/11/2026  
**Desbloquea:** `CTZ-94` (semilla de barrios y reinado de barrio en el backend, `RF-23`, `D-04`, `LLD §2.3`).

## Archivo principal
- `barrios-santo-domingo.geojson` — `FeatureCollection` en **WGS84 (`EPSG:4326`)**, con geometrías `MultiPolygon` cerradas en sentido antihorario (RFC 7946), sin auto-intersecciones ni solapamientos entre barrios contiguos.

## Fuente y método
- La capa oficial de barrios de la ONE (Censo 2010) es de acceso restringido y OpenStreetMap solo cuenta con nodos puntuales para la mayoría de estos sectores.
- Los polígonos se construyeron a partir de los **límites viales de referencia del Distrito Nacional** (Polígono Central y Bella Vista), tomando las **intersecciones reales de las avenidas desde OpenStreetMap (Nominatim)** y compartiendo vértices exactos en las fronteras contiguas.
- El campo `source` usa `"manual"` para coincidir con el enum `neighborhood_source (one, osm, manual)` definido en `docs/02-LLD.md` §2.3.
- Verificado visualmente en `geojson.io` el `30/11/2026` sobre la cartografía de Santo Domingo (0 errores de geometría).

## Resumen de los 6 barrios incluidos

| Nombre (`name`) | `slug` | `city` | `country` | `source` | Límites viales de referencia | Área aprox. |
|---|---|---|---|---|---|---:|
| **Paraíso** | `paraiso` | Santo Domingo | `DO` | `manual` | N: Av. J. F. Kennedy · E: Av. A. Lincoln · S: Av. G. Mejía Ricart · O: Av. W. Churchill | 0,77 km² |
| **Serrallés** | `serralles` | Santo Domingo | `DO` | `manual` | N: Av. J. F. Kennedy · E: Av. Lope de Vega · S: Av. G. Mejía Ricart · O: Av. A. Lincoln | 0,65 km² |
| **Piantini** | `piantini` | Santo Domingo | `DO` | `manual` | N: Av. G. Mejía Ricart · E: Av. Lope de Vega · S: Av. 27 de Febrero · O: Av. W. Churchill | 1,27 km² |
| **Naco** | `naco` | Santo Domingo | `DO` | `manual` | N: Av. J. F. Kennedy · E: Av. Tiradentes · S: Av. 27 de Febrero · O: Av. Lope de Vega | 0,65 km² |
| **Evaristo Morales** | `evaristo-morales` | Santo Domingo | `DO` | `manual` | N: Av. G. Mejía Ricart · E: Av. W. Churchill · S: Av. 27 de Febrero · O: Av. Dr. Defilló | 1,41 km² |
| **Bella Vista** | `bella-vista` | Santo Domingo | `DO` | `manual` | N: Av. Rómulo Betancourt · E: Av. W. Churchill / Jiménez Moya · S: Av. Anacaona · O: Av. Núñez de Cáceres | 1,37 km² |
