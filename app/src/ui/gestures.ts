import { cameraShowing, type Offset, type Position, positionAt } from '../core/map';
import { camera, informationOpen, tapWaits } from '../state/view';
import { isOfBrowser } from './keys';
import { glide, jumpTo, panBy, stop, zoomBy } from './motion';

/** How far a finger or the mouse may stray and still tap, in pt. */
const TAP_SLOP = { touch: 8, pen: 8, mouse: 3 };
const TAP_MS = 500;
/** A second tap within this time and distance makes a double tap. */
const DOUBLE_TAP_MS = 300;
const DOUBLE_TAP_PT = 40;

/** A drag that ends within this time of its last move glides on. */
const RELEASE_MS = 50;
const VELOCITY_MS = 100;

/** Levels per pt of the wheel: a notch of 100 to 120 pt gives about half a level (SITE-4). */
const WHEEL_LEVELS_PER_PT = 1 / 240;
/** A pinch on a trackpad arrives as a wheel with Ctrl, in much smaller steps. */
const TRACKPAD_PINCH_LEVELS_PER_PT = 1 / 70;
const WHEEL_LINE_PT = 40;
/** Steps smaller than this come from a trackpad and follow the fingers without a motion of their own. */
const NOTCH_PT = 40;

interface Finger {
  offset: Offset;
  readonly down: Offset;
  readonly since: number;
}

