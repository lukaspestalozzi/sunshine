// The symbols of Material Symbols Rounded that the website shows (LOOK-2; D1, D4.11). Only these are
// bundled: `Icon.tsx` imports each one's SVG file, outlined and filled, from `@material-symbols/svg-500`
// as raw text at build time, from the website's own origin (SITE-1). A component that needs another
// symbol adds its name here and its two imports in `Icon.tsx`; `icons.test.ts` checks that the package
// has it.
//
// This file imports nothing, so that the unit tests can load it.

/** The names of the symbols in use, as the set names them (10.3 `symbol`). */
export const ICON_NAMES = [
  'arrow_back',
  'bedtime',
  'calendar_month',
  'calendar_today',
  'check',
  'chevron_left',
  'chevron_right',
  'close',
  'cloud_off',
  'delete',
  'error',
  'history',
  'hourglass_empty',
  'hourglass_top',
  'info',
  'keyboard_arrow_down',
  'keyboard_arrow_up',
  'landscape',
  'layers',
  'light_mode',
  'location_on',
  'location_searching',
  'my_location',
  'navigation',
  'open_in_new',
  'refresh',
  'schedule',
  'search',
  'settings',
  'sunny',
  'today',
  'warning',
  'wb_twilight',
] as const;

/** A symbol in use (D4.11: the owner narrows `IconName` to the symbols in use). */
export type IconName = (typeof ICON_NAMES)[number];

/** The name of the set, as the readable state `symbol-set` gives it (10.3). */
export const SYMBOL_SET = 'Material Symbols Rounded';

/** What `Icon` draws of a symbol's SVG file: its view box and the outlines of its paths. */
export interface SymbolShape {
  readonly viewBox: string;
  readonly paths: readonly string[];
}

/** Reads a symbol's SVG file of `@material-symbols/svg-500`: `<svg ... viewBox="..."><path d="..."/></svg>`. */
export function symbolShape(svg: string): SymbolShape {
  const viewBox = /\bviewBox="([^"]+)"/.exec(svg)?.[1];
  if (viewBox === undefined) throw new Error('the symbol has no view box');
  const paths = [...svg.matchAll(/<path\b[^>]*\bd="([^"]+)"/g)].map((match) => match[1] as string);
  if (paths.length === 0) throw new Error('the symbol has no path');
  return { viewBox, paths };
}

/** Whether a name is a symbol in use. */
export function isIconName(name: string): name is IconName {
  return (ICON_NAMES as readonly string[]).includes(name);
}
