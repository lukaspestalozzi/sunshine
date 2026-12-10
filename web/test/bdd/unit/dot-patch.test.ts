/** The position dot's patch (support/dot-patch.ts, step 235). */
import { describe, expect, test } from 'vitest';
import { dotPatchBox } from '../support/dot-patch';

const win = { width: 400, height: 850 };

describe('step 235: the patch around the position dot', () => {
  test('a dot in the window has its 96 pt box', () => {
    expect(dotPatchBox({ x: 200, y: 400 }, win)).toEqual({ x: 152, y: 352, width: 96, height: 96 });
  });
  test('a dot at the edge is read as far as it lies inside the window', () => {
    expect(dotPatchBox({ x: 5, y: 840 }, win)).not.toBeNull();
  });
  test('a dot outside the window, its box too, has no patch', () => {
    expect(dotPatchBox({ x: 200, y: 1200 }, win)).toBeNull();
    expect(dotPatchBox({ x: -100, y: 400 }, win)).toBeNull();
    expect(dotPatchBox({ x: 449, y: 400 }, win)).toBeNull();
  });
});
