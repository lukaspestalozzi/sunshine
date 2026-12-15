// The stored settings and the kept state: their format (CFG-1, STATE-3, STATE-4; D4.6). Pure; the
// store (`settings.ts`) and the scenario harness read and write the browser's storage with it.
//
// Every value is one entry of localStorage, so that each falls back on its own (STATE-4). An
// entry's key is `STORAGE_PREFIX` and the value's name in `Settings` or `Kept`
// (`sunshine.coordinates`, `sunshine.lastView`); `toEntries`, `entriesFromLabels` and `fromEntries`
// all speak of these whole keys. An entry's text is the value as `String` writes it (`decimal`,
// `true`, `60`); the last view is JSON (`{"lat":46.6863,"lon":7.8632,"zoom":14}`, or `null`).

import type { CoordinateFormat } from '../core/coords.ts';
import { MAX_ZOOM, MIN_ZOOM } from '../core/earth.ts';

export interface Settings {
  coordinates: CoordinateFormat;
  keepScreenOn: boolean;
  startAt: 'last-view' | 'my-location' | 'alps-overview';
  overlayOpacity: 20 | 30 | 40 | 50 | 60 | 70 | 80 | 90;
  shadeResolution: 'fast' | 'normal' | 'detailed' | 'custom';
  customCellPt: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
  customStepMin: 5 | 10 | 15 | 20 | 30;
  reuseSearches: '1-hour' | '1-day' | '7-days' | '30-days' | '365-days';
  debugTimings: boolean;
  debugTiles: boolean;
  debugDayState: boolean;
  debugAgreement: boolean;
}

/** STATE-4, beside the settings. */
export interface Kept {
  detailsExpanded: boolean;
  hintDismissed: boolean;
  lastView: { lat: number; lon: number; zoom: number } | null;
}

/** Each default of CFG-1; `Custom` starts at the values of `Normal` (OVL-9). */
export const DEFAULT_SETTINGS: Settings = Object.freeze({
  coordinates: 'decimal',
  keepScreenOn: false,
  startAt: 'last-view',
  overlayOpacity: 60,
  shadeResolution: 'normal',
  customCellPt: 2,
  customStepMin: 5,
  reuseSearches: '30-days',
  debugTimings: false,
  debugTiles: false,
  debugDayState: false,
  debugAgreement: false,
});

/** A fresh install: details collapsed (INFO-9), the hint not dismissed (VIEW-12), no last view (VIEW-9). */
export const DEFAULT_KEPT: Kept = Object.freeze({
  detailsExpanded: false,
  hintDismissed: false,
  lastView: null,
});

/** One localStorage entry per value, so that each falls back on its own (STATE-4). */
export const STORAGE_PREFIX = 'sunshine.';

/** The values that each setting may have, in the order in which CFG-1 and OVL-9 list them. */
export const SETTING_OPTIONS: { readonly [K in keyof Settings]: readonly Settings[K][] } = Object.freeze({
  coordinates: ['decimal', 'dms', 'lv95'],
  keepScreenOn: [false, true],
  startAt: ['last-view', 'my-location', 'alps-overview'],
  overlayOpacity: [20, 30, 40, 50, 60, 70, 80, 90],
  shadeResolution: ['fast', 'normal', 'detailed', 'custom'],
  customCellPt: [1, 2, 3, 4, 5, 6, 7, 8],
  customStepMin: [5, 10, 15, 20, 30],
  reuseSearches: ['1-hour', '1-day', '7-days', '30-days', '365-days'],
  debugTimings: [false, true],
  debugTiles: [false, true],
  debugDayState: [false, true],
  debugAgreement: [false, true],
});

/** The label of each setting's entry (CFG-1); for the two values of the custom resolution, the names of
 *  step 33 of `openspec/STEPS.md` (OVL-9). */
export const ENTRY_LABELS: Readonly<Record<keyof Settings, string>> = Object.freeze({
  coordinates: 'Coordinates',
  keepScreenOn: 'Keep screen on',
  startAt: 'Start at',
  overlayOpacity: 'Overlay opacity',
  shadeResolution: 'Shade resolution',
  customCellPt: 'Sun & shade cell',
  customStepMin: 'Sun & shade step',
  reuseSearches: 'Reuse searches for',
  debugTimings: 'Timings',
  debugTiles: 'Tiles',
  debugDayState: 'Day state',
  debugAgreement: 'Agreement check',
});

const SETTING_KEYS = Object.keys(DEFAULT_SETTINGS) as (keyof Settings)[];
const KEPT_KEYS = Object.keys(DEFAULT_KEPT) as (keyof Kept)[];

/** The key of the localStorage entry that holds the value named `name`. */
export function storageKey(name: keyof Settings | keyof Kept): string {
  return `${STORAGE_PREFIX}${name}`;
}

