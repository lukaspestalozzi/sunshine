/** STEPS.md 6.8 Time tape: steps 74–78. Drags lie on the tape's strip, centred on its middle. */
import { INPUT } from '../../../src/e2e/test-api';
import type { Box } from '../support/dom';
import { when } from '../support/define';
import { GESTURE } from '../support/limits';
import type { TimeValue } from '../support/params';
import type { ScenarioWorld, XY } from '../support/world';

const STRIP = { kind: 'id', id: 'time-tape-strip', raw: '#time-tape-strip' } as const;
const NEEDLE = { kind: 'id', id: 'time-tape-needle', raw: '#time-tape-needle' } as const;

async function stripBox(w: ScenarioWorld): Promise<Box> {
  return w.bounds(STRIP);
}

/** A horizontal drag by `dx` on the strip, placed so that it starts and ends on the strip. */
async function dragTape(w: ScenarioWorld, dx: number): Promise<void> {
  const s = await stripBox(w);
  const y = s.y + s.height / 2;
  const cx = s.x + s.width / 2;
  if (Math.abs(dx) > s.width - 4) throw new Error(`a drag of ${dx} pt does not fit on the strip (${s.width} pt wide)`);
  await w.drag({ x: cx - dx / 2, y }, { x: cx + dx / 2, y });
}

when(74, 'the user drags the time tape {n} pt left/right', async (w, { p: [n], alt: [dir] }) => {
  await dragTape(w, (n as number) * (dir === 'left' ? -1 : 1));
  await w.sigma();
});

when(75, 'the user drags the time tape until the needle is at {time}', async (w, { p: [time] }) => {
  // One drag that ends with that time of the selected day exactly under the needle: the strip
  // follows the finger, so the drag is the distance from where the time is drawn to the needle.
  const t = await w.timeOf(time as TimeValue);
  const at = await w.seam((api, x) => api.tape.pointAt(x), t);
  if (!at) throw new Error(`${(time as TimeValue).text} is not on the selected day's tape`);
  const needle = await w.bounds(NEEDLE);
  await dragTape(w, needle.x + needle.width / 2 - at.x);
  await w.sigma();
});

when(76, 'the user starts dragging the time tape', async (w) => {
  // Finger down on the tape and a first move of 10 pt to the left; the finger stays down.
  const s = await stripBox(w);
  const a: XY = { x: s.x + s.width / 2, y: s.y + s.height / 2 };
  await w.pressAt(a);
  const b = { x: a.x - GESTURE.heldDragFirstMovePt, y: a.y };
  await w.moveHeld(a, b);
  w.held = { kind: 'tape', at: b };
});

when(77, 'the user flings the time tape left/right', async (w, { alt: [dir] }) => {
  // A fast swipe (at least 1500 pt/s at release), from the side of the strip it leaves. Step 249
  // reads the selected time's changes from here on.
  const s = await stripBox(w);
  const sign = dir === 'left' ? -1 : 1;
  const a: XY = { x: s.x + s.width / 2 - (sign * s.width) / 4, y: s.y + s.height / 2 };
  const log = await w.seam((api) => api.tape.selectedTimes(), null);
  const needle = await w.requirePage().locator('[data-testid="time-tape-needle"]').getAttribute('data-time');
  w.lastFling = { launch: w.launchCount, afterSeq: log[log.length - 1]?.seq ?? 0, selectedAtStart: Number(needle) };
  await w.fling(a, { x: sign, y: 0 }, INPUT.tapeFlingPtPerS);
  await w.sigma();
});

when(78, 'the user taps the time tape at {time}', async (w, { p: [time] }) => {
  // A tap on the strip where that time of the selected day is drawn, within the visible span.
  const t = await w.timeOf(time as TimeValue);
  const at = await w.seam((api, x) => api.tape.pointAt(x), t);
  const s = await stripBox(w);
  if (!at || at.x < s.x || at.x > s.x + s.width) throw new Error(`${(time as TimeValue).text} is not drawn in the tape's visible span`);
  await w.tapAt({ x: at.x, y: s.y + s.height / 2 });
  await w.sigma();
});
