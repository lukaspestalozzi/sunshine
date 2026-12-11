/**
 * The case kinds of spec/cases/README.md section 3, as one frozen table: for each kind, the
 * fields of `[input]`, the fields of `[expected]` with the comparison each one uses (README 2.7),
 * the names of the `[tolerance]` entries, and the fields that a kind adapter returns.
 *
 * Only this table decides which fields exist. A kind adapter receives a case's input and context
 * and returns computed values; it cannot add a field, a tolerance or a comparison. A case with a
 * kind, an input field or an expected field that is not here fails (README 2.7, 2.8).
 */
import type { Instant } from './times';

/** How an `[input]` field is read. */
export type InputType =
  | 'number' // a float or an integer
  | 'integer'
  | 'date' // YYYY-MM-DD (2.3)
  | 'zone' // IANA id (2.3)
  | 'time' // a time of 2.3
  | 'times' // array of times
  | 'position' // [lat, lon]
  | 'positions' // array of [lat, lon]
  | 'numbers' // array of numbers
  | 'number-or-numbers'
  | 'positive-integers'
  | 'colours' // array of "#RRGGBB"
  | 'height-grid' // rows of heights
  | 'samples' // REF-42's pinned pixels
  | 'terrain' // synthetic terrain of 2.5
  | 'dms' // [degrees, minutes, seconds] (2.1)
  | 'strings'
  | 'resolution' // "Fast", "Normal" or "Detailed"
  | 'coordinate-format'; // the names of the Coordinates setting

/** How an `[expected]` field is compared (README 2.7 and the kind's own rules). */
export type ExpectedType =
  | 'number' // within the field's tolerance
  | 'azimuth' // a number, the difference taken around the circle
  | 'integer' // exact
  | 'boolean' // exact
  | 'string' // exact
  | 'state' // "sun", "shade" or "unknown", exact
  | 'whole-day' // "above", "below" or "neither", exact
  | 'event' // a time within event_minutes, or "present", or "absent" (3.2)
  | 'event-window' // the event, rounded to the minute, inside [from, to] widened (3.2)
  | 'event-order' // the events occur in this order (3.2)
  | 'periods' // sun periods, with the boundary and sliver tolerances (3.4)
  | 'min-period-count' // at least this many known periods (3.4)
  | 'number-list' // element by element, each within the field's tolerance
  | 'integer-list' // element by element, exact
  | 'state-list' // element by element, exact
  | 'tile-set' // a set of "z/x/y" keys
  | 'position-list' // element by element, latitude and longitude within the tolerance
  | 'regions' // overlay regions by northward distance (3.10)
  | 'every-cell' // every cell concerned has this state (3.10)
  | 'min-percent'; // at least this share (3.10)

export interface KindSpec {
  readonly input: Readonly<Record<string, InputType>>;
  /** Input fields that every case of the kind holds. */
  readonly required: readonly string[];
  readonly expected: Readonly<Record<string, ExpectedType>>;
  /**
   * Expected fields that the runner checks on other computed fields, named here; the adapter
   * does not return them (e.g. `sunrise_between` is checked on the computed `sunrise`).
   */
  readonly derived: Readonly<Record<string, readonly string[]>>;
  /** Every `[tolerance]` entry the kind defines. Any other entry makes the case fail. */
  readonly tolerances: readonly string[];
  /**
   * The input field that turns every expected field into a list with one value per element
   * (2.2 `points`; 3.7 `azimuth_deg` as an array), except the fields named in `except`.
   */
  readonly perElement?: { readonly field: string; readonly except: readonly string[] };
  /** Expected fields that hold one value per entry of an input field (the first one present). */
  readonly lengths?: Readonly<Record<string, readonly string[]>>;
  /** The kind's rules that combine input fields; returns what is wrong. */
  readonly check: (input: Readonly<Record<string, unknown>>, dem: readonly string[]) => string[];
}

