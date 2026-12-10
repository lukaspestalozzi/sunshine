/**
 * Icons (UI-37, WEB-6): Material Symbols Rounded, weight 400, unfilled, grade 0, optical size 48,
 * inlined as SVG from the pinned package, so they come from the site's own files and need no font
 * request. A feature that needs another symbol adds its import here.
 */
import arrowBack from '@material-symbols/svg-400/rounded/arrow_back.svg?raw';
import chevronRight from '@material-symbols/svg-400/rounded/chevron_right.svg?raw';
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
  info,
  keyboard_arrow_down: keyboardArrowDown,
  keyboard_arrow_up: keyboardArrowUp,
  location_searching: locationSearching,
  my_location: myLocation,
  search,
  settings,
} as const;

export type SymbolName = keyof typeof SYMBOLS;

/** DRAWN_STATE.icon (step 233): what every icon element carries. */
export const ICON_FONT = 'Material Symbols Rounded';
export const ICON_STYLE = 'wght 400, FILL 0, GRAD 0, opsz 48';

export function Icon({ name, size = 24 }: { name: SymbolName; size?: number }) {
  return (
    <span
      class="icon"
      aria-hidden="true"
      data-icon-font={ICON_FONT}
      data-icon-style={ICON_STYLE}
      style={{ width: `${size}px`, height: `${size}px` }}
      // The SVGs come from the pinned package at build time, not from any input.
      dangerouslySetInnerHTML={{ __html: SYMBOLS[name] }}
    />
  );
}
