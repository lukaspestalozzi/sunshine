// Unit tests of the layout (VIEW-10, VIEW-11, D8 decision 2) over every window that the web scenarios
// use (step 44, rotated by step 45, at the text sizes of step 46), with a model of the elements' sizes
// that wraps text as the browser does in outline. Each test checks what steps 128 to 131 check, with
// the margins of D8 decision 2 where the scenarios write 0 pt.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  type Box,
  CLEAR,
  COLUMN_MAX,
  giveWay,
  IDS,
  kindOf,
  type LayoutInput,
  type LayoutResult,
  layout,
  MARGIN,
  MIN_CARD,
} from './layout.ts';

// --- a model of the elements -------------------------------------------------------------------------

interface Model {
  /** The text size: 1 at 100 %, 2 at 200 % (SITE-6). */
  readonly scale: number;
  readonly elements: ReadonlySet<string>;
  /** The number of characters of the pill's text (DMS is longer). */
  readonly pillChars?: number;
}

/** Height of `chars` characters of `size` pt type wrapped into `width` pt, as lines of 1.4 em. */
function wrapped(chars: number, size: number, width: number): number {
  const perLine = Math.max(1, Math.floor(width / (size * 0.55)));
  return Math.ceil(chars / perLine) * size * 1.4;
}

function wantedOf(model: Model): LayoutInput['wanted'] {
  const s = model.scale;
  const target = 48 * s;
  return (id, offered) => {
    if (!model.elements.has(id)) return null;
    switch (id) {
      case IDS.pill: {
        const text = (model.pillChars ?? 21) * 16 * s * 0.55;
        const inner = 24 * s + 8 + 32;
        const w = Math.min(offered, text + inner);
        return { w, h: Math.max(target, wrapped(model.pillChars ?? 21, 16 * s, w - inner) + 16) };
      }
      case IDS.settings:
      case IDS.location:
      case IDS.attributionButton:
        return { w: target, h: target };
      case IDS.toggle: {
        // Two segments that do not wrap: `Off` and `Sun & shade`.
        const least = (3 + 11) * 16 * s * 0.55 + 4 * 16 * s;
        return { w: Math.max(offered, least), h: target };
      }
      case IDS.status:
        return { w: offered, h: wrapped(40, 16 * s, offered - 24) + 2 * 16 * s * 1.4 + 24 };
      case IDS.offline:
        return { w: offered, h: wrapped(42, 16 * s, offered - 24) + 16 };
      case IDS.slowed:
        return { w: offered, h: wrapped(45, 16 * s, offered - 24) + 16 };
      case IDS.hint:
        return {
          w: offered,
          h:
            wrapped(90, 16 * s, offered - 24) +
            wrapped(80, 14 * s, offered - 24) +
            wrapped(40, 14 * s, offered - 24) +
            target +
            40,
        };
      case IDS.attribution:
        return { w: offered, h: wrapped(80, 14 * s, offered - 24) + wrapped(40, 14 * s, offered - 24) + 24 };
      case IDS.debug:
        return { w: offered, h: 14 * 12 * s * 1.4 + 16 };
      case IDS.locationNotice:
        return { w: offered, h: wrapped(60, 16 * s, offered - 24) + 16 };
      case IDS.panel:
        return { w: offered, h: 290 * s };
      default:
        return null;
    }
  };
}

// --- what steps 128 to 131 check -----------------------------------------------------------------------

const E = 0.5;
const right = (b: Box): number => b.x + b.w;
const bottom = (b: Box): number => b.y + b.h;
function distance(a: Box, b: Box): number {
  const ox = Math.min(right(a), right(b)) - Math.max(a.x, b.x);
  const oy = Math.min(bottom(a), bottom(b)) - Math.max(a.y, b.y);
  if (ox > 0 && oy > 0) return -Math.min(ox, oy);
  return Math.hypot(Math.max(-ox, 0), Math.max(-oy, 0));
}

/** 6.11's floating elements (the location notice is none). */
const FLOATING = new Set<string>([
  IDS.pill,
  IDS.settings,
  IDS.location,
  IDS.attributionButton,
  IDS.toggle,
  IDS.status,
  IDS.attribution,
  IDS.hint,
  IDS.debug,
  IDS.panel,
  IDS.offline,
  IDS.slowed,
]);

interface Window {
  readonly w: number;
  readonly h: number;
  readonly insets?: { top: number; right: number; bottom: number; left: number };
}

