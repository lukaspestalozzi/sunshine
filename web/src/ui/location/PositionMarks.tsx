/**
 * The position dot and its accuracy circle (LOC-11, UI-11, UI-34, UI-54), marks of the map drawn
 * between the overlay and the crosshair (architecture section 3): the circle's radius is the
 * position's reported accuracy on the ground at the current zoom; the dot is a Here disc in a Paper
 * ring, both in Stale for an old position. The dot shows no direction (LOC-11). Neither is announced
 * (UI-46: the marks are hidden from screen readers). A dot outside the window is still placed at its
 * position, out of view (STEPS.md step 100: shown, though not in view).
 */
import { metresPerPt, offsetFromCentre } from '../../app/camera';
import { useApp } from '../context';
import './location.css';

/** The dot's diameter with its ring, pt. */
export const DOT_SIZE_PT = 20;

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
        <div
          class="position-accuracy"
          data-testid="position-accuracy"
          data-fresh={fresh}
          style={{ width: `${2 * r}px`, height: `${2 * r}px`, transform: `translate(${x - r}px, ${y - r}px)` }}
        />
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
