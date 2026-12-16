// The time tape's gestures (openspec/STEPS.md 6.8, 3.5, 5.3; D5.5, INFO-5): steps 74 to 78.
// Package 09.
//
// The tape as the harness reads it (the head of `tests/harness/gestures.ts`): the box of
// `#time-tape-strip` spans the selected day linearly, `#time-tape` clips it to the visible span,
// the needle is the centre of `#time-tape-needle`; the steps are the readable state `steps` and
// the time under the needle `needle-time` (10.3). Every gesture acts at the height of the strip's
// middle. Drags and taps run as the map's do: touch by CDP (a tap in every engine), the mouse
// after step 47.

import {
  FLING_MOVE_PT,
  type ScreenPoint,
  SHORT_DRAG_PT,
  TAPE_MARGIN_PT,
  type TapeState,
  tapeDragStart,
  tapeInstant,
  tapeX,
} from '../harness/gestures.ts';
import { alternatives, arg, num, time } from '../harness/params.ts';
import { defineStep } from '../harness/registry.ts';
import type { World } from '../harness/world.ts';

const zoneOf = (world: World): string => world.device.appZone ?? world.device.zone;
const isoOf = (t: number): string => new Date(t).toISOString().replace('.000Z', 'Z');

/** A drag on the tape by `amount` pt to the left (right where negative): where it starts and ends. */
function tapeDrag(state: TapeState, amount: number): { from: ScreenPoint; to: ScreenPoint } {
  const x = tapeDragStart(state.needleX, amount, state.visible, state.tape);
  return { from: { x, y: state.y }, to: { x: x - amount, y: state.y } };
}

/** The path of a drag that the definitions plan on the tape: one shorter than SHORT_DRAG_PT goes that far first
 *  and comes back, so that a slop of the app cannot swallow it. */
function tapePath(from: ScreenPoint, to: ScreenPoint): ScreenPoint[] {
  const amount = from.x - to.x;
  if (amount === 0 || Math.abs(amount) >= SHORT_DRAG_PT) return [from, to];
  return [from, { x: from.x - Math.sign(amount) * SHORT_DRAG_PT, y: from.y }, to];
}

// 74: the user drags the time tape {n} pt left/right
// One drag on the tape, as near as the visible strip allows to centred on the needle: it lies wholly within
// the visible strip where it fits; a longer one lies wholly within the tape's box in the window (near the day's
// first or last step the strip leaves part of the tape empty), and one longer than that starts at the strip's
// edge and must end inside the window. Released at the instant of its last move: without a fling.
defineStep(74, async (world, call) => {
  const n = num(arg(call, 'n'));
  const amount = alternatives(call)[0] === 'left' ? n : -n;
  const state = await world.gestures.tape();
  const { from, to } = tapeDrag(state, amount);
  await world.gestures.drag([from, to]);
});

/** Step 75: at most this many drags, and corrections of the last drag while the finger is down. */
const TAPE_DRAGS = 20;
const TAPE_CORRECTIONS = 8;

// 75: the user drags the time tape until the needle is at {time}
// The time is of the selected day (the date of its first step in the app's zone); the needle reaches only the
// first to the last step's start (INFO-5), so a time after the last step fails. Each drag lies within the
// visible strip and is planned from the needle's time and the strip's scale; a drag that cannot reach the
// time is released (without a fling) and the next one starts from where the needle then is. The last drag is
// corrected while the finger is down, by fractions of a pt, until `needle-time` is the time to the second,
// at most 8 times; then the finger lifts at the instant of its last move. Between the drags and the
// corrections the definition waits until the app is idle and reads the tape again: the row asks for as many
// drags as needed. Zero drags where the needle is at the time already.
defineStep(75, async (world, call) => {
  const gestures = world.gestures;
  let state = await gestures.tape();
  const target = tapeInstant(state, time(arg(call, 'time')), zoneOf(world));
  const last = state.starts[state.starts.length - 1]!;
  if (target > last) {
    throw new Error(
      `the needle stops at the day's last step, ${isoOf(last)}: it cannot reach ${isoOf(target)} (INFO-5)`,
    );
  }
  for (let drag = 1; drag <= TAPE_DRAGS; drag++) {
    if (drag > 1) {
      await world.idle();
      state = await gestures.tape();
    }
    const need = (target - state.needleTime) * state.scale;
    if (need === 0) return;
    const room = state.visible.right - state.visible.left - 2 * TAPE_MARGIN_PT;
    const amount = Math.max(-room, Math.min(room, need));
    const { from, to } = tapeDrag(state, amount);
    const path = tapePath(from, to);
    if (Math.abs(need) > room) {
      await gestures.drag(path);
      continue;
    }
    await gestures.drag(path, { release: false, on: 'tape' });
    for (let fix = 0; ; fix++) {
      await world.idle();
      const now = await gestures.tape();
      if (now.needleTime === target) {
        await gestures.lift();
        return;
      }
      if (fix >= TAPE_CORRECTIONS) {
        await gestures.lift();
        throw new Error(
          `the needle reads ${isoOf(now.needleTime)} after ${fix} corrections of the drag, not ${isoOf(target)}`,
        );
      }
      const dx = -(target - now.needleTime) * now.scale;
      const x = (gestures.held?.at.x ?? 0) + dx;
      if (x < 0 || x > now.window.width) {
        await gestures.lift();
        throw new Error(
          `the needle reads ${isoOf(now.needleTime)}, not ${isoOf(target)}, and the drag that would bring it there leaves the window`,
        );
      }
      await gestures.moveHeld(dx, 0);
    }
  }
  state = await gestures.tape();
  throw new Error(`after ${TAPE_DRAGS} drags the needle reads ${isoOf(state.needleTime)}, not ${isoOf(target)}`);
});

// 76: the user starts dragging the time tape
// The finger touches down on the needle, at the strip's middle, and moves 10 pt to the left; it stays down.
defineStep(76, async (world) => {
  const state = await world.gestures.tape();
  const at = { x: state.needleX, y: state.y };
  await world.gestures.drag([at, { x: at.x - 10, y: at.y }], { release: false, on: 'tape' });
});

/** Step 77: the length of a fling. */
const FLING_PT = 5 * FLING_MOVE_PT;

// 77: the user flings the time tape left/right
// 100 pt centred on the needle where the visible strip allows; its last four moves of 20 pt come 5 ms of S
// apart (4000 pt/s at the release), so S stands 20 ms later before the settle second (see the harness).
defineStep(77, async (world, call) => {
  const amount = alternatives(call)[0] === 'left' ? FLING_PT : -FLING_PT;
  const state = await world.gestures.tape();
  const { from, to } = tapeDrag(state, amount);
  await world.gestures.fling(from, to);
});

// 78: the user taps the time tape at {time}
// Where the strip draws that instant of the selected day (not the middle of its step, which the point of 3.5
// names), at the strip's middle; it fails when that place is not within the visible span.
defineStep(78, async (world, call) => {
  const state = await world.gestures.tape();
  const t = tapeInstant(state, time(arg(call, 'time')), zoneOf(world));
  const x = tapeX(state, t);
  if (x < state.visible.left || x > state.visible.right) {
    throw new Error(
      `${arg(call, 'time')} is drawn at x ${x.toFixed(1)} pt, outside the visible span of the strip (${state.visible.left.toFixed(1)} to ${state.visible.right.toFixed(1)} pt)`,
    );
  }
  await world.gestures.tap({ x, y: state.y });
});