function check(name: string, win: Window, model: Model, crossSize = 48): LayoutResult {
  const insets = win.insets ?? { top: 0, right: 0, bottom: 0, left: 0 };
  const crosshair: Box = { x: win.w / 2 - crossSize / 2, y: win.h / 2 - crossSize / 2, w: crossSize, h: crossSize };
  const result = layout({ window: { w: win.w, h: win.h }, insets, wanted: wantedOf(model), crosshair });
  const at = `${name}: ${win.w} × ${win.h}, text ${model.scale * 100} %`;
  const low = win.h < 400;
  const safe = { x: insets.left, y: insets.top, r: win.w - insets.right, b: win.h - insets.bottom };
  const shown = Object.entries(result.boxes);

  // Every element that exists is placed or has given way; what never gives way is placed.
  for (const id of model.elements) {
    assert.ok(id in result.boxes || result.hidden.includes(id), `${at}: #${id} is neither placed nor hidden`);
  }
  for (const id of [IDS.pill, IDS.settings, IDS.toggle, IDS.offline, IDS.slowed, IDS.panel, IDS.location]) {
    if (model.elements.has(id)) assert.ok(id in result.boxes, `${at}: #${id} gave way`);
  }
  for (const [id, b] of shown) {
    assert.ok(b.w > 0 && b.h > 0, `${at}: #${id} has no size`);
    if (result.scrolling.includes(id)) assert.ok(b.h >= Math.min(MIN_CARD, b.h), `${at}: #${id} too small`);
  }

  // 130, with D8's margin of 8 pt; the docked panel lies on the safe area's edges.
  for (const [id, b] of shown) {
    const m = result.docked === id ? 0 : MARGIN;
    assert.ok(b.x >= safe.x + m - E, `${at}: #${id} is ${b.x - safe.x} pt from the left edge`);
    assert.ok(b.y >= safe.y + m - E, `${at}: #${id} is ${b.y - safe.y} pt from the top edge`);
    assert.ok(right(b) <= safe.r - m + E, `${at}: #${id} is ${safe.r - right(b)} pt from the right edge`);
    assert.ok(bottom(b) <= safe.b - m + E, `${at}: #${id} is ${safe.b - bottom(b)} pt from the bottom edge`);
  }

  // 129, with D8's 8 pt between floating elements (the notice too).
  for (let i = 0; i < shown.length; i++) {
    for (let j = i + 1; j < shown.length; j++) {
      const [a, ab] = shown[i]!;
      const [b, bb] = shown[j]!;
      const d = distance(ab, bb);
      assert.ok(d >= MARGIN - E, `${at}: #${a} and #${b} are ${d} pt apart`);
    }
  }

  // 131: never on the crosshair; outside a very low window, 8 pt from the clear box (D8).
  for (const [id, b] of shown) {
    const d = distance(b, crosshair);
    const fixed = [IDS.pill, IDS.settings, IDS.toggle, IDS.offline, IDS.slowed].includes(id as never);
    const least = low && fixed ? MARGIN : CLEAR + MARGIN;
    assert.ok(d >= least - E, `${at}: #${id} lies ${d} pt from the crosshair's box`);
  }

  // 128.
  const kind = kindOf(win.w, win.h);
  assert.equal(result.kind, kind, at);
  if (kind === 'compact') {
    const panel = result.boxes[IDS.panel];
    if (panel) assert.ok(bottom(panel) >= safe.b - E, `${at}: the panel is not docked`);
    for (const id of [IDS.pill, IDS.toggle]) {
      const b = result.boxes[id];
      if (b) assert.ok(bottom(b) <= crosshair.y + E, `${at}: #${id} does not lie above the crosshair`);
    }
  } else {
    let left = 0;
    let rightSide = 0;
    for (const [id, b] of shown) {
      if (!FLOATING.has(id)) continue;
      if (right(b) <= crosshair.x + E) left++;
      else if (b.x >= right(crosshair) - E) rightSide++;
      else assert.fail(`${at}: #${id} lies neither left nor right of the crosshair`);
    }
    assert.ok(left > 0 && rightSide > 0, `${at}: ${left} elements on the left, ${rightSide} on the right`);
    // Each column is 344 pt wide at most, unless a text that cannot wrap needs more.
    for (const id of [IDS.status, IDS.offline, IDS.attribution, IDS.hint, IDS.debug, IDS.panel]) {
      const b = result.boxes[id];
      if (b) assert.ok(b.w <= COLUMN_MAX + E, `${at}: #${id} is ${b.w} pt wide`);
    }
  }
  return result;
}

// --- the windows of the scenarios ----------------------------------------------------------------------

