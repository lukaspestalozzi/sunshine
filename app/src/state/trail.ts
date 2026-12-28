import type { Trail } from '../platform/port';

/** What opens above the map: a page, the dialog with the choices of a setting, or the website's date or time (VIEW-1). */
export type Step =
  | PageStep
  | 'coordinates'
  | 'startAt'
  | 'shadeResolution'
  | 'browsedTilesLimit'
  | 'reuseSearches'
  | 'date'
  | 'time';
export type PageStep = 'search' | 'settings' | 'customResolution' | 'sources';
const PAGES: readonly string[] = ['search', 'settings', 'customResolution', 'sources'] satisfies PageStep[];

/** The page that the user sees, or nothing on the map. */
export const topPage = (steps: readonly string[]) => steps.findLast((step) => PAGES.includes(step));

/** Where each step opens (VIEW-2). */
const FROM: Readonly<Record<Step, Step | 'map'>> = {
  date: 'map',
  time: 'map',
  search: 'map',
  settings: 'map',
  coordinates: 'settings',
  startAt: 'settings',
  shadeResolution: 'settings',
  customResolution: 'settings',
  browsedTilesLimit: 'settings',
  reuseSearches: 'settings',
  sources: 'settings',
};

/** Opens again what the user had open. What can't be there ends it (STATE-4). */
export function restoreTrail(trail: Trail, kept: unknown): void {
  if (!Array.isArray(kept)) return;
  let last = 'map';
  for (const step of kept) {
    if (!Object.hasOwn(FROM, step) || FROM[step as Step] !== last) return;
    trail.open(step);
    last = step;
  }
}
