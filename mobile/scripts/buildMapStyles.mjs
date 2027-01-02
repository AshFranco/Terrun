/**
 * Builds `assets/map/terrun-dark-style.json` and `terrun-light-style.json`, the maps of P-07. Both
 * come from the OpenFreeMap dark style, so they have the same layers in the same order and only
 * the colors change.
 *
 *   node scripts/buildMapStyles.mjs [path-or-url]
 *
 * What changes: streets sit above the zones (see the anchors below), water cuts the zones at the
 * shore, and only main streets carry a readable name. Tiles, fonts and attribution stay the same.
 */
/* global process, fetch, URL */
import { readFile, writeFile } from 'node:fs/promises';

const SOURCE = process.argv[2] ?? 'https://tiles.openfreemap.org/styles/dark';

/** `others` paints the layers of the source style that the dark map keeps as they come. */
const THEMES = {
  dark: {
    land: '#10141D',
    water: '#081420',
    waterway: '#0B1B2A',
    residential: '#131824',
    green: '#13211F',
    building: '#171D2A',
    buildingOutline: '#1D2433',
    mainCasing: '#10141D',
    main: '#3A4660',
    motorwayCasing: '#10141D',
    motorway: '#4A5877',
    subtle: '#323C52',
    path: '#2A3448',
    minor: '#36425A',
    shore: '#2B5370',
    shoreGlow: '#16344A',
    nameTertiary: '#C3CCDD',
    nameSecondary: '#DDE3EE',
    namePrimary: '#F2F5FA',
    nameHalo: '#0B0D12',
    place: '#A9B8D6',
    waterName: '#7FA6C9',
    others: {},
  },
  light: {
    land: '#EEF1F6',
    water: '#C7DCEB',
    waterway: '#B7D0E2',
    residential: '#E8ECF3',
    green: '#DCE9DF',
    building: '#E1E6EE',
    buildingOutline: '#D3DAE5',
    mainCasing: '#B9C3D4',
    main: '#FFFFFF',
    motorwayCasing: '#9CA9BF',
    motorway: '#FFFFFF',
    subtle: '#C3CCDB',
    path: '#B9C3D4',
    minor: '#A9B5C9',
    shore: '#5E93B7',
    shoreGlow: '#A6C8DD',
    nameTertiary: '#3F4A60',
    nameSecondary: '#2A3346',
    namePrimary: '#0B0D12',
    nameHalo: '#FFFFFF',
    place: '#3F4D68',
    waterName: '#2F5F85',
    others: {
      landcover_ice_shelf: '#FFFFFF',
      landcover_glacier: '#FFFFFF',
      'aeroway-taxiway': '#D5DBE6',
      'aeroway-runway-casing': '#C3CCDB',
      'aeroway-area': '#E1E6EE',
      'aeroway-runway': '#FFFFFF',
      railway_transit: '#C3CCDB',
      railway_transit_dashline: '#EEF1F6',
      railway_minor: '#C3CCDB',
      railway_minor_dashline: '#EEF1F6',
      railway: '#C3CCDB',
      railway_dashline: '#EEF1F6',
      'boundary_country_z0-4': '#8C97AC',
      'boundary_country_z5-': '#8C97AC',
    },
  },
};

const source = SOURCE.startsWith('http')
  ? await (await fetch(SOURCE)).text()
  : await readFile(SOURCE, 'utf8');
for (const [name, colors] of Object.entries(THEMES)) {
  const target = new URL(`../assets/map/terrun-${name}-style.json`, import.meta.url);
  await writeFile(target, `${JSON.stringify(buildStyle(source, colors), null, 2)}\n`);
}

function buildStyle(sourceText, colors) {
  const style = JSON.parse(sourceText);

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

  paint('background', { 'background-color': colors.land });
  paint('water', { 'fill-color': colors.water });
  paint('waterway', { 'line-color': colors.waterway });
  paint('landuse_residential', { 'fill-color': colors.residential, 'fill-opacity': 0.6 });
  paint('landuse_park', { 'fill-color': colors.green });
  delete find('landcover_wood').paint['fill-pattern'];
  paint('landcover_wood', { 'fill-color': colors.green });
  paint('building', {
    'fill-color': colors.building,
    'fill-outline-color': colors.buildingOutline,
  });
  paint('highway_major_casing', { 'line-color': colors.mainCasing });
  paint('highway_major_inner', { 'line-color': colors.main });
  paint('highway_major_subtle', { 'line-color': colors.subtle });
  paint('highway_motorway_casing', { 'line-color': colors.motorwayCasing });
  paint('highway_motorway_inner', { 'line-color': colors.motorway });
  paint('highway_motorway_subtle', { 'line-color': colors.subtle });
  paint('road_area_pier', { 'fill-color': colors.land });
  paint('road_pier', { 'line-color': colors.land });
  for (const [id, color] of Object.entries(colors.others)) {
    paint(id, { [`${find(id).type}-color`]: color });
  }
  take('boundary_state');

  // Order: land, [zone fills] small streets, [zone borders] water and shore, main streets, names.
  const smallStreets = ['highway_path', 'highway_minor'].map(take);
  for (const street of smallStreets) {
    street.paint = {
      ...street.paint,
      'line-color': street.id === 'highway_path' ? colors.path : colors.minor,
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
    paint: { 'line-color': colors.shore, 'line-width': byZoom(11, 0.8, 16, 1.6) },
  };
  const shoreGlow = {
    ...shore,
    id: 'terrun-shore-glow',
    paint: {
      'line-color': colors.shoreGlow,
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

  // Names: main streets only, in their own case, with a halo.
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
      'text-halo-color': colors.nameHalo,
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
      colors.nameTertiary,
      byZoom(15, 11, 18, 14),
      'Noto Sans Regular',
    ),
    streetNames(
      'terrun-name-secondary',
      ['secondary'],
      13.2,
      colors.nameSecondary,
      byZoom(13, 11, 17, 14),
      'Noto Sans Regular',
    ),
    streetNames(
      'terrun-name-primary',
      ['motorway', 'trunk', 'primary'],
      11.8,
      colors.namePrimary,
      byZoom(12, 10, 13.5, 11.5, 17, 15),
      'Noto Sans Bold',
    ),
  );

  for (const layer of style.layers.filter(({ id }) => id.startsWith('place_'))) {
    layer.paint = {
      ...layer.paint,
      'text-color': colors.place,
      'text-halo-color': colors.land,
      'text-halo-width': 1.5,
    };
    if (layer.layout?.['text-field']) {
      layer.layout = { ...layer.layout, 'text-field': ['coalesce', ['get', 'name'], ''] };
    }
  }
  find('place_other').minzoom = 14.5;
  paint('water_name', { 'text-color': colors.waterName, 'text-halo-color': colors.water });

  return style;
}