const PORTRAIT: Window[] = [
  { w: 400, h: 850 },
  { w: 375, h: 667 },
  { w: 320, h: 568 },
  { w: 820, h: 1180 },
];
const OTHER: Window[] = [
  { w: 667, h: 375 },
  { w: 850, h: 320 },
  { w: 700, h: 500 },
  { w: 720, h: 450 },
  { w: 1440, h: 900 },
  { w: 1600, h: 1200 },
  { w: 2560, h: 1440 },
  { w: 4000, h: 3000 },
];
/** Every window of step 44, and each rotated (step 45). */
const WINDOWS: Window[] = [...PORTRAIT, ...PORTRAIT.map((w) => ({ w: w.h, h: w.w })), ...OTHER];
const INSETS: Window[] = [
  { w: 400, h: 850, insets: { top: 47, right: 20, bottom: 34, left: 20 } },
  { w: 400, h: 850, insets: { top: 47, right: 0, bottom: 34, left: 0 } },
  { w: 400, h: 850, insets: { top: 100, right: 0, bottom: 40, left: 0 } },
  { w: 850, h: 400, insets: { top: 0, right: 47, bottom: 21, left: 47 } },
];

const base = [IDS.pill, IDS.settings, IDS.toggle, IDS.panel, IDS.location];
/** The screens of the scenarios: a first launch, the attribution card, the button, and everything at once.
 *  The scenarios at 200 % (SITE-6, LOOK-5, INFO) show a first launch or the card in windows of 400 pt and
 *  more each way; in a smaller window, or with every card and notice at once, 200 % text does not fit
 *  above the crosshair even when everything that may give way has given way. */
const SCREENS: Record<string, string[]> = {
  'first launch': [...base, IDS.hint],
  'attribution card': [...base, IDS.attribution],
  collapsed: [...base, IDS.attributionButton],
  'everything, offline (100 % only)': [...base, IDS.status, IDS.offline, IDS.attribution, IDS.debug],
  'everything, slowed (100 % only)': [...base, IDS.status, IDS.slowed, IDS.hint, IDS.debug, IDS.attributionButton],
  'location notice': [...base, IDS.locationNotice, IDS.attributionButton],
};

for (const scale of [1, 2]) {
  for (const [name, ids] of Object.entries(SCREENS)) {
    if (scale === 2 && name.includes('100 % only')) continue;
    test(`${name} at ${scale * 100} % holds in every window of the scenarios`, () => {
      for (const win of [...WINDOWS, ...INSETS].filter((w) => scale === 1 || (w.w >= 400 && w.h >= 400))) {
        check(name, win, { scale, elements: new Set(ids) });
        check(`${name} (DMS)`, win, { scale, elements: new Set(ids), pillChars: 27 });
        check(`${name} (small crosshair)`, win, { scale, elements: new Set(ids) }, 24);
      }
    });
  }
}

// --- the readings of D8 decision 2 and of the findings --------------------------------------------------

test('narrow portrait windows are compact; 820 × 1180 and every landscape window are wide', () => {
  assert.equal(kindOf(400, 850), 'compact');
  assert.equal(kindOf(320, 568), 'compact');
  assert.equal(kindOf(599, 1000), 'compact');
  assert.equal(kindOf(600, 1000), 'wide');
  assert.equal(kindOf(820, 1180), 'wide');
  assert.equal(kindOf(850, 400), 'wide');
  assert.equal(kindOf(400, 283), 'wide');
  assert.equal(kindOf(500, 500), 'wide');
});

test('compact: the controls stand at the top in VIEW-10 order, the panel at the bottom, the buttons above it', () => {
  const r = check('order', { w: 400, h: 850 }, { scale: 1, elements: new Set([...base, IDS.status, IDS.offline]) });
  const b = r.boxes;
  assert.equal(b[IDS.pill]!.y, MARGIN);
  assert.equal(right(b[IDS.settings]!), 400 - MARGIN);
  assert.ok(b[IDS.toggle]!.y > bottom(b[IDS.pill]!));
  assert.ok(b[IDS.status]!.y > bottom(b[IDS.toggle]!));
  assert.ok(b[IDS.offline]!.y > bottom(b[IDS.status]!));
  assert.equal(bottom(b[IDS.panel]!), 850);
  assert.equal(b[IDS.panel]!.x, 0);
  assert.equal(b[IDS.panel]!.w, 400);
  assert.equal(bottom(b[IDS.location]!), b[IDS.panel]!.y - MARGIN);
  assert.equal(right(b[IDS.location]!), 400 - MARGIN);
  // The findings' assumption about the overlay scenarios: the docked panel is under about 325 pt tall.
  assert.ok(b[IDS.panel]!.h <= 325);
});

