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
  | 'time'
  | 'layers'
  | RegionStep;
export type PageStep = 'search' | 'settings' | 'offlineMaps' | 'customResolution' | 'sources';
const PAGES: readonly string[] = ['search', 'settings', 'offlineMaps', 'customResolution', 'sources'] satisfies PageStep[];
/** A dialog about one region. After a return nobody would know which, so it doesn't open again. */
type RegionStep = 'renameRegion' | 'deleteRegion';

/** The page that the user sees, or nothing on the map. */
export const topPage = (steps: readonly string[]) => steps.findLast((step) => PAGES.includes(step));

/** Where each step opens (VIEW-2). */
const FROM: Readonly<Record<Exclude<Step, RegionStep>, Step | 'map'>> = {
  date: 'map',
  time: 'map',
  layers: 'map',
  search: 'map',
  settings: 'map',
  offlineMaps: 'settings',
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
    if (!Object.hasOwn(FROM, step) || FROM[step as keyof typeof FROM] !== last) return;
    trail.open(step);
    last = step;
  }
}
