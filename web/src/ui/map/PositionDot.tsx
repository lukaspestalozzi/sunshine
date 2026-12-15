// The position dot and its accuracy circle (POS-4; D4.11).
//
// - There is no dot before the first position and none while access is missing (the controller's `fix`).
// - The dot is a disc of Here while the position is fresh, of Stale once it is old (LOOK-1), with a Paper
//   edge so that it shows on every map colour; its centre is the position on the map. There is no heading.
// - The accuracy circle is a translucent disc of the same colour, centred on the position, whose radius is
//   the reported accuracy in metres at the map's scale there (EARTH-4); none without an accuracy.
// - Both follow the camera every frame; they take no input: a tap on them is a tap on the map. Only what
//   lies in the view is drawn: the dot while its centre is in the view, the circle while it reaches it.

import type { JSX } from 'preact';
import { metresPerPt } from '../../core/earth.ts';
import { testStates, useApp } from '../look/context.ts';

/** The dot's diameter in pt, its Paper edge included. */
export const DOT_PT = 18;
/** The width of its Paper edge in pt. */
export const DOT_EDGE_PT = 3;
/** The opacity of the accuracy circle: the map shows through it (POS-4 "translucent"). */
export const CIRCLE_OPACITY = 0.18;

/** The radius of the accuracy circle in pt: metres on the ground at the position's latitude and the zoom. */
export function accuracyRadiusPt(accuracyM: number | null, lat: number, zoom: number): number {
  if (accuracyM === null || !(accuracyM > 0)) return 0;
  return accuracyM / metresPerPt(lat, zoom);
}

/** There is no dot before the first position (POS-4). */
export function PositionDot(): JSX.Element | null {
  const { camera, location } = useApp();
  const fix = location.fix.value;
  const c = camera.camera.value;
  // The view's size places the camera's centre: read so that a change of the window moves the dot.
  const view = camera.viewSize.value;
  const states = testStates({ age: fix === null ? null : fix.fresh ? 'fresh' : 'old' });
  if (fix === null) return null;
  const at = camera.latLonToScreen(fix.position);
  const colour = fix.fresh ? 'var(--c-here)' : 'var(--c-stale)';
  const r = accuracyRadiusPt(fix.accuracyM, fix.position.lat, c.zoom);
  const half = DOT_PT / 2;
  // Only what lies in the view is drawn: the dot where its centre is in it, the circle where it reaches it.
  const dotShown = at.x >= 0 && at.y >= 0 && at.x <= view.widthPt && at.y <= view.heightPt;
  const circleShown = r > 0 && at.x + r >= 0 && at.y + r >= 0 && at.x - r <= view.widthPt && at.y - r <= view.heightPt;
  return (
    <>
      {circleShown && (
        <div
          data-testid="position-accuracy"
          aria-hidden="true"
          style={{
            position: 'absolute',
            left: `${at.x - r}px`,
            top: `${at.y - r}px`,
            width: `${2 * r}px`,
            height: `${2 * r}px`,
            borderRadius: '50%',
            background: colour,
            opacity: CIRCLE_OPACITY,
            pointerEvents: 'none',
          }}
        />
      )}
      {dotShown && (
        <div
          data-testid="position-dot"
          aria-hidden="true"
          {...states}
          style={{
            position: 'absolute',
            left: `${at.x - half}px`,
            top: `${at.y - half}px`,
            width: `${DOT_PT}px`,
            height: `${DOT_PT}px`,
            boxSizing: 'border-box',
            borderRadius: '50%',
            border: `${DOT_EDGE_PT}px solid var(--c-paper)`,
            background: colour,
            pointerEvents: 'none',
          }}
        />
      )}
    </>
  );
}