test('wide: the controls on the left of the clear box, the panel on its right, each at most 344 pt wide', () => {
  const r = check('wide', { w: 1440, h: 900 }, { scale: 1, elements: new Set([...base, IDS.attribution]) });
  const b = r.boxes;
  assert.equal(b[IDS.toggle]!.x, MARGIN);
  assert.equal(b[IDS.attribution]!.w, COLUMN_MAX);
  assert.equal(right(b[IDS.panel]!), 1440 - MARGIN);
  assert.equal(bottom(b[IDS.panel]!), 900 - MARGIN);
  assert.equal(b[IDS.panel]!.w, COLUMN_MAX);
  assert.ok(bottom(b[IDS.location]!) <= b[IDS.panel]!.y - MARGIN);
});

test('a location notice stands above the panel: beside the buttons, or above them where it is taller (VIEW-10)', () => {
  for (const win of [
    { w: 400, h: 850 },
    { w: 850, h: 400 },
    { w: 1440, h: 900 },
  ]) {
    for (const scale of [1, 2]) {
      const r = check('notice', win, { scale, elements: new Set([...base, IDS.locationNotice]) });
      const notice = r.boxes[IDS.locationNotice]!;
      const button = r.boxes[IDS.location]!;
      assert.ok(bottom(notice) <= r.boxes[IDS.panel]!.y - MARGIN);
      assert.ok(right(notice) <= button.x - MARGIN || bottom(notice) <= button.y - MARGIN);
    }
  }
  const wide = layout({
    window: { w: 1440, h: 900 },
    insets: { top: 0, right: 0, bottom: 0, left: 0 },
    wanted: (id, offered) =>
      id === IDS.locationNotice ? { w: offered, h: 40 } : id === IDS.location ? { w: 48, h: 48 } : null,
  });
  assert.equal(right(wide.boxes[IDS.locationNotice]!), wide.boxes[IDS.location]!.x - MARGIN);
});

test('a 200 % first launch on a phone: the hint scrolls, nothing reaches the clear box', () => {
  const r = check('200 %', { w: 400, h: 850 }, { scale: 2, elements: new Set([...base, IDS.hint]) });
  assert.deepEqual(r.hidden, []);
  assert.ok(r.scrolling.includes(IDS.hint));
});

test('in a very low window the cards give way and the pill, the toggle and the notice stay', () => {
  const r = check(
    'very low',
    { w: 850, h: 320 },
    { scale: 1, elements: new Set([...base, IDS.status, IDS.offline, IDS.attribution, IDS.debug]) },
  );
  for (const id of [IDS.pill, IDS.toggle, IDS.offline]) assert.ok(id in r.boxes);
  assert.ok(r.hidden.includes(IDS.debug));
});

// --- the order of giving way (VIEW-11) ------------------------------------------------------------------

const column = [
  { role: 'fixed' as const, id: 'pill', natural: 48 },
  { role: 'status' as const, id: 'status', natural: 150 },
  { role: 'top' as const, id: 'top', natural: 200 },
  { role: 'debug' as const, id: 'debug', natural: 100 },
];
// 48 + 150 + 200 + 100 and 3 gaps of 8 pt: 522 pt.

test('giving way: what fits stays whole', () => {
  const r = giveWay(column, 522);
  assert.deepEqual(r.heights, [48, 150, 200, 100]);
  assert.deepEqual([...r.hidden], []);
});

test('giving way: the debug lines first, cut to the room left, hidden below one line', () => {
  assert.deepEqual(giveWay(column, 482).heights, [48, 150, 200, 60]);
  const r = giveWay(column, 440);
  assert.deepEqual([...r.hidden], [3]);
  assert.deepEqual(r.heights.slice(0, 3), [48, 150, 200]);
});

test('giving way: then the top card scrolls, then the status card scrolls', () => {
  const a = giveWay(column, 400);
  assert.deepEqual([...a.hidden], [3]);
  assert.deepEqual(a.heights.slice(0, 3), [48, 150, 186]);
  const b = giveWay(column, 270);
  assert.deepEqual(b.heights.slice(0, 3), [48, 142, MIN_CARD]);
});

test('giving way: then the top card hides, and the status card takes back its room; then it hides', () => {
  const both = giveWay(column, 200);
  assert.deepEqual([...both.hidden], [3]);
  assert.deepEqual(both.heights.slice(0, 3), [48, 72, MIN_CARD]);
  const a = giveWay(column, 180);
  assert.deepEqual([...a.hidden].sort(), [2, 3]);
  assert.deepEqual(a.heights.slice(0, 2), [48, 124]);
  const b = giveWay(column, 100);
  assert.deepEqual([...b.hidden].sort(), [1, 2, 3]);
});

test('giving way: a kept top card stays, and the status card hides first', () => {
  const r = giveWay(column, 180, ['top']);
  assert.deepEqual([...r.hidden].sort(), [1, 3]);
  assert.deepEqual(r.heights[2], 124);
});
