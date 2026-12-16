// The layout of the floating elements and their giving way (VIEW-10, VIEW-11; D4.11, D8 decision 2).
// Pure: it knows the elements only by their test ids and by the sizes that `wanted` gives. Used by
// `MapScreen.tsx` only.
//
// The two layouts of D8 decision 2:
//
// - **Compact** (narrower than 600 pt and taller than wide): the controls stand in one column at the
//   top, above the crosshair's clear box; the information panel is docked to the bottom edge, across
//   the safe area; the location button, the attribution button and a location notice stand in one
//   row right above the panel.
// - **Wide** (every other window): the controls stand in a column on the left of the clear box, the
//   panel at the bottom of a column on its right with the row of buttons and notice above it. Each
//   column is 344 pt wide at most and stays 8 pt away from the clear box.
//
// The clear box is the crosshair's box plus 24 pt on each side. Margins to the safe area and between
// floating elements are 8 pt. The column of controls holds, in this order: the search pill with the
// Settings button beside it, the overlay toggle, the status card, the offline notice, the slowed
// notice, the top card (the first-run hint or the attribution card) and the debug box. When its
// height runs short, elements give way in the order of VIEW-11: the debug lines (the debug box is cut
// to the room left, and hides below one line), then the top card scrolls, the status card scrolls,
// the top card hides, the status card hides. The search pill, the overlay toggle and the offline
// notice never give way; only in a very low window (lower than 400 pt) may they come closer to the
// crosshair than the clear box, never onto it. A text that cannot wrap within its column may widen
// its element, as far as the clear box allows (in a very low window: the crosshair).

export type LayoutKind = 'compact' | 'wide';

