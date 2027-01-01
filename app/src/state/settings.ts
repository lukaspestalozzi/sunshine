import { batch, effect, type Signal, signal } from '@preact/signals';
import { COORDINATE_FORMATS, type CoordinateFormat } from '../core/coordinates';
import type { KeptTiles, Port } from '../platform/port';
import { recordIn } from './stored';

/** The views that `Start at` offers (VIEW-9). */
export const START_VIEWS = ['Last view', 'My location', 'Alps overview'] as const;

/** The maps to choose from (VIEW-14). */
export const MAPS = ['OpenTopoMap', 'Swiss winter map'] as const;

/** `Browsed tiles limit`, for each source (CFG-1). */
export const TILES_LIMITS = ['128 MiB', '256 MiB', '512 MiB', '1024 MiB', '2048 MiB'] as const;

/** `Reuse searches for` (CFG-1). */
export const REUSE_TIMES = ['1 hour', '1 day', '7 days', '30 days', '365 days'] as const;

/** `Overlay opacity` in percent (CFG-1). */
export const OPACITIES = [20, 30, 40, 50, 60, 70, 80, 90] as const;

/** `Shade resolution`, and the values of its page `Custom resolution`: the cell in pt and the time step in minutes (OVL-9). */
export const RESOLUTIONS = ['Fast', 'Normal', 'Detailed', 'Custom'] as const;
export const CELL_SIZES = [1, 2, 3, 4, 5, 6, 7, 8] as const;
export const TIME_STEPS = [5, 10, 15, 20, 30] as const;

interface Values {
  coordinates: CoordinateFormat;
  keepScreenOn: boolean;
  startAt: (typeof START_VIEWS)[number];
  browsedTilesLimit: (typeof TILES_LIMITS)[number];
  reuseSearches: (typeof REUSE_TIMES)[number];
  overlayOpacity: (typeof OPACITIES)[number];
  shadeResolution: (typeof RESOLUTIONS)[number];
  customCell: (typeof CELL_SIZES)[number];
  customStep: (typeof TIME_STEPS)[number];
  timings: boolean;
  tiles: boolean;
  dayState: boolean;
  agreementCheck: boolean;
  /** Not in `Settings`: the map and the ski routes on top of it (VIEW-14, VIEW-16), the switch `Sun and shade` (OVL-1), the panel's details (INFO-9) and the first-run hint (VIEW-12). */
  map: (typeof MAPS)[number];
  skiRoutes: boolean;
  overlay: boolean;
  detailsOpen: boolean;
  hintDismissed: boolean;
}

const SWITCH = [false, true] as const;
/** What each setting can be (CFG-1). */
const CHOICES: { readonly [Name in keyof Values]: readonly Values[Name][] } = {
  coordinates: COORDINATE_FORMATS,
  keepScreenOn: SWITCH,
  startAt: START_VIEWS,
  browsedTilesLimit: TILES_LIMITS,
  reuseSearches: REUSE_TIMES,
  overlayOpacity: OPACITIES,
  shadeResolution: RESOLUTIONS,
  customCell: CELL_SIZES,
  customStep: TIME_STEPS,
  timings: SWITCH,
  tiles: SWITCH,
  dayState: SWITCH,
  agreementCheck: SWITCH,
  map: MAPS,
  skiRoutes: SWITCH,
  overlay: SWITCH,
  detailsOpen: SWITCH,
  hintDismissed: SWITCH,
};
const DEFAULTS: Readonly<Values> = {
  coordinates: 'Decimal',
  keepScreenOn: false,
  startAt: 'Last view',
  browsedTilesLimit: '512 MiB',
  reuseSearches: '30 days',
  overlayOpacity: 60,
  shadeResolution: 'Normal',
  customCell: 2,
  customStep: 5,
  timings: false,
  tiles: false,
  dayState: false,
  agreementCheck: false,
  map: 'OpenTopoMap',
  skiRoutes: false,
  overlay: false,
  detailsOpen: false,
  hintDismissed: false,
};
const NAMES = Object.keys(DEFAULTS) as (keyof Values)[];

export const settings = Object.fromEntries(NAMES.map((name) => [name, signal(DEFAULTS[name])])) as {
  readonly [Name in keyof Values]: Signal<Values[Name]>;
};

/** Brings back the settings. A value that is missing or unknown becomes the default (STATE-4). */
export function restoreSettings(kept: string | null): void {
  const values = recordIn(kept);
  const restore = <Name extends keyof Values>(name: Name) => {
    settings[name].value = CHOICES[name].find((choice) => choice === values[name]) ?? DEFAULTS[name];
  };
  NAMES.forEach(restore);
}

/**
 * Keeps the settings at every change, and takes over what another tab of the website has kept. That is not kept again:
 * a tab with another version of the website would write it differently, and the two would answer each other without end.
 */
export function keepSettings(port: Pick<Port, 'keepSettings' | 'followSettings'>): void {
  let before: string | undefined;
  let isTakingOver = false;
  effect(() => {
    const now = JSON.stringify(Object.fromEntries(NAMES.map((name) => [name, settings[name].value])));
    if (before !== undefined && now !== before && !isTakingOver) port.keepSettings(now);
    before = now;
  });
  port.followSettings?.((kept) => {
    isTakingOver = true;
    batch(() => restoreSettings(kept));
    isTakingOver = false;
  });
}

/** Tells the phone how much it may keep, at the start and at every change (REG-7). */
export function limitKeptTiles({ keptTiles }: { readonly keptTiles?: Pick<KeptTiles, 'limit'> }): void {
  effect(() => keptTiles?.limit(Number.parseInt(settings.browsedTilesLimit.value, 10)));
}
