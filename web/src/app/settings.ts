// The stored settings (SET-17 to SET-19, WEB-10, MAP-6, DOM-14): one JSON document in the browser's
// localStorage under STORAGE_KEY, read once, synchronously, before the map is first shown
// (PERF-17). Each value is checked on its own: a value of another type or not allowed falls back
// to its default (SET-19); a document that cannot be parsed gives every default. A write that the
// browser refuses is ignored: the change still takes effect while the page runs (WEB-10).
//
// The stored form (the "form the app stores it" of STEPS.md):
//   { "Coordinates": "Decimal", "Keep screen on": "off", "Start at": "Last view",
//     "Overlay opacity": "60 %", "Shade resolution": "Normal", "Sun & shade cell": "2 pt",
//     "Sun & shade step": "5 min", "Reuse searches for": "30 days", "Timings": "off", "Tiles": "off",
//     "Day state": "off", "Agreement check": "off", "Details": "collapsed",
//     "First-run hint": "not dismissed" }
// Keys are the settings' labels, values their option texts; a key that is absent is the default.
// The last view is stored apart, under LAST_VIEW_KEY.

import type { CoordinateFormat } from '../core/coords';

export const STORAGE_KEY = 'sunshine.settings';
/** The last view (MAP-6, DOM-14): { "lat": …, "lon": …, "zoom": … } under its own key. */
export const LAST_VIEW_KEY = 'sunshine.lastView';

export type StartAt = 'Last view' | 'My location' | 'Alps overview';
export type ShadeResolution = 'Fast' | 'Normal' | 'Detailed' | 'Custom';
export type ReuseSearches = '1 hour' | '1 day' | '7 days' | '30 days' | '365 days';

export interface LastView {
  lat: number;
  lon: number;
  zoom: number;
}

export interface Settings {
  coordinates: CoordinateFormat;
  keepScreenOn: boolean;
  startAt: StartAt;
  /** Percent, 20 … 90 in steps of 10. */
  overlayOpacity: number;
  shadeResolution: ShadeResolution;
  /** pt, 1 … 8. */
  customCell: number;
  /** min, 5 | 10 | 15 | 20 | 30. */
  customStep: number;
  reuseSearches: ReuseSearches;
  debugTimings: boolean;
  debugTiles: boolean;
  debugDayState: boolean;
  debugAgreement: boolean;
  detailsExpanded: boolean;
  hintDismissed: boolean;
  lastView: LastView | null;
}

export const COORDINATE_OPTIONS: CoordinateFormat[] = ['Decimal', 'Degrees, minutes, seconds', 'Swiss grid LV95'];
export const START_OPTIONS: StartAt[] = ['Last view', 'My location', 'Alps overview'];
export const SHADE_OPTIONS: ShadeResolution[] = ['Fast', 'Normal', 'Detailed', 'Custom'];
export const REUSE_OPTIONS: ReuseSearches[] = ['1 hour', '1 day', '7 days', '30 days', '365 days'];
export const OPACITY_VALUES = [20, 30, 40, 50, 60, 70, 80, 90];
export const CELL_VALUES = [1, 2, 3, 4, 5, 6, 7, 8];
export const STEP_VALUES = [5, 10, 15, 20, 30];

export const REUSE_MS: Record<ReuseSearches, number> = {
  '1 hour': 3_600_000,
  '1 day': 86_400_000,
  '7 days': 7 * 86_400_000,
  '30 days': 30 * 86_400_000,
  '365 days': 365 * 86_400_000,
};

export function defaults(): Settings {
  return {
    coordinates: 'Decimal',
    keepScreenOn: false,
    startAt: 'Last view',
    overlayOpacity: 60,
    shadeResolution: 'Normal',
    customCell: 2,
    customStep: 5,
    reuseSearches: '30 days',
    debugTimings: false,
    debugTiles: false,
    debugDayState: false,
    debugAgreement: false,
    detailsExpanded: false,
    hintDismissed: false,
    lastView: null,
  };
}

/** The `Sun & shade` cell (pt) and step (min) of the selected shade resolution (SHADE-15). */
export function resolutionOf(s: Settings): { cell: number; step: number } {
  switch (s.shadeResolution) {
    case 'Fast':
      return { cell: 4, step: 10 };
    case 'Detailed':
      return { cell: 1, step: 5 };
    case 'Custom':
      return { cell: s.customCell, step: s.customStep };
    default:
      return { cell: 2, step: 5 };
  }
}

type Doc = Record<string, unknown>;

function choice<T extends string>(v: unknown, options: readonly T[], d: T): T {
  return typeof v === 'string' && (options as readonly string[]).includes(v) ? (v as T) : d;
}

function onOff(v: unknown, on: string, off: string, d: boolean): boolean {
  if (v === on) return true;
  if (v === off) return false;
  return d;
}

function unit(v: unknown, suffix: string, allowed: number[], d: number): number {
  if (typeof v !== 'string') return d;
  const m = new RegExp(`^(\\d+) ${suffix}$`).exec(v);
  if (!m) return d;
  const n = Number(m[1]);
  return allowed.includes(n) ? n : d;
}

function lastViewOf(v: unknown): LastView | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  const { lat, lon, zoom } = o;
  if (typeof lat !== 'number' || typeof lon !== 'number' || typeof zoom !== 'number') return null;
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || !Number.isFinite(zoom)) return null;
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180 || zoom < 5 || zoom > 17) return null;
  return { lat, lon, zoom };
}