/** Drag, pinch, tap, double tap, wheel and keys on the map (VIEW-6, SITE-4). */
export function listen(map: HTMLElement, crosshair: () => Offset): void {
  const fingers = new Map<number, Finger>();
  /** What the fingers hold: this position stays between them, and their distance sets the zoom. */
  let held: { position: Position; spread: number; zoom: number } | null = null;
  /** The view when the first finger went down. */
  let before = camera.peek();
  let moved = false;
  let trail: { offset: Offset; time: number }[] = [];
  let firstTap: { offset: Offset; timer: number } | null = null;

  const offsetOf = (event: MouseEvent): Offset => {
    const box = map.getBoundingClientRect();
    const { x, y } = crosshair();
    return { x: event.clientX - box.left - x, y: event.clientY - box.top - y };
  };

  /** The middle of the first two fingers and the distance between them; one finger has none. */
  const grip = () => {
    const [a, b] = [...fingers.values()].map((finger) => finger.offset);
    if (!a) return null;
    if (!b) return { middle: a, spread: 0 };
    return {
      middle: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
      spread: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
    };
  };

  const hold = () => {
    const now = grip();
    trail = [];
    held = now && {
      position: positionAt(camera.peek(), now.middle),
      spread: now.spread,
      zoom: camera.peek().zoom,
    };
  };

  const holdFirstTap = () => {
    if (firstTap) clearTimeout(firstTap.timer);
    tapWaits.value = false;
  };
  const forgetFirstTap = () => {
    holdFirstTap();
    firstTap = null;
  };

  const tap = (offset: Offset) => {
    if (firstTap && distance(firstTap.offset, offset) <= DOUBLE_TAP_PT) {
      const { offset: first } = firstTap;
      forgetFirstTap();
      zoomBy(1, first);
      return;
    }
    forgetFirstTap();
    // A tap that closes the card does nothing else (VIEW-13).
    tapWaits.value = !informationOpen.peek();
    informationOpen.value = false;
    const timer = window.setTimeout(() => {
      const moves = tapWaits.peek();
      forgetFirstTap();
      if (moves) panBy(offset);
    }, DOUBLE_TAP_MS);
    firstTap = { offset, timer };
  };

  map.addEventListener('pointerdown', (event) => {
    // On a Mac, a click with Ctrl opens the browser's menu, and the button is never seen to go up.
    if (event.button !== 0 || event.ctrlKey) return;
    // A finger stays with the element where it went down; the mouse does so only when captured.
    if (event.pointerType === 'mouse') map.setPointerCapture(event.pointerId);
    stop();
    // The first tap waits for the second one while the finger is down again.
    holdFirstTap();
    const offset = offsetOf(event);
    moved = fingers.size > 0;
    if (moved) forgetFirstTap();
    else before = camera.peek();
    fingers.set(event.pointerId, { offset, down: offset, since: event.timeStamp });
    hold();
  });

  map.addEventListener('pointermove', (event) => {
    const finger = fingers.get(event.pointerId);
    if (!finger || !held) return;
    finger.offset = offsetOf(event);
    if (!moved) {
      const slop = TAP_SLOP[event.pointerType as keyof typeof TAP_SLOP] ?? TAP_SLOP.touch;
      if (distance(finger.offset, finger.down) <= slop) return;
      moved = true;
      forgetFirstTap();
    }
    const now = grip();
    if (!now) return;
    const levels = held.spread > 0 ? Math.log2(now.spread / held.spread) : 0;
    jumpTo(cameraShowing(held.position, now.middle, held.zoom + levels));
    trail = trail.filter(({ time }) => event.timeStamp - time <= VELOCITY_MS);
    trail.push({ offset: now.middle, time: event.timeStamp });
  });

  const lift = (event: PointerEvent) => {
    const finger = fingers.get(event.pointerId);
    if (!finger) return;
    fingers.delete(event.pointerId);
    if (fingers.size > 0) {
      hold();
      return;
    }
    held = null;
    if (event.type === 'pointercancel') {
      // The system took the gesture for itself, such as a swipe that leaves the app: it was not for the map.
      forgetFirstTap();
      jumpTo(before);
    } else if (moved) {
      const velocity = velocityOf(trail, event.timeStamp);
      if (velocity) glide(velocity);
    } else if (event.timeStamp - finger.since <= TAP_MS) {
      tap(finger.down);
    } else {
      forgetFirstTap();
    }
  };
  map.addEventListener('pointerup', lift);
  map.addEventListener('pointercancel', lift);

  map.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault();
      const pt = event.deltaY * (event.deltaMode === WheelEvent.DOM_DELTA_LINE ? WHEEL_LINE_PT : 1);
      const perPt = event.ctrlKey ? TRACKPAD_PINCH_LEVELS_PER_PT : WHEEL_LEVELS_PER_PT;
      const levels = Math.min(1, Math.max(-1, -pt * perPt));
      const offset = offsetOf(event);
      if (Math.abs(pt) >= NOTCH_PT) {
        zoomBy(levels, offset);
      } else {
        const now = camera.peek();
        jumpTo(cameraShowing(positionAt(now, offset), offset, now.zoom + levels));
      }
    },
    { passive: false },
  );

  map.addEventListener('keydown', (event) => {
    if (isOfBrowser(event)) return;
    const quarter = { x: map.clientWidth / 4, y: map.clientHeight / 4 };
    const actions: Record<string, () => void> = {
      ArrowLeft: () => panBy({ x: -quarter.x, y: 0 }),
      ArrowRight: () => panBy({ x: quarter.x, y: 0 }),
      ArrowUp: () => panBy({ x: 0, y: -quarter.y }),
      ArrowDown: () => panBy({ x: 0, y: quarter.y }),
      '+': () => zoomBy(1),
      '-': () => zoomBy(-1),
    };
    const action = actions[event.key];
    if (!action) return;
    event.preventDefault();
    action();
  });
}

const distance = (a: Offset, b: Offset) => Math.hypot(a.x - b.x, a.y - b.y);

/** The speed at the end of a drag in pt per ms, or nothing when the finger rested before it lifted. */
function velocityOf(trail: { offset: Offset; time: number }[], now: number): Offset | null {
  const first = trail[0];
  const last = trail.at(-1);
  if (!first || !last || now - last.time > RELEASE_MS || last.time === first.time) return null;
  const ms = last.time - first.time;
  return { x: (last.offset.x - first.offset.x) / ms, y: (last.offset.y - first.offset.y) / ms };
}