/** A number field's tolerance entries: absolute, asymmetric, or relative (README 2.7). */
function forms(field: string): string[] {
  return [field, `${field}_below`, `${field}_above`, `${field}_percent`];
}

const has = (input: Readonly<Record<string, unknown>>, field: string): boolean => field in input;

/** Exactly one of the groups is complete, and no field of the other groups is present. */
function oneOf(input: Readonly<Record<string, unknown>>, groups: readonly (readonly string[])[]): string[] {
  const present = groups.filter((g) => g.some((f) => has(input, f)));
  const complete = present.filter((g) => g.every((f) => has(input, f)));
  if (present.length === 1 && complete.length === 1) return [];
  const names = groups.map((g) => g.join(' + ')).join('; or ');
  return [`the input needs exactly one of: ${names}`];
}

/** Synthetic data (terrain, a profile) and pinned tiles exclude each other (2.4, 2.5). */
function terrainOrDem(input: Readonly<Record<string, unknown>>, dem: readonly string[], field: string): string[] {
  if (has(input, field) && dem.length > 0) return [`a case with ${field} has dem = []`];
  if (!has(input, field) && dem.length === 0) return [`the case needs ${field} or tile sets in dem`];
  return [];
}

const SUN_EVENTS = ['civil_dawn', 'sunrise', 'sunset', 'civil_dusk'] as const;

