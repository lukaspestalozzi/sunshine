/**
 * The map screen's layout (UI-10, UI-13, UI-14, UI-17, UI-21, UI-23) as pure arithmetic on the
 * window, its safe-area insets and the measured heights of the floating elements: which layout, the
 * columns, and where each element of a column goes, with the give-way steps for when the elements
 * do not fit. All sizes in pt; y downwards from the window's top.
 *
 * Every element keeps 8 pt from the safe area's edges and from its neighbours (UI-10, UI-23). The
 * compact top column ends 8 pt above the crosshair's box (32 × 32 pt at the centre); the compact
 * panel's top stays 8 pt below the box and leaves room for the 48 pt buttons above it, 8 pt from
 * the top column and from the panel (UI-14, C.7's reference layout).
 */

export type LayoutKind = 'compact' | 'wide';

export interface Insets {
  readonly top: number;
  readonly bottom: number;
  readonly left: number;
  readonly right: number;
}

/** UI-23: spacing between elements and from the safe area's edges. */
export const GAP = 8;
/** UI-12: the square buttons. */
export const BUTTON = 48;
/** UI-15: half the crosshair's box. */
export const CROSSHAIR_HALF = 16;
/** UI-17: the columns of the wide layout. */
export const MIN_COLUMN = 240;
export const MAX_COLUMN = 360;
/** UI-17: a column ends this far from the crosshair at least (16 pt from its box). */
export const COLUMN_CLEARANCE = 40;

/** UI-13. */
export function layoutKind(w: number, h: number, insets: Insets): LayoutKind {
  if (w <= h && w < 600) return 'compact';
  const roomLeft = w / 2 - insets.left - COLUMN_CLEARANCE;
  const roomRight = w / 2 - insets.right - COLUMN_CLEARANCE;
  return roomLeft < MIN_COLUMN || roomRight < MIN_COLUMN ? 'compact' : 'wide';
}

export interface Column {
  /** Left edge and width, pt. */
  readonly x: number;
  readonly width: number;
}

export interface Columns {
  readonly kind: LayoutKind;
  /** Compact: the top column across the safe area. Wide: the left column. */
  readonly left: Column;
  /** Compact: the same as `left`. Wide: the right column. */
  readonly right: Column;
}

/** UI-14, UI-17: the columns of the window. */
export function columns(w: number, h: number, insets: Insets): Columns {
  const kind = layoutKind(w, h, insets);
  if (kind === 'compact') {
    const column = { x: insets.left + GAP, width: w - insets.left - insets.right - 2 * GAP };
    return { kind, left: column, right: column };
  }
  const leftWidth = Math.min(MAX_COLUMN, w / 2 - insets.left - COLUMN_CLEARANCE);
  const rightWidth = Math.min(MAX_COLUMN, w / 2 - insets.right - COLUMN_CLEARANCE);
  return {
    kind,
    left: { x: insets.left + GAP, width: leftWidth },
    right: { x: w - insets.right - GAP - rightWidth, width: rightWidth },
  };
}

/** A measured element that may give way: its natural height, and its height with one line of content. */
export interface Flexible {
  readonly natural: number;
  readonly min: number;
}

export interface LayoutInput {
  readonly w: number;
  readonly h: number;
  readonly insets: Insets;
  /** Row 1 (the search pill and the Settings button), the overlay toggle: they keep their size. */
  readonly row1: number;
  readonly toggle: number;
  /** The offline or slowed notice while shown; it keeps its size (UI-14). */
  readonly notice: number | null;
  /** The status card while `Sun & shade` is selected. */
  readonly status: Flexible | null;
  /** The top card (the first-run hint or the expanded attribution card) while it is to be shown. */
  readonly card: Flexible | null;
  /** The debug box while a debug switch is on; `min` is one line. */
  readonly debug: Flexible | null;
  /** The information panel; `min`: its pinned date/time row with a little content. */
  readonly panel: Flexible;
}

/** Where an element of a column goes. */
export interface Place {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  /** Its height: the natural height, or less where it gives way. */
  readonly height: number;
  /** False: not shown for lack of room (it keeps its state, UI-14). */
  readonly shown: boolean;
  /** It shows less than its natural height (it scrolls, or a debug box cuts lines off). */
  readonly cut: boolean;
}

