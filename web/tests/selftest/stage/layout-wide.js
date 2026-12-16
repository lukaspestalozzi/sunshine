// The floating elements of a wide layout: a column left of the crosshair and one right of it.
const stub = window.__stub;
const place = (id, x, y, w, h) =>
  stub.style(
    id,
    `position: fixed; left: ${x}px; top: ${y}px; width: ${w}px; height: ${h}px; min-width: 0; background: #FFFFFF; outline: none`,
  );
for (const id of [
  'attribution-button',
  'overlay-status-card',
  'attribution',
  'first-run-hint',
  'debug-box',
  'offline-notice',
  'slowed-notice',
]) {
  stub.show(id, false);
}
place('crosshair', 188, 413, 24, 24);
place('coordinates-label', 8, 8, 172, 48);
place('overlay-toggle', 8, 64, 172, 40);
place('location-button', 8, 786, 56, 56);
place('settings-button', 220, 8, 56, 48);
place('sun-panel', 220, 400, 172, 300);
