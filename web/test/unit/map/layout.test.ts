/**
 * The map screen's layout (UI-13, UI-14, UI-17, UI-23) against the reference layout of C.7: the
 * columns, the places of the top column's items, the give-way steps and the panel's room.
 */
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { Flexible, LayoutInput } from '../../../src/ui/layout';
import { computeLayout, layoutKind, mapCoveredBottom } from '../../../src/ui/layout';

const PHONE = { top: 24, bottom: 34, left: 0, right: 0 };
const NONE = { top: 0, bottom: 0, left: 0, right: 0 };
const STATUS: Flexible = { natural: 34, min: 34 };
const CARD: Flexible = { natural: 64, min: 32 };
const HINT: Flexible = { natural: 164, min: 42 };
const PANEL: Flexible = { natural: 276, min: 100 };

function input(over: Partial<LayoutInput>): LayoutInput {
  return {
    w: 360,
    h: 800,
    insets: PHONE,
    row1: 48,
    toggle: 48,
    notice: null,
    status: null,
    card: null,
    debug: null,
    panel: PANEL,
    ...over,
  };
}

const span = (p: { y: number; height: number } | null) => (p === null ? null : [p.y, p.y + p.height]);

describe('UI-13 which layout', () => {
  it('is compact in portrait below 600 pt and when a column would be narrower than 240 pt', () => {
    expect(layoutKind(400, 850, PHONE)).toBe('compact');
    expect(layoutKind(640, 360, { top: 0, bottom: 0, left: 48, right: 0 })).toBe('compact');
    expect(layoutKind(1280, 800, NONE)).toBe('wide');
    expect(layoutKind(560, 400, NONE)).toBe('wide');
    expect(layoutKind(550, 400, NONE)).toBe('compact');
  });
});

describe('UI-14 compact layout (C.7)', () => {
  it('places row 1, the toggle, the status card and the offline notice at 360 × 800', () => {
    const l = computeLayout(input({ status: STATUS, notice: 30 }));
    expect(l.kind).toBe('compact');
    expect([l.row1.x, l.row1.width]).toEqual([8, 344]);
    expect(span(l.row1)).toEqual([32, 80]);
    expect(span(l.toggle)).toEqual([88, 136]);
    expect(span(l.status)).toEqual([144, 178]);
    expect(span(l.notice)).toEqual([186, 216]);
  });

  it('places the attribution card and the first-run hint below the offline notice', () => {
    expect(span(computeLayout(input({ notice: 30, card: CARD })).card)).toEqual([182, 246]);
    expect(span(computeLayout(input({ notice: 30, card: HINT })).card)).toEqual([182, 346]);
    expect(span(computeLayout(input({ card: CARD })).card)).toEqual([144, 208]);
  });

  it('keeps the panel 24 pt below the crosshair and 64 pt below the top column', () => {
    const l = computeLayout(input({ w: 400, h: 850, panel: { natural: 1000, min: 100 } }));
    // 850 − 449: the panel's top is no higher than y 449.
    expect(l.panel.maxHeight).toBe(401);
    expect(l.panel).toMatchObject({ x: 0, width: 400, bottom: 0 });
  });

  it('gives way in a low window: 640 × 360 with a left inset of 48 pt', () => {
    const insets = { top: 0, bottom: 0, left: 48, right: 0 };
    const base = { w: 640, h: 360, insets };
    const notice = computeLayout(input({ ...base, notice: 30, status: STATUS, card: CARD }));
    expect([notice.row1.x, notice.row1.width]).toEqual([56, 576]);
    expect(span(notice.notice)).toEqual([120, 150]);
    expect(notice.status?.shown).toBe(false);
    expect(notice.card?.shown).toBe(false);
    expect(360 - notice.panel.maxHeight).toBe(214);

    const status = computeLayout(input({ ...base, status: STATUS }));
    expect(span(status.status)).toEqual([120, 154]);
    expect(360 - status.panel.maxHeight).toBe(218);

    const card = computeLayout(input({ ...base, card: CARD }));
    expect(span(card.card)).toEqual([120, 156]);
    expect(card.card?.cut).toBe(true);
    expect(360 - card.panel.maxHeight).toBe(220);

    const hint = computeLayout(input({ ...base, card: HINT }));
    expect(hint.card?.shown).toBe(false);
    expect(360 - hint.panel.maxHeight).toBe(204);
  });

  it('cuts the debug box first, then shrinks the top card, then the status card', () => {
    const l = computeLayout(
      input({ status: { natural: 60, min: 34 }, card: { natural: 200, min: 32 }, debug: { natural: 300, min: 22 } }),
    );
    // Room: 136 … 376.
    expect(l.debug?.shown).toBe(false);
    expect(span(l.status)).toEqual([144, 204]);
    expect(span(l.card)).toEqual([212, 376]);
  });

  it('keeps every shown item of the top column within the room above the crosshair', () => {
    const flexible = fc
      .tuple(fc.integer({ min: 20, max: 400 }), fc.integer({ min: 20, max: 60 }))
      .map(([natural, min]) => ({ natural: Math.max(natural, min), min }));
    fc.assert(
      fc.property(
        fc.integer({ min: 320, max: 599 }),
        fc.integer({ min: 600, max: 1000 }),
        fc.option(fc.constant(30)),
        fc.option(flexible),
        fc.option(flexible),
        fc.option(flexible),
        (w, h, notice, status, card, debug) => {
          const l = computeLayout(input({ w, h, notice, status, card, debug }));
          const limit = h / 2 - 24;
          for (const p of [l.status, l.notice, l.card, l.debug]) {
            if (p === null || !p.shown) continue;
            expect(p.y + p.height).toBeLessThanOrEqual(limit + 1e-9);
            expect(p.height).toBeGreaterThan(0);
          }
          expect(h - l.panel.maxHeight).toBeGreaterThanOrEqual(h / 2 + 24);
        },
      ),
    );
  });
});

describe('UI-17 wide layout', () => {
  it('puts row 1 and the panel in the left column and the toggle in the right one', () => {
    const l = computeLayout(input({ w: 1280, h: 800, insets: NONE, status: STATUS }));
    expect(l.kind).toBe('wide');
    expect([l.row1.x, l.row1.width]).toEqual([8, 360]);
    expect([l.toggle.x, l.toggle.width]).toEqual([1280 - 8 - 360, 360]);
    expect(span(l.status)).toEqual([64, 98]);
    expect(l.panel).toMatchObject({ x: 8, width: 360, bottom: 8 });
    // From 8 pt below row 1 (y 56) to 8 pt above the bottom.
    expect(l.panel.maxHeight).toBe(792 - 64);
  });

  it('keeps 40 pt between a column and the window centre when the columns are narrower than 360 pt', () => {
    const l = computeLayout(input({ w: 700, h: 400, insets: NONE }));
    expect(l.kind).toBe('wide');
    expect(l.columns.left.width).toBe(350 - 40);
    expect(l.columns.right.x + l.columns.right.width).toBe(692);
  });
});

describe("WEB-11 the focused map's ring", () => {
  it('runs above the docked panel in the compact layout and along the window in the wide one', () => {
    // 400 × 850, the panel from y 574: the ring's bottom edge is at y 574.
    expect(mapCoveredBottom('compact', 850, 574)).toBe(276);
    // A panel top between pixels: the ring stays wholly above it.
    expect(mapCoveredBottom('compact', 850, 573.6)).toBe(277);
    expect(mapCoveredBottom('wide', 800, 572)).toBe(0);
    expect(mapCoveredBottom('compact', 850, 900)).toBe(0);
  });
});
