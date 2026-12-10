/**
 * Icons (UI-37, WEB-6): Material Symbols Rounded, weight 400, unfilled, grade 0, optical size 48,
 * inlined as SVG from the pinned package, so they come from the site's own files and need no font
 * request. A feature that needs another symbol adds its import here.
 */
import arrowBack from '@material-symbols/svg-400/rounded/arrow_back.svg?raw';
import chevronRight from '@material-symbols/svg-400/rounded/chevron_right.svg?raw';
import close from '@material-symbols/svg-400/rounded/close.svg?raw';
import info from '@material-symbols/svg-400/rounded/info.svg?raw';
import keyboardArrowDown from '@material-symbols/svg-400/rounded/keyboard_arrow_down.svg?raw';
import keyboardArrowUp from '@material-symbols/svg-400/rounded/keyboard_arrow_up.svg?raw';
import locationSearching from '@material-symbols/svg-400/rounded/location_searching.svg?raw';
import myLocation from '@material-symbols/svg-400/rounded/my_location.svg?raw';
import search from '@material-symbols/svg-400/rounded/search.svg?raw';
import settings from '@material-symbols/svg-400/rounded/settings.svg?raw';

const SYMBOLS = {
  arrow_back: arrowBack,
  chevron_right: chevronRight,
  close,
  info,
  keyboard_arrow_down: keyboardArrowDown,
  keyboard_arrow_up: keyboardArrowUp,
  location_searching: locationSearching,
  my_location: myLocation,
  search,
  settings,
} as const;

export type SymbolName = keyof typeof SYMBOLS;

/** DRAWN_STATE.icon (step 233): the set and the style that every icon element exposes. */
export const ICON_SET = 'Material Symbols Rounded';
export const ICON_AXES = { weight: '400', fill: '0', grade: '0', opsz: '48' } as const;

export function Icon({ name, size = 24 }: { name: SymbolName; size?: number }) {
  return (
    <span
      class="icon"
      aria-hidden="true"
      data-icon-set={ICON_SET}
      data-icon-name={name}
      data-icon-weight={ICON_AXES.weight}
      data-icon-fill={ICON_AXES.fill}
      data-icon-grade={ICON_AXES.grade}
      data-icon-opsz={ICON_AXES.opsz}
      style={{ width: `${size}px`, height: `${size}px` }}
      // The SVGs come from the pinned package at build time, not from any input.
      dangerouslySetInnerHTML={{ __html: SYMBOLS[name] }}
    />
  );
}