const KINDS_TABLE = {
  // 3.1
  'sun-position': {
    input: { lat: 'number', lon: 'number', date: 'date', time: 'time', zone: 'zone' },
    required: ['lat', 'lon', 'date', 'time', 'zone'],
    expected: {
      azimuth_deg: 'azimuth',
      elevation_deg: 'number',
      geometric_elevation_deg: 'number',
      refraction_deg: 'number',
      elevation_below_zero: 'boolean',
      above_horizon: 'boolean',
    },
    derived: {},
    tolerances: [
      ...forms('azimuth_deg'),
      ...forms('elevation_deg'),
      ...forms('geometric_elevation_deg'),
      ...forms('refraction_deg'),
    ],
    check: () => [],
  },
  // 3.2
  'sun-events': {
    input: { lat: 'number', lon: 'number', date: 'date', zone: 'zone' },
    required: ['lat', 'lon', 'date', 'zone'],
    expected: {
      civil_dawn: 'event',
      sunrise: 'event',
      sunset: 'event',
      civil_dusk: 'event',
      civil_dawn_between: 'event-window',
      sunrise_between: 'event-window',
      sunset_between: 'event-window',
      civil_dusk_between: 'event-window',
      day_length_minutes: 'number',
      whole_day: 'whole-day',
      order: 'event-order',
    },
    derived: {
      civil_dawn_between: ['civil_dawn'],
      sunrise_between: ['sunrise'],
      sunset_between: ['sunset'],
      civil_dusk_between: ['civil_dusk'],
      order: SUN_EVENTS,
    },
    tolerances: ['event_minutes', ...forms('day_length_minutes')],
    check: () => [],
  },
  // 3.3
  'day-steps': {
    input: { date: 'date', zone: 'zone', step_minutes: 'positive-integers' },
    required: ['date', 'zone', 'step_minutes'],
    expected: { day_length_hours: 'number', step_counts: 'integer-list' },
    derived: {},
    lengths: { step_counts: ['step_minutes'] },
    tolerances: [],
    check: () => [],
  },
  // 3.4
  'sun-periods': {
    input: { lat: 'number', lon: 'number', date: 'date', zone: 'zone', horizon_deg: 'number' },
    required: ['lat', 'lon', 'date', 'zone'],
    expected: { periods: 'periods', min_period_count: 'min-period-count' },
    derived: { min_period_count: ['periods'] },
    tolerances: ['boundary_minutes', 'boundary_seconds', 'sliver_minutes'],
    check: (input, dem) => terrainOrDem(input, dem, 'horizon_deg'),
  },
  // 3.5
  'terrarium-decode': {
    input: { rgb: 'colours' },
    required: ['rgb'],
    expected: { heights_m: 'number-list' },
    derived: {},
    lengths: { heights_m: ['rgb'] },
    tolerances: forms('heights_m'),
    check: () => [],
  },
  // 3.6
  elevation: {
    input: {
      lat: 'number',
      lon: 'number',
      points: 'positions',
      zoom: 'integer',
      tile_size_px: 'integer',
      tile_heights_m: 'height-grid',
      samples: 'samples',
    },
    required: ['zoom'],
    expected: {
      elevation_m: 'number',
      known: 'boolean',
      tiles: 'tile-set',
      sample_heights_m: 'number-list',
      fraction_east: 'number',
      fraction_south: 'number',
    },
    derived: {},
    lengths: { sample_heights_m: ['samples'] },
    tolerances: [
      ...forms('elevation_m'),
      ...forms('sample_heights_m'),
      ...forms('fraction_east'),
      ...forms('fraction_south'),
    ],
    perElement: { field: 'points', except: [] },
    check: (input, dem) => {
      const problems = oneOf(input, [['lat', 'lon'], ['points']]);
      // The data come from exactly one source: the tiles of dem, a synthetic tile, samples, or
      // nothing (then the runner records the tiles the elevation needs).
      const tile = has(input, 'tile_size_px') || has(input, 'tile_heights_m');
      const sources = [dem.length > 0, tile, has(input, 'samples')].filter(Boolean).length;
      if (sources > 1) problems.push('the data come from more than one of dem, a synthetic tile and samples');
      if (tile) {
        const size = input['tile_size_px'];
        const grid = input['tile_heights_m'];
        if (typeof size !== 'number' || !Array.isArray(grid)) {
          problems.push('a synthetic tile needs both tile_size_px and tile_heights_m');
        } else if (size < 1 || grid.length !== size || grid.some((row) => !Array.isArray(row) || row.length !== size)) {
          problems.push('tile_heights_m must hold tile_size_px rows of tile_size_px heights');
        }
        if (input['zoom'] !== 0) problems.push('a synthetic tile covers the world at zoom = 0');
      }
      return problems;
    },
  },
  // 3.7
  horizon: {
    input: { lat: 'number', lon: 'number', terrain: 'terrain', azimuth_deg: 'number-or-numbers' },
    required: ['lat', 'lon'],
    expected: {
      angle_deg: 'number',
      complete: 'boolean',
      lower_deg: 'number',
      upper_deg: 'number',
      eye_m: 'number',
    },
    derived: {},
    tolerances: [...forms('angle_deg'), ...forms('lower_deg'), ...forms('upper_deg'), ...forms('eye_m')],
    perElement: { field: 'azimuth_deg', except: ['eye_m'] },
    check: (input, dem) => terrainOrDem(input, dem, 'terrain'),
  },
  // 3.8
  'height-bound': {
    input: { lat: 'number', lon: 'number', points: 'positions' },
    required: [],
    expected: { height_bound_m: 'number' },
    derived: {},
    tolerances: [],
    perElement: { field: 'points', except: [] },
    check: (input) => oneOf(input, [['lat', 'lon'], ['points']]),
  },
  // 3.9
  'point-state': {
    input: {
      lat: 'number',
      lon: 'number',
      terrain: 'terrain',
      date: 'date',
      times: 'times',
      zone: 'zone',
      sun_azimuth_deg: 'number',
      upper_edge_deg: 'numbers',
    },
    required: ['lat', 'lon'],
    expected: { states: 'state-list' },
    derived: {},
    lengths: { states: ['times', 'upper_edge_deg'] },
    tolerances: [],
    check: (input, dem) => [
      ...terrainOrDem(input, dem, 'terrain'),
      ...oneOf(input, [
        ['date', 'times', 'zone'],
        ['sun_azimuth_deg', 'upper_edge_deg'],
      ]),
    ],
  },
  // 3.10
  overlay: {
    input: {
      lat: 'number',
      lon: 'number',
      zoom: 'number',
      width_pt: 'number',
      height_pt: 'number',
      resolution: 'resolution',
      terrain: 'terrain',
      date: 'date',
      time: 'time',
      zone: 'zone',
      sun_azimuth_deg: 'number',
      upper_edge_deg: 'number',
    },
    required: ['lat', 'lon', 'zoom', 'width_pt', 'height_pt', 'resolution'],
    expected: {
      centre_cell: 'every-cell',
      all_cells: 'every-cell',
      known_cells: 'every-cell',
      regions: 'regions',
      min_point_agreement_percent: 'min-percent',
      shade5_tiles_only: 'boolean',
    },
    derived: {},
    tolerances: ['edge_cells'],
    check: (input, dem) => [
      ...terrainOrDem(input, dem, 'terrain'),
      ...oneOf(input, [
        ['date', 'time', 'zone'],
        ['sun_azimuth_deg', 'upper_edge_deg'],
      ]),
    ],
  },
  // 3.11
  'map-scale': {
    input: { lat: 'number', lon: 'number', zoom: 'number', width_pt: 'number', height_pt: 'number' },
    required: ['lat', 'lon', 'zoom', 'width_pt', 'height_pt'],
    expected: { m_per_pt: 'number', width_km: 'number' },
    derived: {},
    tolerances: [...forms('m_per_pt'), ...forms('width_km')],
    check: () => [],
  },
  // 3.12
  'wgs84-to-lv95': {
    input: { lat: 'number', lon: 'number', lat_dms: 'dms', lon_dms: 'dms', points: 'positions' },
    required: [],
    expected: { e_m: 'number', n_m: 'number', defined: 'boolean' },
    derived: {},
    tolerances: [...forms('e_m'), ...forms('n_m')],
    perElement: { field: 'points', except: [] },
    check: (input) => oneOf(input, [['lat', 'lon'], ['lat_dms', 'lon_dms'], ['points']]),
  },
  // 3.13
  'lv95-to-wgs84': {
    input: { e_m: 'number', n_m: 'number' },
    required: ['e_m', 'n_m'],
    expected: { lat: 'number', lon: 'number' },
    derived: {},
    tolerances: [...forms('lat'), ...forms('lon')],
    check: () => [],
  },
  // 3.14
  'coordinate-text': {
    input: { lat: 'number', lon: 'number', format: 'coordinate-format' },
    required: ['lat', 'lon', 'format'],
    expected: { text: 'string' },
    derived: {},
    tolerances: [],
    check: () => [],
  },
  // 3.15
  'coordinate-search': {
    input: { texts: 'strings' },
    required: ['texts'],
    expected: { positions: 'position-list' },
    derived: {},
    lengths: { positions: ['texts'] },
    tolerances: forms('positions'),
    check: () => [],
  },
  // 3.16
  distance: {
    input: { from: 'position', to: 'positions' },
    required: ['from', 'to'],
    expected: { distances_m: 'number-list' },
    derived: {},
    lengths: { distances_m: ['to'] },
    tolerances: forms('distances_m'),
    check: () => [],
  },
} as const satisfies Readonly<Record<string, KindSpec>>;