/** The keys of every entry that `fromEntries` reads: the store reads exactly these. */
export const STORAGE_KEYS: readonly string[] = Object.freeze([...SETTING_KEYS, ...KEPT_KEYS].map(storageKey));

/** What step 33 writes for a value that cannot be read: no setting's text and no JSON. */
const UNREADABLE = '{unreadable';

/** The entries of the values given, by their whole keys. A value that is left out gets no entry. */
export function toEntries(s: Partial<Settings>, k: Partial<Kept>): Record<string, string> {
  const entries: Record<string, string> = {};
  for (const key of SETTING_KEYS) {
    const value = s[key];
    if (value !== undefined) entries[storageKey(key)] = String(value);
  }
  if (k.detailsExpanded !== undefined) entries[storageKey('detailsExpanded')] = String(k.detailsExpanded);
  if (k.hintDismissed !== undefined) entries[storageKey('hintDismissed')] = String(k.hintDismissed);
  if (k.lastView !== undefined) {
    const v = k.lastView;
    entries[storageKey('lastView')] = JSON.stringify(v === null ? null : { lat: v.lat, lon: v.lon, zoom: v.zoom });
  }
  return entries;
}

/** The settings and the kept state that the entries hold. An entry that is missing, null or not a value
 *  of its setting gives that setting's default, each on its own; this never throws (STATE-4). */
export function fromEntries(entries: Record<string, string | null>): { settings: Settings; kept: Kept } {
  const read = (name: keyof Settings | keyof Kept): string | null => {
    const key = storageKey(name);
    const text = Object.hasOwn(entries, key) ? entries[key] : null;
    return typeof text === 'string' ? text : null;
  };
  const settings: Settings = { ...DEFAULT_SETTINGS };
  const take = <K extends keyof Settings>(key: K): void => {
    const text = read(key);
    const value = text === null ? undefined : SETTING_OPTIONS[key].find((option) => String(option) === text);
    if (value !== undefined) settings[key] = value;
  };
  for (const key of SETTING_KEYS) take(key);
  return {
    settings,
    kept: {
      detailsExpanded: readSwitch(read('detailsExpanded')) ?? DEFAULT_KEPT.detailsExpanded,
      hintDismissed: readSwitch(read('hintDismissed')) ?? DEFAULT_KEPT.hintDismissed,
      lastView: readLastView(read('lastView')),
    },
  };
}

function readSwitch(text: string | null): boolean | undefined {
  return text === 'true' ? true : text === 'false' ? false : undefined;
}

/** VIEW-9: a last view that is missing or invalid is none. A view is valid with a latitude and a longitude
 *  that exist and a map zoom of EARTH-4; a latitude beyond the map's limit is the camera's to move (EARTH-2). */
function readLastView(text: string | null): Kept['lastView'] {
  if (text === null) return null;
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof value !== 'object' || value === null) return null;
  const { lat, lon, zoom } = value as { lat?: unknown; lon?: unknown; zoom?: unknown };
  const within = (n: unknown, min: number, max: number): n is number =>
    typeof n === 'number' && Number.isFinite(n) && n >= min && n <= max;
  if (!within(lat, -90, 90) || !within(lon, -180, 180) || !within(zoom, MIN_ZOOM, MAX_ZOOM)) return null;
  return { lat, lon, zoom };
}

const VALUE_LABELS: { readonly [K in keyof Settings]: (value: Settings[K]) => string } = {
  coordinates: (v) => ({ decimal: 'Decimal', dms: 'Degrees, minutes, seconds', lv95: 'Swiss grid LV95' })[v],
  keepScreenOn: onOff,
  startAt: (v) => ({ 'last-view': 'Last view', 'my-location': 'My location', 'alps-overview': 'Alps overview' })[v],
  overlayOpacity: (v) => `${v} %`,
  shadeResolution: (v) => ({ fast: 'Fast', normal: 'Normal', detailed: 'Detailed', custom: 'Custom' })[v],
  customCellPt: (v) => `${v} pt`,
  customStepMin: (v) => `${v} min`,
  reuseSearches: (v) =>
    ({ '1-hour': '1 hour', '1-day': '1 day', '7-days': '7 days', '30-days': '30 days', '365-days': '365 days' })[v],
  debugTimings: onOff,
  debugTiles: onOff,
  debugDayState: onOff,
  debugAgreement: onOff,
};

function onOff(on: boolean): string {
  return on ? 'on' : 'off';
}

/** CFG-1's texts: a setting's value as the Settings page shows it (`Swiss grid LV95`, `60 %`, `2 pt`,
 *  `30 days`; `on` and `off` for a switch). Throws on a value that the setting does not have. */
