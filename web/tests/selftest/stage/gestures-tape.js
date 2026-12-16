// A small time tape for the self-test of the tape's gestures: `#time-tape` is 344 × 48 pt at
// (28, 600), its strip spans 2025-12-21 in Zurich, 288 steps of 5 min at 8 pt each, and its needle
// is at x 200. A drag moves the strip under the needle (left: later), from the first to the last
// step; a release snaps to the nearest step, and one faster than 1000 pt/s first goes 6 steps on;
// a tap (less than 5 pt of moves) selects the step nearest the tapped point. `#selected-time`
// shows the needle's time and `#sunshine-headline` the needle's time at the last release, as
// HH:MM:SS in Zurich. With `window.__gestureTapeSlop` set (gestures-tape-slop.js), a drag loses
// that many pt before the strip follows it; with `window.__gestureTapeStill`, the strip does not move.
const stub = window.__stub;
const clock = stub.platform.clock;
const DAY = Date.UTC(2025, 11, 20, 23, 0, 0);
const STEP = 300_000;
const STEPS = 288;
const PT = 8 / STEP;
const LAST = DAY + (STEPS - 1) * STEP;
const time = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Zurich',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});
const tape = stub.el('time-tape');
stub.style(
  'time-tape',
  'position: fixed; left: 28px; top: 600px; width: 344px; height: 48px; overflow: hidden; touch-action: none; background: #eee; z-index: 1',
);
const strip = stub.add('time-tape-strip', { parent: 'time-tape' });
const needle = stub.add('time-tape-needle', { parent: 'time-tape' });
needle.style.cssText =
  'position: absolute; left: 171px; top: 0; width: 2px; min-width: 0; height: 48px; background: #c00';
const steps = Array.from({ length: STEPS }, (_, i) => ({
  start: new Date(DAY + i * STEP).toISOString().replace('.000Z', 'Z'),
  state: 'not computed',
}));
strip.setAttribute('data-steps', JSON.stringify(steps));
let needleTime = clock.now();
let released = null;
const clamp = (t) => Math.min(LAST, Math.max(DAY, t));
const nearest = (t) => clamp(DAY + Math.round((t - DAY) / STEP) * STEP);
const render = () => {
  const left = 172 - (needleTime - DAY) * PT;
  strip.style.cssText = `position: absolute; left: ${left}px; top: 8px; width: ${STEPS * 8}px; height: 32px; min-width: 0; background: #9bd`;
  const seconds = Math.round(needleTime / 1000) * 1000;
  tape.setAttribute('data-needle-time', new Date(seconds).toISOString().replace('.000Z', 'Z'));
  stub.text('selected-time', time.format(seconds));
  stub.text('sunshine-headline', released === null ? 'not released' : `released at ${time.format(released)}`);
};
let drag = null;
tape.addEventListener('pointerdown', (e) => {
  if (drag) return;
  drag = { id: e.pointerId, x0: e.clientX, x: e.clientX, t0: needleTime, moved: 0, s: clock.now(), v: 0 };
});
tape.addEventListener('pointermove', (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  const dx = e.clientX - drag.x;
  drag.moved += Math.abs(dx);
  drag.v = clock.now() > drag.s ? (dx / (clock.now() - drag.s)) * 1000 : 0;
  drag.s = clock.now();
  drag.x = e.clientX;
  if (window.__gestureTapeStill) return;
  const slop = window.__gestureTapeSlop ?? 0;
  const pulled = drag.x0 - drag.x;
  needleTime = clamp(drag.t0 + (Math.sign(pulled) * Math.max(0, Math.abs(pulled) - slop)) / PT);
  render();
});
const up = (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  const d = drag;
  drag = null;
  if (d.moved < 5) {
    const box = strip.getBoundingClientRect();
    needleTime = nearest(DAY + (e.clientX - box.left) / PT);
    render();
    return;
  }
  released = Math.round(needleTime / 1000) * 1000;
  const v = clock.now() > d.s ? 0 : d.v;
  if (Math.abs(v) >= 1000) needleTime = clamp(needleTime - Math.sign(v) * 6 * STEP);
  needleTime = nearest(needleTime);
  render();
};
tape.addEventListener('pointerup', up);
tape.addEventListener('pointercancel', up);
render();
