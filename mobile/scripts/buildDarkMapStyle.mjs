/**
 * Builds `assets/map/terrun-dark-style.json`, the dark map of P-07, from the OpenFreeMap dark style.
 *
 *   node scripts/buildDarkMapStyle.mjs [path-or-url]
 *
 * What changes: streets sit above the zones (see the anchors below), water cuts the zones at the
 * shore, and only main streets carry a readable name. Tiles, fonts and attribution stay the same.
 */
import { readFile, writeFile } from 'node:fs/promises';

const SOURCE = process.argv[2] ?? 'https://tiles.openfreemap.org/styles/dark';
const TARGET = new URL('../assets/map/terrun-dark-style.json', import.meta.url);

const LAND = '#10141D';
const WATER = '#081420';
const LABEL_HALO = '#0B0D12';

const style = JSON.parse(
  SOURCE.startsWith('http') ? await (await fetch(SOURCE)).text() : await readFile(SOURCE, 'utf8'),
);

const byZoom = (...stops) => ['interpolate', ['linear'], ['zoom'], ...stops];
const find = (id) => {
  const layer = style.layers.find((candidate) => candidate.id === id);
  if (!layer) {
    throw new Error(`OpenFreeMap changed: layer "${id}" is missing`);
  }
  return layer;
};
const paint = (id, values) => {
  const layer = find(id);
  layer.paint = { ...layer.paint, ...values };
};
const take = (id) => style.layers.splice(style.layers.indexOf(find(id)), 1)[0];

paint('background', { 'background-color': LAND });
paint('water', { 'fill-color': WATER });
paint('waterway', { 'line-color': '#0B1B2A' });
paint('landuse_residential', { 'fill-color': '#131824', 'fill-opacity': 0.6 });
paint('landuse_park', { 'fill-color': '#13211F' });
delete find('landcover_wood').paint['fill-pattern'];
paint('landcover_wood', { 'fill-color': '#13211F' });
paint('building', { 'fill-color': '#171D2A', 'fill-outline-color': '#1D2433' });
paint('highway_major_casing', { 'line-color': LAND });
paint('highway_major_inner', { 'line-color': '#3A4660' });
paint('highway_major_subtle', { 'line-color': '#323C52' });
paint('highway_motorway_casing', { 'line-color': LAND });
paint('highway_motorway_inner', { 'line-color': '#4A5877' });
paint('highway_motorway_subtle', { 'line-color': '#323C52' });
paint('road_area_pier', { 'fill-color': LAND });
paint('road_pier', { 'line-color': LAND });
take('boundary_state');

// Order: land, [zone fills] small streets, [zone borders] water and shore, main streets, names.
const smallStreets = ['highway_path', 'highway_minor'].map(take);
for (const street of smallStreets) {
  street.paint = {
    ...street.paint,
    'line-color': street.id === 'highway_path' ? '#2A3448' : '#36425A',
    'line-opacity': byZoom(12, 0.22, 14, 0.55, 16, 0.8),
  };
}
const water = take('water');
const shore = {
  id: 'terrun-shore',
  type: 'line',
  source: 'openmaptiles',
  'source-layer': 'water',
  filter: [
    'all',
    water.filter,
    ['match', ['get', 'class'], ['ocean', 'river', 'lake'], true, false],
  ],
  paint: { 'line-color': '#2B5370', 'line-width': byZoom(11, 0.8, 16, 1.6) },
};
const shoreGlow = {
  ...shore,
  id: 'terrun-shore-glow',
  paint: {
    'line-color': '#16344A',
    'line-width': byZoom(11, 5, 16, 16),
    'line-blur': byZoom(11, 4, 16, 12),
    'line-opacity': 0.8,
  },
};
const bridges = smallStreets.map((street) => ({
  ...street,
  id: `${street.id}-bridge`,
  filter: ['all', street.filter, ['==', ['get', 'brunnel'], 'bridge']],
}));
style.layers.splice(
  style.layers.indexOf(find('road_area_pier')),
  0,
  ...smallStreets,
  water,
  shoreGlow,
  shore,
  ...bridges,
);

// Names: main streets only, in their own case, white with a dark halo.
take('highway_name_motorway');
take('road_oneway');
take('road_oneway_opposite');
const oldNames = find('highway_name_other');
const streetNames = (id, classes, minzoom, color, size, font) => ({
  ...oldNames,
  id,
  minzoom,
  filter: ['match', ['get', 'class'], classes, true, false],
  layout: {
    ...oldNames.layout,
    'text-max-angle': 38,
    'text-field': ['coalesce', ['get', 'name'], ''],
    'text-transform': 'none',
    'text-font': [font],
    'text-size': size,
    'symbol-spacing': 380,
    'text-padding': 4,
  },
  paint: {
    'text-color': color,
    'text-halo-color': LABEL_HALO,
    'text-halo-width': 1.8,
    'text-halo-blur': 0.4,
  },
});
// From afar the joined zones go above the streets, and the sea still cuts them.
const seaFromAfar = {
  ...water,
  id: 'terrun-sea-from-afar',
  maxzoom: 13,
  filter: ['all', water.filter, ['==', ['get', 'class'], 'ocean']],
};
style.layers.splice(
  style.layers.indexOf(oldNames),
  1,
  seaFromAfar,
  streetNames(
    'terrun-name-tertiary',
    ['tertiary'],
    15,
    '#C3CCDD',
    byZoom(15, 11, 18, 14),
    'Noto Sans Regular',
  ),
  streetNames(
    'terrun-name-secondary',
    ['secondary'],
    13.2,
    '#DDE3EE',
    byZoom(13, 11, 17, 14),
    'Noto Sans Regular',
  ),
  streetNames(
    'terrun-name-primary',
    ['motorway', 'trunk', 'primary'],
    11.8,
    '#F2F5FA',
    byZoom(12, 10, 13.5, 11.5, 17, 15),
    'Noto Sans Bold',
  ),
);

for (const layer of style.layers.filter(({ id }) => id.startsWith('place_'))) {
  layer.paint = {
    ...layer.paint,
    'text-color': '#A9B8D6',
    'text-halo-color': LAND,
    'text-halo-width': 1.5,
  };
  if (layer.layout?.['text-field']) {
    layer.layout = { ...layer.layout, 'text-field': ['coalesce', ['get', 'name'], ''] };
  }
}
find('place_other').minzoom = 14.5;
paint('water_name', { 'text-color': '#7FA6C9', 'text-halo-color': WATER });

await writeFile(TARGET, `${JSON.stringify(style, null, 2)}\n`);
