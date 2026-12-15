// The position dot at the centre of the map: the app takes a position at 5 s, then a heading draws a black
// mark 20 pt east of the dot at 10 s, and another at 60 pt at 15 s.
const stub = window.__stub;
const { platform } = stub;
const plain = 'position: fixed; outline: none; min-width: 0; margin: 0; padding: 0; border: 0; box-sizing: border-box';
for (const element of document.querySelectorAll('#stub > [data-testid]')) element.hidden = true;
const place = (id, css) => {
  stub.show(id, true);
  stub.style(id, `${plain}; ${css}`);
};
place('map', 'left: 0; top: 0; width: 400px; height: 850px; background: #FFFFFF');
place('position-dot', 'left: 195px; top: 420px; width: 10px; height: 10px; border-radius: 5px; background: #D42A20');
const taken = [];
stub.provide({ positions: () => ({ options: { enableHighAccuracy: true }, taken: taken.slice() }) });
const mark = (left) => {
  const element = document.createElement('div');
  element.style.cssText = `position: fixed; left: ${left}px; top: 422px; width: 6px; height: 6px; background: #000000`;
  document.body.append(element);
};
platform.clock.setTimeout(
  () => taken.push({ at: platform.clock.now(), position: { lat: 46.6863, lon: 7.8632 } }),
  5000,
  'the position of the stage',
);
platform.clock.setTimeout(() => mark(220), 10000, 'the heading of the stage');
platform.clock.setTimeout(() => mark(260), 15000, 'the far mark of the stage');
