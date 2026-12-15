// `#settings-page` is shown, and the map draws frames of another camera behind it. At 5 s the page closes
// and the map draws the camera of map-camera.js; at 10 s the page opens again.
const stub = window.__stub;
const { platform } = stub;
stub.show('settings-page', true);
const camera = { centre: { lat: 46.6863, lon: 7.8632 }, zoom: 12.004 };
const before = { centre: { lat: 46.5935, lon: 7.9091 }, zoom: 13 };
const frames = [];
const draw = (shown) =>
  frames.push({ seq: frames.length + 1, at: platform.clock.now(), camera: shown, tiles: [], overlayColours: null });
draw(before);
draw(before);
stub.provide({ frames: (from) => frames.filter((f) => f.seq >= from) });
platform.clock.setTimeout(
  () => {
    stub.show('settings-page', false);
    draw(camera);
    draw(camera);
  },
  5000,
  'the return of the stage',
);
platform.clock.setTimeout(() => stub.show('settings-page', true), 10000, 'the page of the stage opens again');