export interface Layout {
  readonly kind: LayoutKind;
  readonly columns: Columns;
  readonly row1: Place;
  readonly toggle: Place;
  readonly notice: Place | null;
  readonly status: Place | null;
  readonly card: Place | null;
  readonly debug: Place | null;
  /**
   * The panel: compact: across the window's width, docked to its bottom, at most `maxHeight` tall;
   * wide: the left column's width, its bottom 8 pt above the safe area's bottom.
   */
  readonly panel: { readonly x: number; readonly width: number; readonly bottom: number; readonly maxHeight: number };
  /** The bottom of the top column (compact) or of the left column's top group (wide). */
  readonly topBottom: number;
}

type Key = 'status' | 'card' | 'debug' | 'panel';
interface Allot {
  height: number;
  shown: boolean;
}

/**
 * Fits flexible elements into `room` (their gaps included) by the give-way steps, each taken to its
 * end before the next: `steps` lists, in order, `cut` (the element shrinks down to its one line;
 * below that it is hidden), `shrink` (down to its one line) and `hide`. The last listed element
 * that is still shown and not at its natural height takes what is left.
 */
function giveWay(
  items: Partial<Record<Key, Flexible>>,
  order: readonly Key[],
  room: number,
  steps: readonly { readonly key: Key; readonly action: 'cut' | 'shrink' | 'hide' }[],
): Record<Key, Allot> {
  const allot = {} as Record<Key, Allot>;
  for (const key of order) {
    const item = items[key];
    allot[key] = { height: item?.natural ?? 0, shown: item !== undefined };
  }
  const used = () => order.reduce((sum, key) => sum + (allot[key].shown ? allot[key].height + GAP : 0), 0);
  for (const { key, action } of steps) {
    const item = items[key];
    if (item === undefined || !allot[key].shown) continue;
    const excess = used() - room;
    if (excess <= 0) break;
    if (action === 'hide') {
      allot[key].shown = false;
      continue;
    }
    const target = allot[key].height - excess;
    if (target >= item.min) {
      allot[key].height = target;
      break;
    }
    if (action === 'cut') allot[key].shown = false;
    else allot[key].height = item.min;
  }
  // An element that shrank before a later one was hidden takes the room that freed (UI-14 (5)).
  for (const key of order) {
    const item = items[key];
    if (item === undefined || !allot[key].shown || allot[key].height >= item.natural) continue;
    allot[key].height = Math.min(item.natural, allot[key].height + Math.max(0, room - used()));
  }
  return allot;
}

