// The frames of map-camera.js, of which the first shows the camera before a motion to it.
const stub = window.__stub;
const at = stub.platform.clock.now();
const camera = { centre: { lat: 46.6863, lon: 7.8632 }, zoom: 12.004 };
const frames = [
  { seq: 1, at, camera: { centre: { lat: 46.6863, lon: 7.8636 }, zoom: 12.004 }, tiles: [], overlayColours: null },
  { seq: 2, at, camera, tiles: [], overlayColours: null },
];
stub.provide({ frames: (from) => frames.filter((f) => f.seq >= from) });
