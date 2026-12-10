/**
 * The settings by the labels and value texts that the Settings page shows (SET-5, SET-9, SET-11,
 * DEBUG-1), and the other stored states by their names in the scenarios (STEPS.md step 33): the
 * one mapping between what the user reads and what is stored.
 */
import type { Settings, SettingName } from './schema';

/** Entry labels, and the names that step 33 gives the other stored states. */
export const SETTING_LABELS: Readonly<Record<string, SettingName>> = Object.freeze({
  Coordinates: 'coordinates',
  'Keep screen on': 'keepScreenOn',
  'Start at': 'startAt',
  'Overlay opacity': 'overlayOpacityPercent',
  'Shade resolution': 'shadeResolution',
  'Sun & shade cell': 'customCellPt',
  'Sun & shade step': 'customStepMin',
  'Reuse searches for': 'reuseSearches',
  Timings: 'debugTimings',
  Tiles: 'debugTiles',
  'Day state': 'debugDayState',
  'Agreement check': 'debugAgreement',
  'Last view': 'lastView',
  Details: 'detailsExpanded',
  'First-run hint': 'hintDismissed',
});

/** A value that no setting can read (SET-19): of another type than every setting's. */
export const UNREADABLE_VALUE: unknown = Object.freeze({ unreadable: true });

const SWITCHES = new Set<SettingName>([
  'keepScreenOn',
  'debugTimings',
  'debugTiles',
  'debugDayState',
  'debugAgreement',
]);

/**
 * The stored value of a value text as the Settings page shows it (`on`, `60 %`, `5 pt`, `10 min`,
 * `Degrees, minutes, seconds`; `expanded`; `dismissed`; a last view as `<lat>, <lon>, <zoom>`). A
 * text that is no allowed value is returned as written, so that it is stored as written and read
 * back as not allowed (SET-19); `unreadable` gives UNREADABLE_VALUE.
 */
export function storedValueOfText(name: SettingName, text: string): unknown {
  if (text === 'unreadable') return UNREADABLE_VALUE;
  if (SWITCHES.has(name)) return text === 'on' ? true : text === 'off' ? false : text;
  switch (name) {
    case 'detailsExpanded':
      return text === 'expanded' ? true : text === 'collapsed' ? false : text;
    case 'hintDismissed':
      return text === 'dismissed' ? true : text === 'not dismissed' ? false : text;
    case 'overlayOpacityPercent':
      return numberWithUnit(text, '%');
    case 'customCellPt':
      return numberWithUnit(text, 'pt');
    case 'customStepMin':
      return numberWithUnit(text, 'min');
    case 'lastView':
      return lastViewOfText(text);
    default:
      return text;
  }
}

/** The text that the Settings page shows for a setting's value. */
export function textOfValue<K extends SettingName>(name: K, value: Settings[K]): string {
  if (typeof value === 'boolean') {
    if (name === 'detailsExpanded') return value ? 'expanded' : 'collapsed';
    if (name === 'hintDismissed') return value ? 'dismissed' : 'not dismissed';
    return value ? 'on' : 'off';
  }
  if (typeof value === 'number') {
    if (name === 'overlayOpacityPercent') return `${value} %`;
    if (name === 'customCellPt') return `${value} pt`;
    if (name === 'customStepMin') return `${value} min`;
    return String(value);
  }
  if (typeof value === 'string') return value;
  return value === null ? '' : `${value.lat}, ${value.lon}, ${value.zoom}`;
}

function numberWithUnit(text: string, unit: string): unknown {
  const match = new RegExp(`^(-?\\d+(?:\\.\\d+)?) ${unit}$`).exec(text);
  return match ? Number(match[1]) : text;
}

function lastViewOfText(text: string): unknown {
  const parts = text.split(',').map((p) => p.trim());
  if (parts.length !== 3 || parts.some((p) => !/^[-+−]?\d+(\.\d+)?$/.test(p))) return text;
  const [lat, lon, zoom] = parts.map((p) => Number(p.replace('−', '-'))) as [number, number, number];
  return { lat, lon, zoom };
}