export function computeLayout(input: LayoutInput): Layout {
  const { w, h, insets } = input;
  const cols = columns(w, h, insets);
  const top = insets.top + GAP;
  const place = (column: Column, y: number, height: number, natural: number, shown = true): Place => ({
    x: column.x,
    y,
    width: column.width,
    height,
    shown,
    cut: height < natural,
  });

  if (cols.kind === 'compact') {
    const column = cols.left;
    let y = top;
    const row1 = place(column, y, input.row1, input.row1);
    y += input.row1 + GAP;
    const toggle = place(column, y, input.toggle, input.toggle);
    y += input.toggle;
    // The fixed items come first in the room's accounting; the notice sits below the status card.
    const fixedBottom = y + (input.notice !== null ? GAP + input.notice : 0);
    const limit = h / 2 - CROSSHAIR_HALF - GAP;
    const items: Partial<Record<Key, Flexible>> = {};
    if (input.status !== null) items.status = input.status;
    if (input.card !== null) items.card = input.card;
    if (input.debug !== null) items.debug = input.debug;
    const allot = giveWay(items, ['status', 'card', 'debug'], limit - fixedBottom, [
      { key: 'debug', action: 'cut' },
      { key: 'card', action: 'shrink' },
      { key: 'status', action: 'shrink' },
      { key: 'card', action: 'hide' },
      { key: 'status', action: 'hide' },
    ]);
    const flexible = (key: 'status' | 'card' | 'debug', natural: number): Place => {
      const a = allot[key];
      if (!a.shown) return place(column, y, 0, natural, false);
      const p = place(column, y + GAP, a.height, natural);
      y += GAP + a.height;
      return p;
    };
    const status = input.status === null ? null : flexible('status', input.status.natural);
    let notice: Place | null = null;
    if (input.notice !== null) {
      notice = place(column, y + GAP, input.notice, input.notice);
      y += GAP + input.notice;
    }
    const card = input.card === null ? null : flexible('card', input.card.natural);
    const debug = input.debug === null ? null : flexible('debug', input.debug.natural);
    const panelTop = Math.max(h / 2 + CROSSHAIR_HALF + GAP, y + GAP + BUTTON + GAP);
    return {
      kind: 'compact',
      columns: cols,
      row1,
      toggle,
      notice,
      status,
      card,
      debug,
      panel: { x: 0, width: w, bottom: 0, maxHeight: Math.max(0, h - panelTop) },
      topBottom: y,
    };
  }

  // Wide: the left column holds row 1, the notice, the top card and the debug box at the top and the
  // panel at the bottom; the right column the toggle and the status card at the top and the buttons
  // at the bottom (UI-17).
  const left = cols.left;
  const right = cols.right;
  const bottom = h - insets.bottom - GAP;
  let y = top;
  const row1 = place(left, y, input.row1, input.row1);
  y += input.row1;
  let notice: Place | null = null;
  if (input.notice !== null) {
    notice = place(left, y + GAP, input.notice, input.notice);
    y += GAP + input.notice;
  }
  const items: Partial<Record<Key, Flexible>> = { panel: input.panel };
  if (input.card !== null) items.card = input.card;
  if (input.debug !== null) items.debug = input.debug;
  // The panel's own gap is the one between the top group and the panel; `giveWay` counts one per item.
  const allot = giveWay(items, ['card', 'debug', 'panel'], bottom - y, [
    { key: 'debug', action: 'cut' },
    { key: 'card', action: 'shrink' },
    { key: 'panel', action: 'shrink' },
    { key: 'card', action: 'hide' },
  ]);
  const flexible = (key: 'card' | 'debug', natural: number): Place => {
    const a = allot[key];
    if (!a.shown) return place(left, y, 0, natural, false);
    const p = place(left, y + GAP, a.height, natural);
    y += GAP + a.height;
    return p;
  };
  const card = input.card === null ? null : flexible('card', input.card.natural);
  const debug = input.debug === null ? null : flexible('debug', input.debug.natural);
  const panelRoom = Math.max(0, bottom - y - GAP);

  let ry = top;
  const toggle = place(right, ry, input.toggle, input.toggle);
  ry += input.toggle;
  let status: Place | null = null;
  if (input.status !== null) {
    const room = bottom - BUTTON - GAP - (ry + GAP);
    const { natural, min } = input.status;
    if (natural <= room) status = place(right, ry + GAP, natural, natural);
    else if (room >= min) status = place(right, ry + GAP, room, natural);
    else status = place(right, ry, 0, natural, false);
  }
  return {
    kind: 'wide',
    columns: cols,
    row1,
    toggle,
    notice,
    status,
    card,
    debug,
    panel: { x: left.x, width: left.width, bottom: insets.bottom + GAP, maxHeight: panelRoom },
    topBottom: y,
  };
}

/**
 * WEB-11, UI-38: how much of the map's bottom the docked compact panel covers, in whole pt, so that
 * the focused map's ring runs above the panel's top and shows on all four sides. The wide layout's
 * panel floats in its column and leaves the map's bottom edge visible.
 */
export function mapCoveredBottom(kind: LayoutKind, mapBottom: number, panelTop: number): number {
  return kind === 'compact' ? Math.max(0, Math.ceil(mapBottom - panelTop)) : 0;
}

/**
 * C2 (UI-18 against UI-14 and UI-47): whether the panel's date/time row scrolls with the rest of the
 * panel. Only when the room inside the panel is lower than the row itself: then the row cannot stay
 * pinned without being cut off, and the three rules cannot all hold. Whenever the row fits, it stays
 * pinned (UI-18), however little room is left below it. Half a pixel absorbs the fractional sizes
 * of the layout.
 */
export function panelUnpinsRow(contentRoom: number, rowHeight: number): boolean {
  return contentRoom + 0.5 < rowHeight;
}
