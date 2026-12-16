// The map fills the window, as the app's does (VIEW-6), and the hook's camera is Interlaken at map
// zoom 12. `#coordinates-label` shows the camera: latitude, longitude and zoom. Without
// `gestures-pan` the map does not move.
const stub = window.__stub;
stub.style('map', 'position: fixed; left: 0; top: 0; width: 100vw; height: 100vh; touch-action: none; outline: 0');
const camera = { lat: 46.6863, lon: 7.8632, zoom: 12 };
const show = () =>
  stub.text('coordinates-label', `${camera.lat.toFixed(6)} ${camera.lon.toFixed(6)} ${camera.zoom.toFixed(2)}`);
stub.provide({
  camera: () => ({ centre: { lat: camera.lat, lon: camera.lon }, zoom: camera.zoom, bearing: 0, tilt: 0 }),
});
window.__gestureMap = { camera, show };
show();
// The crosshair above the map's centre, as the app draws it; it lets the gestures through.
stub.style(
  'crosshair',
  'position: fixed; left: calc(50vw - 20px); top: calc(50vh - 20px); width: 40px; height: 40px; min-width: 0; pointer-events: none; z-index: 1',
);
