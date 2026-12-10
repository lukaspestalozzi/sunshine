/**
 * The position dot and its accuracy circle (LOC-11, UI-11, UI-34, UI-54), marks of the map drawn
 * between the overlay and the crosshair (architecture section 3): the circle's radius is the
 * position's reported accuracy on the ground at the current zoom; the dot is a Here disc in a Paper
 * ring, both in Stale for an old position. The dot shows no direction (LOC-11). Neither is announced
 * (UI-46: the marks are hidden from screen readers). A mark that lies wholly outside the map is not
 * drawn, as the map draws nothing beyond its edges.
 */
import { metresPerPt, offsetFromCentre } from '../../app/camera';
import { useApp } from '../context';
import './location.css';

/** The dot's diameter with its ring, pt. */
export const DOT_SIZE_PT = 20;

/** Whether a square of half-side `half` about (x, y) pt from the map's centre meets the map. */
export function meetsMap(x: number, y: number, half: number, size: { width: number; height: number }): boolean {
  return Math.abs(x) - half < size.width / 2 && Math.abs(y) - half < size.height / 2;
}

export function PositionMarks() {
  const { location, camera, map } = useApp();
  const fix = location.fix.value;
  if (fix === null) return null;
  const view = camera.value;
  const size = map.size.value;
  const { x, y } = offsetFromCentre(view, fix);
  const r = fix.accuracyM / metresPerPt(view.zoom, fix.lat);
  const fresh = fix.fresh ? 'fresh' : 'old';
  const half = DOT_SIZE_PT / 2;
  // Before the map has measured itself, every mark counts as on it.
  const measured = size.width > 0 && size.height > 0;
  const circleShown = r > 0 && (!measured || meetsMap(x, y, r, size));
  const dotShown = !measured || meetsMap(x, y, half, size);
  return (
    <>
      {circleShown && (
        <div
          class="position-accuracy"
          data-testid="position-accuracy"
          data-fresh={fresh}
          style={{ width: `${2 * r}px`, height: `${2 * r}px`, transform: `translate(${x - r}px, ${y - r}px)` }}
        />
      )}
      {dotShown && (
        <div
          class="position-dot"
          data-testid="position-dot"
          data-fresh={fresh}
          data-lat={String(fix.lat)}
          data-lon={String(fix.lon)}
          style={{ transform: `translate(${x - half}px, ${y - half}px)` }}
        />
      )}
    </>
  );
}
