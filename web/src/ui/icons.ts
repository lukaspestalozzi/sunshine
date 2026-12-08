// The icons of UI-37: Material Symbols Rounded, weight 500, fill 0, grade 0, inlined from the
// installed @material-symbols/svg-500 package (served from the site's own origin, WEB-6).
// `expand_more` and `expand_less` are the same glyphs as `keyboard_arrow_down` and
// `keyboard_arrow_up` in Material Symbols; the package ships them under those names.

import arrowBack from '@material-symbols/svg-500/rounded/arrow_back.svg?raw';
import chevronRight from '@material-symbols/svg-500/rounded/chevron_right.svg?raw';
import close from '@material-symbols/svg-500/rounded/close.svg?raw';
import del from '@material-symbols/svg-500/rounded/delete.svg?raw';
import downloadForOffline from '@material-symbols/svg-500/rounded/download_for_offline.svg?raw';
import expandLess from '@material-symbols/svg-500/rounded/keyboard_arrow_up.svg?raw';
import expandMore from '@material-symbols/svg-500/rounded/keyboard_arrow_down.svg?raw';
import info from '@material-symbols/svg-500/rounded/info.svg?raw';
import locationSearching from '@material-symbols/svg-500/rounded/location_searching.svg?raw';
import myLocation from '@material-symbols/svg-500/rounded/my_location.svg?raw';
import search from '@material-symbols/svg-500/rounded/search.svg?raw';
import settings from '@material-symbols/svg-500/rounded/settings.svg?raw';

export const ICONS = {
  settings,
  location_searching: locationSearching,
  my_location: myLocation,
  search,
  info,
  arrow_back: arrowBack,
  close,
  delete: del,
  expand_more: expandMore,
  expand_less: expandLess,
  chevron_right: chevronRight,
  download_for_offline: downloadForOffline,
} as const;

export type IconName = keyof typeof ICONS;

/** The path data of an icon's SVG (viewBox 0 -960 960 960). */
function pathOf(name: IconName): string {
  const m = /<path d="([^"]+)"/.exec(ICONS[name]);
  return m ? m[1] : '';
}

const SVG_NS = 'http://www.w3.org/2000/svg';

/** An icon element of `size` pt, drawn in currentColor, hidden from screen readers. */
export function icon(name: IconName, size = 24): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 -960 960 960');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  svg.classList.add('icon');
  setIcon(svg, name);
  return svg;
}

/** Changes the symbol an icon element shows. */
export function setIcon(svg: SVGSVGElement, name: IconName): void {
  if (svg.dataset.icon === name) return;
  svg.dataset.icon = name;
  svg.replaceChildren();
  const p = document.createElementNS(SVG_NS, 'path');
  p.setAttribute('d', pathOf(name));
  p.setAttribute('fill', 'currentColor');
  svg.appendChild(p);
}
