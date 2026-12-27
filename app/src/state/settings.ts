import { effect, type Signal, signal } from '@preact/signals';
import { COORDINATE_FORMATS, type CoordinateFormat } from '../core/coordinates';
import type { Port } from '../platform/port';
import { recordIn } from './stored';

/** The views that `Start at` offers (VIEW-9). */
export const START_VIEWS = ['Last view', 'Alps overview'] as const;

interface Values {
  coordinates: CoordinateFormat;
  keepScreenOn: boolean;
  startAt: (typeof START_VIEWS)[number];
}

/** What each setting can be, its default first (CFG-1). */
const CHOICES: { readonly [Name in keyof Values]: readonly Values[Name][] } = {
  coordinates: COORDINATE_FORMATS,
  keepScreenOn: [false, true],
  startAt: START_VIEWS,
};
const NAMES = Object.keys(CHOICES) as (keyof Values)[];

export const settings = Object.fromEntries(NAMES.map((name) => [name, signal(CHOICES[name][0])])) as {
  readonly [Name in keyof Values]: Signal<Values[Name]>;
};

/** Brings back the settings. A value that is missing or unknown becomes the default (STATE-4). */
export function restoreSettings(kept: string | null): void {
  const values = recordIn(kept);
  const restore = <Name extends keyof Values>(name: Name) => {
    settings[name].value = CHOICES[name].find((choice) => choice === values[name]) ?? (CHOICES[name][0] as Values[Name]);
  };
  NAMES.forEach(restore);
}

/** Keeps the settings at every change. */
export function keepSettings(port: Pick<Port, 'keepSettings'>): void {
  let before: string | undefined;
  effect(() => {
    const now = JSON.stringify(Object.fromEntries(NAMES.map((name) => [name, settings[name].value])));
    if (before !== undefined && now !== before) port.keepSettings(now);
    before = now;
  });
}
