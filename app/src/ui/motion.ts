import { between, type Camera, cameraShowing, type Offset, positionAt } from '../core/map';
import { camera } from '../state/view';

/** LOOK-4 allows 300 ms, and the last frame may come late. */
const DURATION_MS = 250;

const CROSSHAIR: Offset = { x: 0, y: 0 };

export const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

let running: { readonly target: Camera; frame: number } | null = null;

/** Where the camera rests when the running motion has ended. */
const destination = () => running?.target ?? camera.peek();

export function stop(): void {
  if (running) cancelAnimationFrame(running.frame);
  running = null;
}

export function jumpTo(target: Camera): void {
  stop();
  camera.value = target;
}

/** Moves to `target`, fast at first and then slower; at once with reduced motion (LOOK-4). */
function travelTo(target: Camera): void {
  if (reducedMotion.matches) {
    jumpTo(target);
    return;
  }
  stop();
  const start = camera.peek();
  const started = performance.now();
  const step = () => {
    const progress = (performance.now() - started) / DURATION_MS;
    if (progress >= 1) {
      jumpTo(target);
      return;
    }
    camera.value = between(start, target, 1 - (1 - progress) ** 3);
    motion.frame = requestAnimationFrame(step);
  };
  const motion = { target, frame: requestAnimationFrame(step) };
  running = motion;
}

/** Brings the position that the map would show at `offset` under the crosshair. */
export function panBy(offset: Offset): void {
  const from = destination();
  travelTo(cameraShowing(positionAt(from, offset), CROSSHAIR, from.zoom));
}

/** Zooms by `levels`; the position at `offset` keeps its place. */
export function zoomBy(levels: number, offset: Offset = CROSSHAIR): void {
  const from = destination();
  travelTo(cameraShowing(positionAt(from, offset), offset, from.zoom + levels));
}

/** Carries a drag on that ended at `velocity`, in pt per ms. */
export function glide(velocity: Offset): void {
  // The motion starts at three times its mean speed: this distance makes that the drag's speed.
  if (!reducedMotion.matches) {
    panBy({ x: (-velocity.x * DURATION_MS) / 3, y: (-velocity.y * DURATION_MS) / 3 });
  }
}