export type KindName = keyof typeof KINDS_TABLE;

/** Freezes the table and everything in it. */
function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const v of Object.values(value)) deepFreeze(v);
  }
  return value;
}

export const KINDS: { readonly [K in KindName]: KindSpec } = deepFreeze(KINDS_TABLE);

export const KIND_NAMES = Object.freeze(Object.keys(KINDS) as KindName[]);

export function isKindName(name: string): name is KindName {
  return Object.hasOwn(KINDS, name);
}

/** The values of the `sun-events` fields named by `order`. */
export const SUN_EVENT_NAMES: readonly string[] = SUN_EVENTS;

export const STATES = Object.freeze(['sun', 'shade', 'unknown'] as const);
export const WHOLE_DAY = Object.freeze(['above', 'below', 'neither'] as const);
export const RESOLUTIONS = Object.freeze(['Fast', 'Normal', 'Detailed'] as const);
export const COORDINATE_FORMATS = Object.freeze(['Decimal', 'Degrees, minutes, seconds', 'Swiss grid LV95'] as const);

// --- types for the kind adapters ----------------------------------------------------------------

/** Synthetic terrain of README 2.5 (B.6). */
export interface Terrain {
  readonly ground_m: number;
  readonly plain_m?: number;
  readonly sectors?: readonly {
    readonly from_m: number;
    readonly to_m: number;
    readonly azimuth_from_deg: number;
    readonly azimuth_to_deg: number;
    readonly height_m?: number;
    readonly above_eye_m?: number;
    readonly elevation_deg?: number;
  }[];
  readonly bands?: readonly { readonly north_from_m: number; readonly north_to_m: number; readonly height_m: number }[];
  readonly missing?: readonly {
    readonly from_m: number;
    readonly to_m: number;
    readonly azimuth_from_deg: number;
    readonly azimuth_to_deg: number;
  }[];
}

