// Records the pointer and wheel events that reach `#map` and `#time-tape` and shows them, one line
// per gesture, joined by ` | `: the map's in `#debug-box`, the tape's in `#details`. A gesture runs
// from its first pointer down until every pointer is up; a gesture still held ends in `held`. For
// each pointer: where it went down, how many moves it made and the longest of them, where it went
// up; then how much S passed from its first event to its last, and the speed of the last move at
// the release where S passed during it.
const stub = window.__stub;
const now = () => stub.platform.clock.now();
const fmt = (n) => String(Math.round(n * 100) / 100);
const at = (p) => `${fmt(p[0])},${fmt(p[1])}`;

function record(id, display) {
  const element = stub.el(id);
  const lines = [];
  let gesture = null;
  let wheel = null;
  const pointerLine = (g) => {
    const head = g.kind === 'mouse' ? `mouse ${g.button}${g.ctrl ? ' with ctrl' : ''}` : g.kind;
    const parts = [...g.pointers.values()].map(
      (p) =>
        `down ${at(p.down)}; ${p.moves} moves of at most ${fmt(p.longest)} pt; ${p.up ? `up ${at(p.up)}` : `held at ${at(p.at)}`}`,
    );
    const last = [...g.pointers.values()].at(-1);
    const speed = last.speed > 0 ? `; ${fmt(last.speed)} pt/s at release` : '';
    return `${head}: ${parts.join(' + ')}; S +${fmt(g.last - g.first)} ms${g.done ? speed : ''}`;
  };
  const show = () => {
    const all = gesture ? [...lines, pointerLine(gesture)] : lines;
    stub.text(display, all.length === 0 ? 'nothing' : all.join(' | '));
  };
  element.addEventListener('pointerdown', (e) => {
    wheel = null;
    if (gesture === null) {
      gesture = {
        kind: e.pointerType,
        button: e.button === 2 ? 'right' : 'left',
        ctrl: e.ctrlKey,
        first: now(),
        last: now(),
        pointers: new Map(),
        done: false,
      };
    }
    const p = [e.clientX, e.clientY];
    gesture.pointers.set(e.pointerId, { down: p, at: p, moves: 0, longest: 0, up: null, t: now(), speed: 0 });
    gesture.last = now();
    element.setPointerCapture?.(e.pointerId);
    show();
  });
  element.addEventListener('pointermove', (e) => {
    const p = gesture?.pointers.get(e.pointerId);
    if (!p || p.up) return;
    const next = [e.clientX, e.clientY];
    const d = Math.hypot(next[0] - p.at[0], next[1] - p.at[1]);
    p.moves++;
    p.longest = Math.max(p.longest, d);
    p.speed = now() > p.t ? (d / (now() - p.t)) * 1000 : 0;
    p.t = now();
    p.at = next;
    gesture.last = now();
    show();
  });
  const up = (e) => {
    const p = gesture?.pointers.get(e.pointerId);
    if (!p || p.up) return;
    p.up = [e.clientX, e.clientY];
    if (now() > p.t) p.speed = 0;
    gesture.last = now();
    if ([...gesture.pointers.values()].every((q) => q.up)) {
      gesture.done = true;
      lines.push(pointerLine(gesture));
      gesture = null;
    }
    show();
  };
  element.addEventListener('pointerup', up);
  element.addEventListener('pointercancel', up);
  element.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      if (wheel === null || wheel.ctrl !== e.ctrlKey || wheel.t !== now()) {
        wheel = { ctrl: e.ctrlKey, t: now(), count: 0, sum: 0, p: [e.clientX, e.clientY], index: lines.length };
        lines.push('');
      }
      wheel.count++;
      wheel.sum += e.deltaY;
      lines[wheel.index] =
        `wheel at ${at(wheel.p)}: ${wheel.count} events, deltaY ${fmt(wheel.sum)}${wheel.ctrl ? ' with ctrl' : ''}`;
      show();
    },
    { passive: false },
  );
  show();
}

record('map', 'debug-box');
if (stub.el('time-tape')) record('time-tape', 'details');
