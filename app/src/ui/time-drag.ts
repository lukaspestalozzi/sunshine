import type { ReadonlySignal } from '@preact/signals';
import { useRef } from 'preact/hooks';
import type { Day } from '../core/time';
import { selectedTime, selectNearest } from '../state/time';
import type { Picture } from './picture';
import { nameOf, note } from '../trial';

/** A finger that moves farther than this drags. */
const TAP_PT = 8;
/** The sun follows once the finger has moved this far. */
const GRAB_PT = 3;

interface Finger {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly isOnSun: boolean;
  /** From the place that the sun gets to the finger. */
  readonly offset: number;
  /** The time that was selected when the finger went down. */
  readonly before: number;
  moves: boolean;
}

/**
 * Every touch of the ridge, the path and the hours is for the time (INFO-5). A finger on the sun takes it along, one
 * beside it brings it to the finger, by a drag or by a tap.
 */
export function useTimeDrag(day: ReadonlySignal<Day>, picture: Picture) {
  const finger = useRef<Finger | null>(null);
  const select = ({ offset }: Finger, x: number) =>
    selectNearest(day.peek(), picture.span.peek(), picture.instantAt(x - offset));
  const isFinger = (event: PointerEvent) => event.pointerId === finger.current?.id;
  return {
    onPointerDown(event: PointerEvent) {
      // On a Mac, a click with Ctrl opens the browser's menu.
      note(`down:${nameOf(event.target)}@${Math.round(event.clientX)},${Math.round(event.clientY)}#${event.pointerId}${event.isPrimary ? 'P' : 'S'}`);
      if (event.button !== 0 || event.ctrlKey) return note('ignored');
      const { clientX: x, clientY: y, pointerId: id } = event;
      const all = event.currentTarget as Element;
      if (finger.current) {
        note(`stale#${finger.current.id}cap${all.hasPointerCapture(finger.current.id) ? 1 : 0}`);
        finger.current = null;
      }
      all.setPointerCapture(id);
      const isOnSun = (event.target as Element).closest('.sun') !== null;
      const offset = isOnSun ? x - picture.sun.peek().x : all.getBoundingClientRect().left;
      finger.current = { id, x, y, isOnSun, offset, before: selectedTime.peek(), moves: false };
    },
    onPointerMove(event: PointerEvent) {
      note('move');
      const now = finger.current;
      if (!now || !isFinger(event)) return;
      if (!now.moves && Math.abs(event.clientX - now.x) < GRAB_PT) return;
      now.moves = true;
      select(now, event.clientX);
    },
    onPointerUp(event: PointerEvent) {
      note(`up#${event.pointerId}`);
      const now = finger.current;
      if (!now || !isFinger(event)) return;
      finger.current = null;
      if (!now.moves && !now.isOnSun && Math.abs(event.clientY - now.y) <= TAP_PT) select(now, event.clientX);
    },
    onPointerCancel(event: PointerEvent) {
      note(`cancel#${event.pointerId}`);
      const now = finger.current;
      if (!now || !isFinger(event)) return;
      finger.current = null;
      // The system took the gesture for itself, such as the way back at the edge: it was not for the time.
      selectedTime.value = now.before;
    },
    onLostPointerCapture(event: PointerEvent) {
      note(`lost#${event.pointerId}`);
      if (isFinger(event)) finger.current = null;
    },
  };
}