export interface Box {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export interface LayoutInput {
  readonly window: { readonly w: number; readonly h: number };
  readonly insets: { readonly top: number; readonly right: number; readonly bottom: number; readonly left: number };
  /** The size each floating element wants, by its test id, at the width the layout offers it. */
  readonly wanted: (testId: string, offeredWidth: number) => { readonly w: number; readonly h: number } | null;
  /** The crosshair's box on the screen; without it, the window's centre (VIEW-7). Package 25 adds it. */
  readonly crosshair?: Box;
  /** Elements that do not hide for lack of room, such as the attribution card that its button has just
   *  opened (VIEW-13): they scroll at their smallest instead, and the status card hides first. */
  readonly kept?: readonly string[];
}

export interface LayoutResult {
  readonly kind: LayoutKind;
  /** By test id. */
  readonly boxes: Readonly<Record<string, Box>>;
  /** The cards that scroll (VIEW-11). */
  readonly scrolling: readonly string[];
  /** What gave way entirely. */
  readonly hidden: readonly string[];
  /** Elements cut to their box without scrolling: the debug box, whose lines give way first (VIEW-11, CFG-4). */
  readonly clipped?: readonly string[];
  /** Compact: the panel is docked to the bottom of the safe area. */
  readonly docked?: string | null;
}

/** D8 decision 2. */
export const MARGIN = 8;
export const COLUMN_MAX = 344;
export const CLEAR = 24;
export const COMPACT_BELOW = 600;
export const LOW_BELOW = 400;
/** The smallest height of a card that scrolls; below it, the card hides when its turn comes. */
export const MIN_CARD = 64;
/** The debug box hides when less than about one line of it would show. */
export const MIN_DEBUG = 24;
/** The smallest height of the panel, which never hides. */
export const MIN_PANEL = 96;

/** The test ids that the layout places (6.11's floating elements and the location notice). */
export const IDS = {
  pill: 'coordinates-label',
  settings: 'settings-button',
  toggle: 'overlay-toggle',
  status: 'overlay-status-card',
  offline: 'offline-notice',
  slowed: 'slowed-notice',
  hint: 'first-run-hint',
  attribution: 'attribution',
  debug: 'debug-box',
  locationNotice: 'location-notice',
  attributionButton: 'attribution-button',
  location: 'location-button',
  panel: 'sun-panel',
} as const;

/** D8 decision 2: compact when narrower than 600 pt and taller than wide. */
export function kindOf(w: number, h: number): LayoutKind {
  return w < COMPACT_BELOW && h > w ? 'compact' : 'wide';
}

type Role = 'fixed' | 'status' | 'top' | 'debug';

/** One entry of the column of controls: one element, or the row of the pill and the Settings button. */
interface Entry {
  readonly role: Role;
  /** The test id that the entry stands for in `hidden`, `scrolling` and `clipped`. */
  readonly id: string;
  /** Its natural height. */
  readonly natural: number;
  /** Places the entry at the top y with the height given. */
  readonly place: (y: number, h: number) => void;
}

/** The heights of the entries after giving way, and what hid. Pure arithmetic over the entries' heights. */
export function giveWay(
  entries: readonly { readonly role: Role; readonly id: string; readonly natural: number }[],
  room: number,
  kept: readonly string[] = [],
): { heights: number[]; hidden: Set<number> } {
  const heights = entries.map((e) => e.natural);
  const hidden = new Set<number>();
  const used = (): number => {
    let sum = 0;
    let n = 0;
    heights.forEach((h, i) => {
      if (!hidden.has(i)) {
        sum += h;
        n++;
      }
    });
    return sum + Math.max(0, n - 1) * MARGIN;
  };
  const indexOf = (role: Role): number => entries.findIndex((e) => e.role === role);
  const debug = indexOf('debug');
  const top = indexOf('top');
  const status = indexOf('status');
  const over = (): number => used() - room;

  /** Shrinks entry i by what is over, down to `least` (or its natural height, if that is less). */
  const shrink = (i: number, least: number): void => {
    if (i < 0 || hidden.has(i) || over() <= 0) return;
    const floor = Math.min(entries[i]!.natural, least);
    heights[i] = Math.max(floor, heights[i]! - over());
  };
  /** Gives entry i back what is free, up to its natural height. */
  const regrow = (i: number): void => {
    if (i < 0 || hidden.has(i) || over() >= 0) return;
    heights[i] = Math.min(entries[i]!.natural, heights[i]! - over());
  };
  const hide = (i: number): void => {
    if (i < 0 || hidden.has(i) || over() <= 0) return;
    hidden.add(i);
  };

  // 1. The debug lines: the box is cut to the room left, and hides below one line.
  if (debug >= 0 && over() > 0) {
    shrink(debug, 0);
    if (heights[debug]! < Math.min(MIN_DEBUG, entries[debug]!.natural) || over() > 0) hidden.add(debug);
  }
  // 2. The top card scrolls. 3. The status card scrolls.
  shrink(top, MIN_CARD);
  shrink(status, MIN_CARD);
  // 4. The top card hides (unless kept), and the status card takes back what it can. 5. The status card hides.
  const topKept = top >= 0 && kept.includes(entries[top]!.id);
  if (!topKept) {
    hide(top);
    regrow(status);
    hide(status);
  } else {
    hide(status);
    regrow(top);
    hide(top);
  }
  regrow(top);
  regrow(status);
  return { heights, hidden };
}

/** The layout of VIEW-10 and VIEW-11 (D8 decision 2). */
export function layout(input: LayoutInput): LayoutResult {
  const { window: win, insets, wanted } = input;
  const kind = kindOf(win.w, win.h);
  const low = win.h < LOW_BELOW;
  const safe = { x: insets.left, y: insets.top, r: win.w - insets.right, b: win.h - insets.bottom };
  const cross: Box = input.crosshair ?? { x: win.w / 2, y: win.h / 2, w: 0, h: 0 };
  const clear: Box = { x: cross.x - CLEAR, y: cross.y - CLEAR, w: cross.w + 2 * CLEAR, h: cross.h + 2 * CLEAR };
  const boxes: Record<string, Box> = {};
  const scrolling: string[] = [];
  const hidden: string[] = [];
  const clipped: string[] = [];

  // --- the column of controls -------------------------------------------------------------------------
  const x0 = safe.x + MARGIN;
  /** How far right the controls' column may reach: the clear box in the wide layout, the safe area's
   *  margin in the compact one; and for what never gives way in a very low window, the crosshair. */
  const reach = kind === 'compact' ? safe.r - MARGIN : clear.x - MARGIN;
  const reachClose = kind === 'compact' ? reach : low ? Math.max(reach, cross.x - MARGIN) : reach;
  const columnW = Math.max(0, kind === 'compact' ? reach - x0 : Math.min(COLUMN_MAX, reach - x0));
  const y0 = safe.y + MARGIN;
  /** How far down the column may reach, and, in a very low window, what never gives way. */
  const bottomClear = kind === 'compact' ? clear.y - MARGIN : safe.b - MARGIN;
  const bottomClose = kind === 'compact' && low ? Math.max(bottomClear, cross.y - MARGIN) : bottomClear;

  /** The width of an element: the column's, or what it needs where it cannot wrap, within its reach. */
  const widthOf = (need: number, base: number, room: number): number =>
    need > base + 0.01 ? Math.max(base, Math.min(need, room)) : base;

  const entries: Entry[] = [];
  const add = (role: Role, id: string, natural: number, place: (y: number, h: number) => void): void => {
    entries.push({ role, id, natural, place });
  };

  // The search pill with the Settings button beside it.
  const settings = wanted(IDS.settings, columnW);
  const settingsW = settings?.w ?? 0;
  const gapS = settings ? MARGIN : 0;
  const pillOffer = Math.max(0, columnW - settingsW - gapS);
  let pill = wanted(IDS.pill, pillOffer);
  let pillW = pillOffer;
  if (pill && pill.w > pillOffer + 0.01) {
    pillW = widthOf(pill.w, pillOffer, reachClose - x0 - settingsW - gapS);
    pill = wanted(IDS.pill, pillW) ?? pill;
  }
  if (pill || settings) {
    const rowH = Math.max(pill?.h ?? 0, settings?.h ?? 0);
    const p = pill;
    const s = settings;
    add('fixed', IDS.pill, rowH, (y, h) => {
      if (p) boxes[IDS.pill] = { x: x0, y: y + (h - p.h) / 2, w: pillW, h: p.h };
      if (s) boxes[IDS.settings] = { x: x0 + (p ? pillW + gapS : 0), y: y + (h - s.h) / 2, w: s.w, h: s.h };
    });
  }

  /** An element of the column, as wide as the column unless it needs more. */
  const card = (role: Role, id: string): void => {
    let want = wanted(id, columnW);
    if (want === null) return;
    let w = columnW;
    if (want.w > columnW + 0.01) {
      w = widthOf(want.w, columnW, (role === 'fixed' ? reachClose : reach) - x0);
      want = wanted(id, w) ?? want;
    }
    add(role, id, want.h, (y, h) => {
      boxes[id] = { x: x0, y, w, h };
    });
  };
  card('fixed', IDS.toggle);
  card('status', IDS.status);
  card('fixed', IDS.offline);
  card('fixed', IDS.slowed);
  card('top', IDS.hint);
  card('top', IDS.attribution);
  card('debug', IDS.debug);

  let room = bottomClear - y0;
  let result = giveWay(entries, room, input.kept ?? []);
  const usedAfter = (): number =>
    entries.reduce((sum, _entry, i) => sum + (result.hidden.has(i) ? 0 : result.heights[i]!), 0) +
    Math.max(0, entries.length - result.hidden.size - 1) * MARGIN;
  if (usedAfter() > room && bottomClose > bottomClear) {
    // A very low window: what never gives way may come closer to the crosshair.
    room = bottomClose - y0;
    result = giveWay(entries, room, input.kept ?? []);
  }
  let y = y0;
  entries.forEach((entry, i) => {
    if (result.hidden.has(i)) {
      hidden.push(entry.id);
      return;
    }
    const h = result.heights[i]!;
    entry.place(y, h);
    if (h < entry.natural - 0.01) (entry.role === 'debug' ? clipped : scrolling).push(entry.id);
    y += h + MARGIN;
  });

  // --- the panel, with the row of buttons and the location notice above it ------------------------------
  const panelX0 = kind === 'compact' ? safe.x : Math.max(clear.x + clear.w + MARGIN, safe.r - MARGIN - COLUMN_MAX);
  const panelX1 = kind === 'compact' ? safe.r : safe.r - MARGIN;
  const panelW = Math.max(0, panelX1 - panelX0);
  const rowX0 = kind === 'compact' ? safe.x + MARGIN : panelX0;
  const rowX1 = kind === 'compact' ? safe.r - MARGIN : panelX1;
  const rowW = Math.max(0, rowX1 - rowX0);
  const panelBottom = kind === 'compact' ? safe.b : safe.b - MARGIN;
  const groupTop = kind === 'compact' ? clear.y + clear.h + MARGIN : safe.y + MARGIN;

  // The row: the buttons at its right end, the notice in what is left.
  const location = wanted(IDS.location, rowW);
  const attributionButton = wanted(IDS.attributionButton, rowW);
  const buttons = [attributionButton ? IDS.attributionButton : null, location ? IDS.location : null].filter(
    (id): id is NonNullable<typeof id> => id !== null,
  );
  const buttonSizes = [attributionButton, location].filter((b): b is { w: number; h: number } => b !== null);
  const buttonsW = buttonSizes.reduce((sum, b) => sum + b.w, 0) + Math.max(0, buttonSizes.length - 1) * MARGIN;
  const buttonsH = Math.max(0, ...buttonSizes.map((b) => b.h));
  let noticeW = Math.max(0, rowW - buttonsW - (buttonSizes.length > 0 ? MARGIN : 0));
  let notice = wanted(IDS.locationNotice, noticeW);
  // A notice that is taller than the buttons beside it stands on a line of its own above them.
  const ownLine = notice !== null && buttonSizes.length > 0 && notice.h > buttonsH + 0.01;
  if (ownLine) {
    noticeW = rowW;
    notice = wanted(IDS.locationNotice, noticeW);
  }
  const rowH = ownLine && notice ? notice.h + MARGIN + buttonsH : Math.max(buttonsH, notice?.h ?? 0);

  const panel = wanted(IDS.panel, panelW);
  const rowShare = rowH > 0 ? rowH + MARGIN : 0;
  let panelH = 0;
  if (panel) {
    const roomForPanel = panelBottom - groupTop - rowShare;
    panelH = Math.min(panel.h, Math.max(roomForPanel, Math.min(panel.h, MIN_PANEL)));
    boxes[IDS.panel] = { x: panelX0, y: panelBottom - panelH, w: panelW, h: panelH };
    if (panelH < panel.h - 0.01) scrolling.push(IDS.panel);
  }
  const rowBottom = panel ? panelBottom - panelH - MARGIN : panelBottom;
  const buttonsY = rowBottom - buttonsH;
  let bx = rowX1;
  for (let i = buttons.length - 1; i >= 0; i--) {
    const size = buttonSizes[i]!;
    bx -= size.w;
    boxes[buttons[i]!] = { x: bx, y: buttonsY + (buttonsH - size.h) / 2, w: size.w, h: size.h };
    bx -= MARGIN;
  }
  if (notice) {
    // Where even the smallest panel leaves too little room, the notice scrolls in what is left.
    const noticeBottom = ownLine ? buttonsY - MARGIN : rowBottom;
    const noticeH = Math.max(Math.min(notice.h, noticeBottom - groupTop), Math.min(notice.h, MIN_CARD));
    boxes[IDS.locationNotice] = { x: rowX0, y: noticeBottom - noticeH, w: noticeW, h: noticeH };
    if (noticeH < notice.h - 0.01) scrolling.push(IDS.locationNotice);
  }

  return {
    kind,
    boxes,
    scrolling,
    hidden,
    clipped,
    docked: kind === 'compact' && panel ? IDS.panel : null,
  };
}
