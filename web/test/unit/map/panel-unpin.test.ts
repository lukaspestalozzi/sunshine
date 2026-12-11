/**
 * Review B6 (UI-18, UI-14, UI-47; architecture C2): the panel's date/time row stays pinned whenever
 * it fits in the panel, however little room is left below it, and scrolls with the rest only when
 * the panel is lower than the row.
 */
import { describe, expect, it } from 'vitest';
import { panelUnpinsRow } from '../../../src/ui/layout';

describe('C2: when the date/time row scrolls with the panel', () => {
  it('keeps the row pinned while it fits, also with no room left below it', () => {
    // 400 % zoom at 320 × 256: 64 pt inside the panel, a 48 pt row (UI-18 holds, little to scroll).
    expect(panelUnpinsRow(64, 48)).toBe(false);
    expect(panelUnpinsRow(48, 48)).toBe(false);
    expect(panelUnpinsRow(47.6, 48)).toBe(false);
  });

  it('lets the row scroll when the panel is lower than the row', () => {
    // 400 % zoom at 320 × 200: 24 pt for the panel, a 48 pt row (UI-18 and UI-47 cannot both hold).
    expect(panelUnpinsRow(24, 48)).toBe(true);
    expect(panelUnpinsRow(47.4, 48)).toBe(true);
    expect(panelUnpinsRow(0, 48)).toBe(true);
  });
});
