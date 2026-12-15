// Pointer events that reach `#sun-panel` and `#details`. `#sun-state` sums up the last drag: where it
// started from the element's centre, how many moves it had and how far it went; `#sunshine-headline`
// says when one second has passed after the finger lifted.
const { platform } = window.__stub;
const stub = window.__stub;
stub.text('sunshine-headline', 'waiting');
for (const [id, css] of [
  ['sun-panel', 'position: fixed; left: 50px; top: 300px; width: 200px; height: 200px'],
  ['details', 'position: fixed; left: 260px; top: 300px; width: 100px; height: 100px'],
]) {
  const element = stub.el(id);
  element.style.cssText = `${css}; touch-action: none; background: #eee`;
  let drag = null;
  element.addEventListener('pointerdown', (e) => {
    const r = element.getBoundingClientRect();
    drag = {
      x: e.clientX,
      y: e.clientY,
      cx: r.left + r.width / 2,
      cy: r.top + r.height / 2,
      moves: 0,
      type: e.pointerType,
    };
    element.setPointerCapture(e.pointerId);
  });
  element.addEventListener('pointermove', () => {
    if (drag) drag.moves++;
  });
  element.addEventListener('pointerup', (e) => {
    if (!drag) return;
    const off = (a, b) => Math.round((a - b) * 10) / 10;
    stub.text(
      'sun-state',
      `${id}: a ${drag.type} from (${off(drag.x, drag.cx)}, ${off(drag.y, drag.cy)}) of the centre, ` +
        `${drag.moves} moves, by (${off(e.clientX, drag.x)}, ${off(e.clientY, drag.y)})`,
    );
    drag = null;
    platform.clock.setTimeout(() => stub.text('sunshine-headline', `one second after the drag of ${id}`), 1000);
  });
  element.addEventListener('pointercancel', () => {
    stub.text('sun-state', `${id}: the drag was cancelled`);
    drag = null;
  });
}
// Not shown: a drag on it has no target.
stub.show('date-button', false);
// Its centre lies below the window.
stub.style('tape-progress', 'position: fixed; left: 0; top: 5000px');
