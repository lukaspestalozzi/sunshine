/** The bounds-marker lookup of the page helpers (support/dom.ts, BOUNDS_MARKER in src/e2e/test-api.ts):
 *  the element itself when it carries the marker, else a marked descendant that belongs to it, else
 *  its own border box. Tested with small stand-ins for DOM elements. */
import { describe, expect, test, vi } from 'vitest';
import { pageHelpers } from '../support/dom';

interface Fake {
  name: string;
  attrs: string[];
  testid: boolean;
  parent?: Fake;
  kids: Fake[];
  hasAttribute(a: string): boolean;
  querySelectorAll(sel: string): Fake[];
  closest(sel: string): Fake | null;
  getBoundingClientRect(): { x: number; y: number; width: number; height: number };
}

function el(name: string, opts: { marks?: string[]; testid?: boolean; box?: number } = {}, kids: Fake[] = []): Fake {
  const f: Fake = {
    name,
    attrs: opts.marks ?? [],
    testid: opts.testid ?? false,
    kids,
    hasAttribute: (a) => f.attrs.includes(a),
    querySelectorAll: (sel) => {
      const attr = /\[([^\]]+)\]/.exec(sel)![1]!;
      const out: Fake[] = [];
      const walk = (n: Fake): void => {
        for (const k of n.kids) {
          if (k.attrs.includes(attr)) out.push(k);
          walk(k);
        }
      };
      walk(f);
      return out;
    },
    closest: (sel) => {
      expect(sel).toBe('[data-testid]');
      for (let n: Fake | undefined = f; n; n = n.parent) if (n.testid) return n;
      return null;
    },
    getBoundingClientRect: () => ({ x: 0, y: 0, width: opts.box ?? 0, height: opts.box ?? 0 }),
  };
  for (const k of kids) k.parent = f;
  return f;
}

function helpers(): {
  visibleBounds(e: Fake): { width: number };
  touchBox(e: Fake): { width: number };
} {
  vi.stubGlobal('document', {});
  vi.stubGlobal('CSS', { escape: (s: string) => s });
  return pageHelpers() as never;
}

describe('the bounds markers', () => {
  test('an element that carries the marker is measured itself', () => {
    const control = el('control', { marks: ['data-visible-bounds'], testid: true, box: 10 });
    const holder = el('holder', { marks: ['data-visible-bounds'], testid: true, box: 48 }, [control]);
    expect(helpers().visibleBounds(holder).width).toBe(48);
  });
  test('a marked descendant without a test id of its own is measured', () => {
    const circle = el('circle', { marks: ['data-visible-bounds'], box: 40 });
    const button = el('button', { testid: true, box: 48 }, [el('span', {}, [circle])]);
    expect(helpers().visibleBounds(button).width).toBe(40);
  });
  test('a marker inside another test-id element belongs to that element', () => {
    const control = el('control', { marks: ['data-touch-target'], testid: true, box: 48 });
    const panel = el('panel', { testid: true, box: 300 }, [control]);
    expect(helpers().touchBox(panel).width).toBe(300);
    expect(helpers().touchBox(control).width).toBe(48);
  });
  test('without a marker the own border box counts; the two markers are separate', () => {
    const wrapper = el('wrapper', { marks: ['data-touch-target'], testid: true, box: 48 }, [
      el('circle', { marks: ['data-visible-bounds'], box: 40 }),
    ]);
    const h = helpers();
    expect(h.touchBox(wrapper).width).toBe(48);
    expect(h.visibleBounds(wrapper).width).toBe(40);
    expect(h.visibleBounds(el('plain', { testid: true, box: 7 })).width).toBe(7);
  });
});
