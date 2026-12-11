/**
 * Gesture recognition (MAP-1, MAP-4, MAP-8, ABOUT-1): drags, flings, pinches, taps and double taps
 * from pointer events, with double taps decided on S (taps of one test step are simultaneous on S).
 */
import { describe, expect, it } from 'vitest';
import type { GestureTarget, PointerInput } from '../../../src/ui/map/gestures';
import { DOUBLE_TAP_MS, GestureRecognizer } from '../../../src/ui/map/gestures';
import { simTime } from '../helpers';

type Call = [string, ...number[]] | [string, { vx: number; vy: number } | null];

function setup() {
  const t = simTime();
  const calls: Call[] = [];
  const target: GestureTarget = {
    pointerDown: () => calls.push(['pointerDown']),
    begin: () => calls.push(['begin']),
    pan: (dx, dy) => calls.push(['pan', dx, dy]),
    zoomBy: (levels, x, y) => calls.push(['zoomBy', levels, x, y]),
    end: (fling) => calls.push(['end', fling]),
    tap: (x, y) => calls.push(['tap', x, y]),
    doubleTap: (x, y) => calls.push(['doubleTap', x, y]),
    tapped: () => calls.push(['tapped']),
  };
  const g = new GestureRecognizer(t.clock, target);
  const p = (id: number, x: number, y: number, t = 0, button = 0): PointerInput => ({ id, x, y, t, button });
  const names = () => calls.map((c) => c[0]);
  return { ...t, g, calls, p, names };
}

describe('taps', () => {
  it('centres at a single tap once the double-tap time of S has passed', async () => {
    const { g, p, calls, names, advance } = setup();
    g.down(p(1, 100, 200));
    g.up(p(1, 102, 201, 50));
    expect(names()).toEqual(['pointerDown', 'tapped']);
    await advance(DOUBLE_TAP_MS - 1);
    expect(names()).not.toContain('tap');
    await advance(1);
    expect(calls.at(-1)).toEqual(['tap', 100, 200]);
  });

  it('zooms at a double tap without centring, at the same S', async () => {
    const { g, p, names, calls, advance } = setup();
    g.down(p(1, 100, 200, 0));
    g.up(p(1, 100, 200, 30));
    g.down(p(1, 110, 205, 90));
    g.up(p(1, 110, 205, 120));
    expect(calls.at(-1)).toEqual(['doubleTap', 100, 200]);
    await advance(1000);
    expect(names()).not.toContain('tap');
  });

  it('takes two taps far apart as two taps', async () => {
    const { g, p, calls, advance } = setup();
    g.down(p(1, 100, 200));
    g.up(p(1, 100, 200));
    g.down(p(1, 300, 200));
    g.up(p(1, 300, 200));
    await advance(DOUBLE_TAP_MS);
    expect(calls.filter((c) => c[0] === 'tap')).toEqual([['tap', 300, 200]]);
  });

  it('ignores buttons other than the primary one', () => {
    const { g, p, calls } = setup();
    g.down(p(1, 100, 200, 0, 2));
    g.move(p(1, 200, 200, 50, 2));
    g.up(p(1, 200, 200, 300, 2));
    expect(calls).toEqual([]);
  });
});

describe('drags and flings', () => {
  it('pans by the whole way from the down point once past the slop, and ends without a fling after holding still', () => {
    const { g, p, calls } = setup();
    g.down(p(1, 100, 100, 0));
    g.move(p(1, 103, 100, 8));
    expect(calls.map((c) => c[0])).toEqual(['pointerDown']);
    g.move(p(1, 110, 100, 16));
    g.move(p(1, 150, 120, 24));
    g.up(p(1, 150, 120, 200));
    expect(calls.slice(1)).toEqual([['begin'], ['pan', 10, 0], ['pan', 40, 20], ['end', null]]);
  });

  it('flings with the release speed of fast moves', () => {
    const { g, p, calls } = setup();
    g.down(p(1, 0, 0, 0));
    for (let i = 1; i <= 6; i++) g.move(p(1, 40 * i, 0, 8 * i));
    g.up(p(1, 240, 0, 50));
    const end = calls.at(-1) as ['end', { vx: number; vy: number } | null];
    expect(end[0]).toBe('end');
    expect(end[1]).not.toBeNull();
    expect(end[1]!.vx).toBeGreaterThan(2000);
    expect(Math.abs(end[1]!.vy)).toBeLessThan(1);
  });

  it('counts the release position as the last move', () => {
    const { g, p, calls } = setup();
    g.down(p(1, 0, 0, 0));
    g.up(p(1, 50, 0, 200));
    expect(calls.slice(1)).toEqual([['begin'], ['pan', 50, 0], ['end', null]]);
  });
});

describe('pinches', () => {
  it('zooms by log2 of the distance ratio about the midpoint and does not fling', () => {
    const { g, p, calls } = setup();
    g.down(p(1, 200, 300, 0));
    g.down(p(2, 200, 500, 0));
    g.move(p(1, 200, 200, 16));
    g.move(p(2, 200, 600, 16));
    const zoom = calls.filter((c) => c[0] === 'zoomBy').reduce((sum, c) => sum + (c[1] as number), 0);
    expect(zoom).toBeCloseTo(1, 9);
    g.up(p(1, 200, 200, 300));
    g.up(p(2, 200, 600, 300));
    expect(calls.at(-1)).toEqual(['end', null]);
    expect(calls.filter((c) => c[0] === 'tap' || c[0] === 'tapped')).toEqual([]);
  });

  it('neither rotates nor tilts: a rotation keeps the distance and zooms nothing (MAP-4)', () => {
    const { g, p, calls } = setup();
    g.down(p(1, 100, 400, 0));
    g.down(p(2, 300, 400, 0));
    // A quarter turn about (200, 400).
    for (let i = 1; i <= 10; i++) {
      const a = (Math.PI / 2) * (i / 10);
      g.move(p(1, 200 - 100 * Math.cos(a), 400 - 100 * Math.sin(a), i * 16));
      g.move(p(2, 200 + 100 * Math.cos(a), 400 + 100 * Math.sin(a), i * 16));
    }
    const zoom = calls.filter((c) => c[0] === 'zoomBy').reduce((sum, c) => sum + (c[1] as number), 0);
    expect(zoom).toBeCloseTo(0, 9);
  });
});
