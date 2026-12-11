/**
 * The position dot and its accuracy circle (LOC-11, UI-11, UI-34, UI-54), marks of the map drawn
 * between the overlay and the crosshair (architecture section 3): the circle's radius is the
 * position's reported accuracy on the ground at the current zoom; the dot is a Here disc in a Paper
 * ring, both in Stale for an old position. The dot shows no direction (LOC-11). Neither is announced
 * (UI-46: the marks are hidden from screen readers). A dot outside the window is still placed at its
 * position, out of view (STEPS.md step 100: shown, though not in view).
 *
 * The circle is an SVG circle in a layer the size of the map, which clips it: at zoom 17 a coarse
 * accuracy is tens of thousands of pt wide, beyond what a browser draws as one element of its own
 * (architecture §11 D37). Its 1 pt outline lies inside the radius, as a box's border does.
 */
import { metresPerPt, offsetFromCentre } from '../../app/camera';
import { useApp } from '../context';
import './location.css';

/** The dot's diameter with its ring, pt. */
export const DOT_SIZE_PT = 20;
/** The accuracy circle's outline, pt (D37). */
const OUTLINE_PT = 1;

export function PositionMarks() {
  const { location, camera } = useApp();
  const fix = location.fix.value;
  if (fix === null) return null;
  const view = camera.value;
  const { x, y } = offsetFromCentre(view, fix);
  const r = fix.accuracyM / metresPerPt(view.zoom, fix.lat);
  const fresh = fix.fresh ? 'fresh' : 'old';
  const half = DOT_SIZE_PT / 2;
  return (
    <>
      {r > 0 && (
        <svg class="position-accuracy-layer">
          {/* The inner viewport's origin is the map's centre; the outer one clips. */}
          <svg x="50%" y="50%" overflow="visible">
            <circle
              class="position-accuracy"
              data-testid="position-accuracy"
              data-fresh={fresh}
              cx={x}
              cy={y}
              r={Math.max(r - OUTLINE_PT / 2, 0)}
              stroke-width={OUTLINE_PT}
            />
          </svg>
        </svg>
      )}
      <div
        class="position-dot"
        data-testid="position-dot"
        data-fresh={fresh}
        data-lat={String(fix.lat)}
        data-lon={String(fix.lon)}
        style={{ transform: `translate(${x - half}px, ${y - half}px)` }}
      />
    </>
  );
}