export interface Sample {
  readonly tile: string;
  readonly column: number;
  readonly row: number;
  readonly rgb: string;
}

type Table = typeof KINDS_TABLE;
type LatLon = readonly [number, number];

interface InputValue {
  number: number;
  integer: number;
  date: string;
  zone: string;
  time: string;
  times: readonly string[];
  position: LatLon;
  positions: readonly LatLon[];
  numbers: readonly number[];
  'number-or-numbers': number | readonly number[];
  'positive-integers': readonly number[];
  colours: readonly string[];
  'height-grid': readonly (readonly number[])[];
  samples: readonly Sample[];
  terrain: Terrain;
  dms: readonly [number, number, number];
  strings: readonly string[];
  resolution: (typeof RESOLUTIONS)[number];
  'coordinate-format': (typeof COORDINATE_FORMATS)[number];
}

/** The validated `[input]` of a case of kind K. Optional fields are absent when not given. */
export type InputOf<K extends KindName> = {
  readonly [F in keyof Table[K]['input']]?: InputValue[Table[K]['input'][F] & keyof InputValue];
};

/** One cell of an overlay for `regions`: its sample point's northward distance and its state. */
export interface RegionCell {
  readonly north_m: number;
  readonly state: string;
}

/** What an adapter returns for a field, by the field's comparison. Instants are epoch ms. */
interface ComputedValue {
  number: number;
  azimuth: number;
  integer: number;
  boolean: boolean;
  string: string;
  state: string;
  'whole-day': string;
  /** The first occurrence within the selected day, or "absent". */
  event: Instant | 'absent';
  /** The periods as [start, end], or "unknown" (PSUN-7). */
  periods: readonly (readonly [Instant, Instant])[] | 'unknown';
  'number-list': readonly number[];
  'integer-list': readonly number[];
  'state-list': readonly string[];
  'tile-set': readonly string[];
  /** One [lat, lon] per text; null for a text not recognised as coordinates. */
  'position-list': readonly (LatLon | null)[];
  /** Every cell with its sample point's northward distance, and the cell side in metres. */
  regions: { readonly cells: readonly RegionCell[]; readonly cell_side_m: number };
  /** The states of the cells concerned: those containing the centre, all, or the known ones. */
  'every-cell': readonly string[];
  'min-percent': number;
  'event-window': never;
  'event-order': never;
  'min-period-count': never;
}

type ComputedFieldOf<K extends KindName> = Exclude<keyof Table[K]['expected'], keyof Table[K]['derived']>;
type EachOf<K extends KindName, T> = Table[K] extends { perElement: object } ? T | readonly T[] : T;

/**
 * What the adapter of kind K returns: any of the kind's computed fields. With `points` (or an
 * array `azimuth_deg`), a field holds one value per element, in the input's order.
 */
export type ComputedOf<K extends KindName> = {
  readonly [F in ComputedFieldOf<K>]?: EachOf<K, ComputedValue[Table[K]['expected'][F] & keyof ComputedValue]>;
};
