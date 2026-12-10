/**
 * The places table of steps 18 and 36 (STEPS.md 6.2): one GeoJSON feature per row, in order.
 * Columns: `osm` (required: `N`, `W` or `R` and the id), `lat` and `lon` (required, degrees) and
 * any of key, value, type, name, street, housenumber, city, county, state, countrycode, extent
 * (`<west>, <north>, <east>, <south>`). An empty cell leaves the field out, `<empty>` sends an
 * empty string and `<blank>` two spaces.
 */
import type { PlaceRow } from '../../../src/e2e/test-api';
import { parseN } from './params';

const TEXT_COLUMNS = [
  'key',
  'value',
  'type',
  'name',
  'street',
  'housenumber',
  'city',
  'county',
  'state',
  'countrycode',
] as const;
const ALL = new Set<string>(['osm', 'lat', 'lon', 'extent', ...TEXT_COLUMNS]);

function cell(v: string): string | undefined {
  if (v === '') return undefined;
  if (v === '<empty>') return '';
  if (v === '<blank>') return '  ';
  return v;
}

export function placeRows(rows: Record<string, string>[], header: string[]): PlaceRow[] {
  for (const h of header) if (!ALL.has(h)) throw new Error(`the places table has an unknown column "${h}"`);
  for (const req of ['osm', 'lat', 'lon'])
    if (!header.includes(req)) throw new Error(`the places table needs the column "${req}"`);
  return rows.map((r) => {
    const osm = r['osm'] ?? '';
    if (!/^[NWR]\d+$/.test(osm)) throw new Error(`osm "${osm}" is not N, W or R and an id`);
    const place: PlaceRow = { osm, lat: parseN(r['lat'] ?? ''), lon: parseN(r['lon'] ?? '') };
    for (const c of TEXT_COLUMNS) {
      const v = cell(r[c] ?? '');
      if (v !== undefined) place[c] = v;
    }
    const ext = cell(r['extent'] ?? '');
    if (ext !== undefined) {
      const parts = ext.split(',').map((s) => parseN(s));
      if (parts.length !== 4) throw new Error(`extent "${ext}" is not <west>, <north>, <east>, <south>`);
      place.extent = parts as [number, number, number, number];
    }
    return place;
  });
}
