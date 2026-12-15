// A camera at Interlaken, zoom 12.004, and frames of the map with that camera: square tiles of zoom 12,
// 512 pt wide, a tile of zoom 11 that is still loading and one outside the window. No page is shown.
const stub = window.__stub;
const { platform } = stub;
for (const id of ['settings-page', 'custom-resolution-page', 'search-page']) stub.show(id, false);
stub.style('map', 'position: fixed; left: 0; top: 0; width: 400px; height: 850px; min-width: 0; outline: none');
const camera = { centre: { lat: 46.6863, lon: 7.8632 }, zoom: 12.004 };
const tile = (z, x, y, box, status = 'ready') => ({ key: { z, x, y }, status, box });
const frames = [1, 2, 3].map((seq) => ({
  seq,
  at: platform.clock.now(),
  camera,
  tiles: [
    tile(12, 2137, 1445, [-100, -50, 512.3, 512.3]),
    tile(12, 2137, 1446, [-100, 462.3, 512.3, 512.3], 'blank'),
    tile(11, 1068, 722, [0, 0, 1024, 1024], 'loading'),
    tile(11, 1069, 722, [400, 0, 1024, 1024]),
  ],
  overlayColours: null,
}));
stub.provide({
  camera: () => ({ ...camera, bearing: 0, tilt: 0 }),
  frames: (from) => frames.filter((f) => f.seq >= from),
});
