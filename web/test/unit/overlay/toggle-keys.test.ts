/**
 * Review B14 (UI-46, UI-38, WEB-11; architecture D69): the overlay toggle is a radio group whose
 * arrow keys move to the other segment, round, and select it.
 */
import { describe, expect, it } from 'vitest';
import { arrowTarget } from '../../../src/ui/overlay/OverlayControls';

describe('the arrow keys of the overlay toggle', () => {
  it('move to the next or previous segment, round', () => {
    expect(arrowTarget('ArrowRight', 0, 2)).toBe(1);
    expect(arrowTarget('ArrowDown', 1, 2)).toBe(0);
    expect(arrowTarget('ArrowLeft', 0, 2)).toBe(1);
    expect(arrowTarget('ArrowUp', 1, 2)).toBe(0);
  });

  it('leave every other key to the browser', () => {
    for (const key of ['Tab', 'Enter', ' ', 'Home', 'a']) expect(arrowTarget(key, 0, 2)).toBeNull();
  });
});
