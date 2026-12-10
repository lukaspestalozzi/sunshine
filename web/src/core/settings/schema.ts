/**
 * The stored settings of the website (SET-5 table, SET-11, DEBUG-1, SET-17, SET-18, SET-19,
 * DOM-14): their allowed values, their defaults, and how a stored value is checked.
 * `Browsed tiles limit` belongs to the apps only (WEB-3) and is not a setting of the website.
 */

export const COORDINATE_FORMATS = ['Decimal', 'Degrees, minutes, seconds', 'Swiss grid LV95'] as const;
export const START_AT_OPTIONS = ['Last view', 'My location', 'Alps overview'] as const;
export const SHADE_RESOLUTIONS = ['Fast', 'Normal', 'Detailed', 'Custom'] as const;
export const REUSE_SEARCHES_OPTIONS = ['1 hour', '1 day', '7 days', '30 days', '365 days'] as const;
/** SET-9: 20 % to 90 % in steps of 10 %. */
export const OVERLAY_OPACITY_PERCENTS = [20, 30, 40, 50, 60, 70, 80, 90] as const;
/** SET-11. */
export const CUSTOM_CELL_PTS = [1, 2, 3, 4, 5, 6, 7, 8] as const;
export const CUSTOM_STEP_MINUTES = [5, 10, 15, 20, 30] as const;

export type CoordinateFormat = (typeof COORDINATE_FORMATS)[number];
export type StartAt = (typeof START_AT_OPTIONS)[number];
export type ShadeResolution = (typeof SHADE_RESOLUTIONS)[number];
export type ReuseSearches = (typeof REUSE_SEARCHES_OPTIONS)[number];

/** DOM-14: the map centre and map zoom, and nothing else. */
export interface LastView {
  readonly lat: number;
  readonly lon: number;
  readonly zoom: number;
}

export interface Settings {
  readonly coordinates: CoordinateFormat;
  readonly keepScreenOn: boolean;
  readonly startAt: StartAt;
  readonly overlayOpacityPercent: number;
  readonly shadeResolution: ShadeResolution;
  readonly customCellPt: number;
  readonly customStepMin: number;
  readonly reuseSearches: ReuseSearches;
  readonly debugTimings: boolean;
  readonly debugTiles: boolean;
  readonly debugDayState: boolean;
  readonly debugAgreement: boolean;
  /** MAP-6; null: none stored (SET-18). */
  readonly lastView: LastView | null;
  /** SUN-7. */
  readonly detailsExpanded: boolean;
  /** MAP-14. */
  readonly hintDismissed: boolean;
}

export type SettingName = keyof Settings;

/** SET-18 and the table under SET-5. */
export const DEFAULT_SETTINGS: Settings = Object.freeze({
  coordinates: 'Decimal',
  keepScreenOn: false,
  startAt: 'Last view',
  overlayOpacityPercent: 60,
  shadeResolution: 'Normal',
  customCellPt: 2,
  customStepMin: 5,
  reuseSearches: '30 days',
  debugTimings: false,
  debugTiles: false,
  debugDayState: false,
  debugAgreement: false,
  lastView: null,
  detailsExpanded: false,
  hintDismissed: false,
});

const oneOf =
  <T>(options: readonly T[]) =>
  (value: unknown): value is T =>
    options.includes(value as T);
const isBoolean = (value: unknown): value is boolean => typeof value === 'boolean';

/** DOM-14: a last view is missing when incomplete or out of range. */
export function isLastView(value: unknown): value is LastView {
  if (typeof value !== 'object' || value === null) return false;
  const { lat, lon, zoom } = value as Record<string, unknown>;
  return (
    typeof lat === 'number' &&
    typeof lon === 'number' &&
    typeof zoom === 'number' &&
    lat >= -90 &&
    lat <= 90 &&
    lon >= -180 &&
    lon <= 180 &&
    zoom >= 5 &&
    zoom <= 17
  );
}

/** SET-19: whether a stored value can be read as an allowed value of its setting. */
export const VALID: { readonly [K in SettingName]: (value: unknown) => value is Settings[K] } = {
  coordinates: oneOf(COORDINATE_FORMATS),
  keepScreenOn: isBoolean,
  startAt: oneOf(START_AT_OPTIONS),
  overlayOpacityPercent: oneOf<number>(OVERLAY_OPACITY_PERCENTS),
  shadeResolution: oneOf(SHADE_RESOLUTIONS),
  customCellPt: oneOf<number>(CUSTOM_CELL_PTS),
  customStepMin: oneOf<number>(CUSTOM_STEP_MINUTES),
  reuseSearches: oneOf(REUSE_SEARCHES_OPTIONS),
  debugTimings: isBoolean,
  debugTiles: isBoolean,
  debugDayState: isBoolean,
  debugAgreement: isBoolean,
  lastView: (value: unknown): value is LastView | null => value === null || isLastView(value),
  detailsExpanded: isBoolean,
  hintDismissed: isBoolean,
};

export const SETTING_NAMES = Object.keys(DEFAULT_SETTINGS) as readonly SettingName[];

/** SET-15: `Reuse searches for` in milliseconds. */
export function reuseSearchesMs(option: ReuseSearches): number {
  const HOUR = 3_600_000;
  switch (option) {
    case '1 hour':
      return HOUR;
    case '1 day':
      return 24 * HOUR;
    case '7 days':
      return 7 * 24 * HOUR;
    case '30 days':
      return 30 * 24 * HOUR;
    case '365 days':
      return 365 * 24 * HOUR;
  }
}
