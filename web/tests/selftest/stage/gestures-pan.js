// A small map for the self-test of the gestures (after `gestures-map`): one finger or the left button
// pans, the content following the pointer; two fingers zoom about their middle and pan with it; a
// tap centres on its point when 250 ms of S have passed, a second tap within them zooms in by one
// level about it; a release faster than 1000 pt/s moves the map on by a tenth of a second of that
// speed, 100 ms of S later; the wheel zooms about the pointer, by -deltaY / 100 / ln 2 levels with
// Ctrl (a trackpad pinch) and by half a level a notch without. The right button and Ctrl with the
// left button do nothing.
const stub = window.__stub;
const { camera, show } = window.__gestureMap;
const clock = stub.platform.clock;
const map = stub.el('map');
const size = () => 512 * 2 ** camera.zoom;
const project = (lat, lon) => {
  const s = Math.sin((lat * Math.PI) / 180);
  return [((lon + 180) / 360) * size(), (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * size()];
};
const unproject = (x, y) => {
  const n = Math.PI * (1 - (2 * y) / size());
  return [(Math.atan(Math.sinh(n)) * 180) / Math.PI, (x / size()) * 360 - 180];
};
const centre = () => [innerWidth / 2, innerHeight / 2];
// Moves the content by (dx, dy) pt.
const pan = (dx, dy) => {
  const [x, y] = project(camera.lat, camera.lon);
  [camera.lat, camera.lon] = unproject(x - dx, y - dy);
  show();
};
// Zooms by `levels` about a point of the window.
const zoomAbout = (levels, px, py) => {
  const [cx, cy] = centre();
  const [x, y] = project(camera.lat, camera.lon);
  const [lat, lon] = unproject(x + px - cx, y + py - cy);
  camera.zoom += levels;
  const [ax, ay] = project(lat, lon);
  [camera.lat, camera.lon] = unproject(ax - (px - cx), ay - (py - cy));
  show();
};
const pointers = new Map();
let moved = 0;
let lastTap = null;
let tapTimer = null;
let speed = { vx: 0, vy: 0 };
map.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'mouse' && (e.button !== 0 || e.ctrlKey)) return;
  if (pointers.size === 0) moved = 0;
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, t: clock.now() });
});
map.addEventListener('pointermove', (e) => {
  const p = pointers.get(e.pointerId);
  if (!p) return;
  const dx = e.clientX - p.x;
  const dy = e.clientY - p.y;
  moved += Math.hypot(dx, dy);
  if (pointers.size === 1) {
    pan(dx, dy);
    const dt = clock.now() - p.t;
    speed = dt > 0 ? { vx: (dx / dt) * 1000, vy: (dy / dt) * 1000 } : { vx: 0, vy: 0 };
  } else {
    const [a, b] = [...pointers.values()];
    const before = { d: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
    p.x = e.clientX;
    p.y = e.clientY;
    const after = { d: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
    zoomAbout(Math.log2(after.d / before.d), before.mx, before.my);
    pan(after.mx - before.mx, after.my - before.my);
    return;
  }
  p.x = e.clientX;
  p.y = e.clientY;
  p.t = clock.now();
});
const up = (e) => {
  const p = pointers.get(e.pointerId);
  if (!p) return;
  const single = pointers.size === 1;
  pointers.delete(e.pointerId);
  if (!single || pointers.size > 0) return;
  if (clock.now() > p.t) speed = { vx: 0, vy: 0 };
  if (moved < 5) {
    const tap = { x: e.clientX, y: e.clientY, t: clock.now() };
    if (lastTap && tap.t - lastTap.t <= 250 && Math.hypot(tap.x - lastTap.x, tap.y - lastTap.y) <= 24) {
      clock.clearTimeout(tapTimer);
      lastTap = null;
      zoomAbout(1, tap.x, tap.y);
      return;
    }
    lastTap = tap;
    tapTimer = clock.setTimeout(
      () => {
        const [cx, cy] = centre();
        pan(cx - tap.x, cy - tap.y);
        lastTap = null;
      },
      250,
      'the tap window of the stub map',
    );
    return;
  }
  if (Math.hypot(speed.vx, speed.vy) >= 1000) {
    const { vx, vy } = speed;
    clock.setTimeout(() => pan(vx / 10, vy / 10), 100, 'the fling of the stub map');
  }
};
map.addEventListener('pointerup', up);
map.addEventListener('pointercancel', up);
map.addEventListener('wheel', (e) => {
  zoomAbout(e.ctrlKey ? -e.deltaY / 100 / Math.LN2 : (-e.deltaY / 100) * 0.5, e.clientX, e.clientY);
});
