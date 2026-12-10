/** The patch of pixels that step 235 compares around the position dot (48 pt radius). */
import type { Box } from './dom';

export const DOT_PATCH_RADIUS = 48;

/**
 * The 96 pt box around the dot's centre, or null when no pixel of it lies inside the window: a
 * dot outside the window is "visible" to Playwright but cannot be read, and without a baseline
 * step 235 fails instead of passing (STEPS.md step 235: the dot is shown and its pixels are
 * unchanged). A box that reaches over the window's edge is read as far as it lies inside, both
 * now and later.
 */
export function dotPatchBox(centre: { x: number; y: number }, window: { width: number; height: number }): Box | null {
  const box = {
    x: centre.x - DOT_PATCH_RADIUS,
    y: centre.y - DOT_PATCH_RADIUS,
    width: 2 * DOT_PATCH_RADIUS,
    height: 2 * DOT_PATCH_RADIUS,
  };
  const [x0, y0] = [Math.max(0, Math.floor(box.x)), Math.max(0, Math.floor(box.y))];
  const [x1, y1] = [
    Math.min(window.width, Math.ceil(box.x + box.width)),
    Math.min(window.height, Math.ceil(box.y + box.height)),
  ];
  return x1 > x0 && y1 > y0 ? box : null;
}
