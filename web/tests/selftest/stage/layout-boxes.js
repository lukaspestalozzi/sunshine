// Boxes at known places (steps 124 to 127, 227 to 229): fixed elements with a background, in pt.
const stub = window.__stub;
const place = (id, x, y, w, h, extra = '') =>
  stub.style(
    id,
    `position: fixed; left: ${x}px; top: ${y}px; width: ${w}px; height: ${h}px; min-width: 0; background: #FFC400; outline: none; ${extra}`,
  );
place('settings-button', 10, 10, 48, 48);
place('location-button', 10, 100, 48, 48);
place('now-button', 100, 10, 80, 30);
place('date-button', 100, 58, 80, 20.5);
// A small button whose touch target a larger `::before` grows to 48 × 48 pt.
place('attribution-button', 300, 300, 24, 24);
const style = document.createElement('style');
style.textContent =
  '#stub [data-testid="attribution-button"]::before { content: ""; position: absolute; inset: -12px; }';
document.head.append(style);
// An element that draws nothing of its own: its bounds are those of what it holds.
place('details', 200, 400, 150, 100, 'background: none');
const inner = document.createElement('div');
inner.style.cssText = 'position: absolute; left: 20px; top: 30px; width: 40px; height: 10px; background: #14202B';
stub.el('details').append(inner);