export function label(key: keyof Settings, value: Settings[keyof Settings]): string {
  const options: readonly Settings[keyof Settings][] = SETTING_OPTIONS[key];
  if (!options.includes(value)) throw new RangeError(`${String(value)} is no value of the setting ${key}`);
  return (VALUE_LABELS[key] as (value: Settings[keyof Settings]) => string)(value);
}

/** The other direction of `label`: the value of the setting that the Settings page shows as `text`, or
 *  undefined when the setting has no such value. */
export function valueOfLabel<K extends keyof Settings>(key: K, text: string): Settings[K] | undefined {
  return SETTING_OPTIONS[key].find((option) => label(key, option) === text);
}

/** The named positions of `openspec/STEPS.md` 3.7, which a row `Last view` of step 33 may name. */
const NAMED_POSITIONS: Readonly<Record<string, readonly [lat: number, lon: number]>> = {
  'the Alps overview': [46.8182, 8.2275],
  Interlaken: [46.6863, 7.8632],
  Lauterbrunnen: [46.5935, 7.9091],
  Grindelwald: [46.6242, 8.0414],
  Mürren: [46.559, 7.892],
  'Kleine Scheidegg': [46.5853, 7.961],
  'Viganella church': [46.0519, 8.1939],
  Bristen: [46.7694, 8.6918],
  Vicosoprano: [46.3507, 9.6216],
  Rattenberg: [47.4399, 11.8941],
  Rjukan: [59.8787, 8.5942],
  Eiger: [46.57763, 8.00547],
};

const NUMBER = '[-−]?\\d+(?:\\.\\d+)?';
const COORDINATES = new RegExp(`^(${NUMBER})° ([NS]), (${NUMBER})° ([EW])$`);
const LAST_VIEW = new RegExp(`^(.+) at map zoom (${NUMBER})$`);

const toNumber = (text: string): number => Number(text.replace('−', '-'));

/** `{position} at map zoom {zoom}` as step 33 writes a last view, as the entry's JSON; null when the text
 *  is none. */
function lastViewOfLabel(text: string): string | null {
  const m = LAST_VIEW.exec(text);
  if (!m) return null;
  const [, position, zoom] = m as unknown as [string, string, string];
  let lat: number;
  let lon: number;
  const named = Object.hasOwn(NAMED_POSITIONS, position) ? NAMED_POSITIONS[position] : undefined;
  const c = COORDINATES.exec(position);
  if (named) {
    [lat, lon] = named;
  } else if (c) {
    const [, latText, ns, lonText, ew] = c as unknown as [string, string, string, string, string];
    lat = toNumber(latText) * (ns === 'S' ? -1 : 1);
    lon = toNumber(lonText) * (ew === 'W' ? -1 : 1);
  } else {
    return null;
  }
  return JSON.stringify({ lat, lon, zoom: toNumber(zoom) });
}

/** The kept values that step 33 names: their labels and the texts of their two states. */
const KEPT_SWITCHES: Readonly<Record<string, { key: 'detailsExpanded' | 'hintDismissed'; on: string; off: string }>> = {
  Details: { key: 'detailsExpanded', on: 'expanded', off: 'collapsed' },
  'First-run hint': { key: 'hintDismissed', on: 'dismissed', off: 'not dismissed' },
};

/** Steps 33 and 35: the rows of a scenario's table, by the entries' labels and values as the spec writes them
 *  (`Coordinates`, `Swiss grid LV95`; `Details`, `expanded`; `Last view`, a position and a zoom; ...).
 *
 *  The result holds one entry per row, by its whole key. A value that the setting does not have is stored
 *  as written; `unreadable` stores a text that no value can be read from. Throws on a row whose setting the
 *  website does not have (a label of the apps, such as `Browsed tiles limit`, or an unknown one). */
export function entriesFromLabels(rows: readonly { setting: string; value: string }[]): Record<string, string> {
  const entries: Record<string, string> = {};
  for (const row of rows) {
    const [key, text] = entryOfRow(row.setting, row.value);
    entries[key] = row.value === 'unreadable' ? UNREADABLE : text;
  }
  return entries;
}

function entryOfRow(setting: string, value: string): [key: string, text: string] {
  if (setting === 'Last view') return [storageKey('lastView'), lastViewOfLabel(value) ?? value];
  const kept = Object.hasOwn(KEPT_SWITCHES, setting) ? KEPT_SWITCHES[setting] : undefined;
  if (kept) return [storageKey(kept.key), value === kept.on ? 'true' : value === kept.off ? 'false' : value];
  const key = SETTING_KEYS.find((k) => ENTRY_LABELS[k] === setting);
  if (key === undefined) throw new Error(`the website stores no setting named "${setting}"`);
  const known = valueOfLabel(key, value);
  return [storageKey(key), known === undefined ? value : String(known)];
}
