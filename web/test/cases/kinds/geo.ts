/**
 * The kind adapters of positions and coordinates (README 3.11 to 3.16), calling `src/core/geo`:
 * the code the app uses (TEST-4).
 */
import {
  coordinatesText,
  distanceM,
  inLv95Area,
  lv95ToWgs84,
  metresPerPt,
  recogniseCoordinates,
  wgs84ToLv95,
  type CoordinateFormat,
} from '../../../src/core/geo';
import type { KindAdapter } from '../engine/adapter';
import { required } from './required';

/** 3.11: metres per pt at the centre's latitude (DOM-5) and the view's width on the ground. */
export const mapScaleAdapter: KindAdapter<'map-scale'> = (input) => {
  const m = metresPerPt(required(input.lat, 'lat'), required(input.zoom, 'zoom'));
  return Promise.resolve({ m_per_pt: m, width_km: (required(input.width_pt, 'width_pt') * m) / 1000 });
};

type LatLonPair = readonly [number, number];
const fromDms = ([d, m, s]: readonly [number, number, number]): number => d + m / 60 + s / 3600;

/** 3.12: LV95 by MAP-10's formulas, unrounded, and whether LV95 is defined there (DOM-1). */
export const wgs84ToLv95Adapter: KindAdapter<'wgs84-to-lv95'> = (input) => {
  const one = ([lat, lon]: LatLonPair) => ({ ...wgs84ToLv95(lat, lon), defined: inLv95Area(lat, lon) });
  if (input.points !== undefined) {
    const all = input.points.map(one);
    return Promise.resolve({ e_m: all.map((p) => p.e), n_m: all.map((p) => p.n), defined: all.map((p) => p.defined) });
  }
  const lat = input.lat_dms !== undefined ? fromDms(input.lat_dms) : required(input.lat, 'lat');
  const lon = input.lon_dms !== undefined ? fromDms(input.lon_dms) : required(input.lon, 'lon');
  const p = one([lat, lon]);
  return Promise.resolve({ e_m: p.e, n_m: p.n, defined: p.defined });
};

/** 3.13: WGS84 by SRCH-24's formulas. */
export const lv95ToWgs84Adapter: KindAdapter<'lv95-to-wgs84'> = (input) =>
  Promise.resolve(lv95ToWgs84(required(input.e_m, 'e_m'), required(input.n_m, 'n_m')));

/** The `Coordinates` setting's names (MAP-10) as the app's values. */
const FORMATS: Readonly<Record<string, CoordinateFormat>> = {
  Decimal: 'decimal',
  'Degrees, minutes, seconds': 'dms',
  'Swiss grid LV95': 'lv95',
};

/** 3.14: the text of a position in a format of MAP-10, as the app writes it. */
export const coordinateTextAdapter: KindAdapter<'coordinate-text'> = (input) => {
  const format = FORMATS[required(input.format, 'format')];
  if (format === undefined) throw new Error(`unknown format ${String(input.format)}`);
  return Promise.resolve({ text: coordinatesText(required(input.lat, 'lat'), required(input.lon, 'lon'), format) });
};

/** 3.15: search texts recognised as coordinates (SRCH-22, SRCH-23), LV95 converted by SRCH-24. */
export const coordinateSearchAdapter: KindAdapter<'coordinate-search'> = (input) =>
  Promise.resolve({
    positions: required(input.texts, 'texts').map((text) => {
      const c = recogniseCoordinates(text);
      return c === undefined ? null : ([c.lat, c.lon] as const);
    }),
  });

/** 3.16: great-circle distances of DOM-3 from one position to each of the others. */
export const distanceAdapter: KindAdapter<'distance'> = (input) => {
  const [lat, lon] = required(input.from, 'from');
  return Promise.resolve({
    distances_m: required(input.to, 'to').map(([la, lo]) => distanceM({ lat, lon }, { lat: la, lon: lo })),
  });
};
