// The floating elements of a compact layout in the window of 400 × 850 pt: controls at the top, the
// panel docked to the bottom edge, every element 8 pt from its neighbours and from the window's edges.
const stub = window.__stub;
const place = (id, x, y, w, h, extra = '') =>
  stub.style(
    id,
    `position: fixed; left: ${x}px; top: ${y}px; width: ${w}px; height: ${h}px; min-width: 0; background: #FFFFFF; outline: none; ${extra}`,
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
place('crosshair', 188, 413, 24, 24, 'background: #14202B');
place('coordinates-label', 8, 8, 320, 48);
place('settings-button', 336, 8, 56, 48);
place('overlay-toggle', 8, 64, 240, 40);
place('location-button', 336, 536, 56, 56);
// Docked: its background reaches the window's edges, its content stands 16 pt inside.
place('sun-panel', 0, 600, 400, 250, 'box-sizing: border-box; padding: 16px');
const content = document.createElement('div');
content.style.cssText = 'height: 100%; background: #E1E6EB';
stub.el('sun-panel').append(content);