/** Parses a stored document (SET-19): each value falls back on its own. */
export function parseSettings(doc: Doc | null): Settings {
  const d = defaults();
  if (!doc) return d;
  return {
    coordinates: choice(doc['Coordinates'], COORDINATE_OPTIONS, d.coordinates),
    keepScreenOn: onOff(doc['Keep screen on'], 'on', 'off', d.keepScreenOn),
    startAt: choice(doc['Start at'], START_OPTIONS, d.startAt),
    overlayOpacity: unit(doc['Overlay opacity'], '%', OPACITY_VALUES, d.overlayOpacity),
    shadeResolution: choice(doc['Shade resolution'], SHADE_OPTIONS, d.shadeResolution),
    customCell: unit(doc['Sun & shade cell'], 'pt', CELL_VALUES, d.customCell),
    customStep: unit(doc['Sun & shade step'], 'min', STEP_VALUES, d.customStep),
    reuseSearches: choice(doc['Reuse searches for'], REUSE_OPTIONS, d.reuseSearches),
    debugTimings: onOff(doc['Timings'], 'on', 'off', false),
    debugTiles: onOff(doc['Tiles'], 'on', 'off', false),
    debugDayState: onOff(doc['Day state'], 'on', 'off', false),
    debugAgreement: onOff(doc['Agreement check'], 'on', 'off', false),
    detailsExpanded: onOff(doc['Details'], 'expanded', 'collapsed', false),
    hintDismissed: onOff(doc['First-run hint'], 'dismissed', 'not dismissed', false),
    lastView: null,
  };
}

/** The stored form of the settings. */
export function serialize(s: Settings): Doc {
  const o: Doc = {
    Coordinates: s.coordinates,
    'Keep screen on': s.keepScreenOn ? 'on' : 'off',
    'Start at': s.startAt,
    'Overlay opacity': `${s.overlayOpacity} %`,
    'Shade resolution': s.shadeResolution,
    'Sun & shade cell': `${s.customCell} pt`,
    'Sun & shade step': `${s.customStep} min`,
    'Reuse searches for': s.reuseSearches,
    Timings: s.debugTimings ? 'on' : 'off',
    Tiles: s.debugTiles ? 'on' : 'off',
    'Day state': s.debugDayState ? 'on' : 'off',
    'Agreement check': s.debugAgreement ? 'on' : 'off',
    Details: s.detailsExpanded ? 'expanded' : 'collapsed',
    'First-run hint': s.hintDismissed ? 'dismissed' : 'not dismissed',
  };
  return o;
}

/** The settings of the page, kept in memory and written through to the browser's storage. */
export class SettingsStore {
  private value: Settings;
  /** Keys of the stored document that the app does not know; kept unchanged on writes. */
  private listeners = new Set<(s: Settings, old: Settings) => void>();

  constructor(private readonly storage: Storage | null = safeLocalStorage()) {
    const doc = this.readDoc();
    this.value = parseSettings(doc);
    this.value.lastView = this.readLastView();
    // The stored form holds every setting (SET-17): write the defaults when nothing is stored yet,
    // and add the default of every setting the stored document lacks. Values that are stored stay
    // as they are (an unreadable one keeps falling back to its default, SET-19).
    try {
      if (this.storage && (doc !== null || this.storage.getItem(STORAGE_KEY) === null)) {
        const full = serialize(this.value);
        if (doc === null) this.storage.setItem(STORAGE_KEY, JSON.stringify(full));
        else if (Object.keys(full).some((k) => !(k in doc))) this.storage.setItem(STORAGE_KEY, JSON.stringify({ ...full, ...doc }));
      }
    } catch {
      // Refused storage: the defaults apply without saving (WEB-10).
    }
  }

  private readLastView(): LastView | null {
    try {
      const raw = this.storage?.getItem(LAST_VIEW_KEY);
      return raw == null ? null : lastViewOf(JSON.parse(raw));
    } catch {
      return null;
    }
  }

  private readDoc(): Doc | null {
    try {
      const raw = this.storage?.getItem(STORAGE_KEY);
      if (raw == null) return null;
      const v = JSON.parse(raw);
      return v && typeof v === 'object' && !Array.isArray(v) ? (v as Doc) : null;
    } catch {
      return null;
    }
  }

  get(): Settings {
    return this.value;
  }

  /** Changes settings at once and stores them (SET-5, SET-17); a refused write is ignored (WEB-10). */
  update(patch: Partial<Settings>): void {
    const old = this.value;
    this.value = { ...old, ...patch };
    this.write(old);
    for (const l of this.listeners) l(this.value, old);
  }

  private write(old: Settings): void {
    try {
      if (this.value.lastView !== old.lastView) {
        if (this.value.lastView) this.storage?.setItem(LAST_VIEW_KEY, JSON.stringify(this.value.lastView));
        else this.storage?.removeItem(LAST_VIEW_KEY);
      }
      const doc = JSON.stringify(serialize(this.value));
      if (doc !== JSON.stringify(serialize(old)) || this.storage?.getItem(STORAGE_KEY) == null) this.storage?.setItem(STORAGE_KEY, doc);
    } catch {
      // The browser refuses storage (private browsing, a full quota): keep working without saving.
    }
  }

  onChange(l: (s: Settings, old: Settings) => void): () => void {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  }
}

export function safeLocalStorage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}
