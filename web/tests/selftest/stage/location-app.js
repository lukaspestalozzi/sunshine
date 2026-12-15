// An app's use of location on the stub (steps 25 to 32, 203, 205, 206), through the real platform:
// - `#location-button` starts a watch at the highest accuracy, a second tap stops it;
// - `#now-button` starts a watch without high accuracy;
// - `#date-button` asks once with a maximum age of 1 h (a cached position);
// - `#sun-state` shows the permission as the page queries it, and follows its change event;
// - `#location-notice` shows the last answer: `fix <lat> <lon> ±<accuracy> m heading <h> at <timestamp>`
//   or `error <code>`;
// - `#details-altitude` and `#details-azimuth` show the last `deviceorientationabsolute` and
//   `deviceorientation` event: `<type> alpha <alpha> absolute <absolute>`;
// - the hook's positions are the fixes that a watch took, each at S.
const { platform } = window.__stub;
const stub = window.__stub;
const iso = (t) => new Date(t).toISOString();
const taken = [];
let options = null;
let watch = null;

stub.text('location-notice', 'nothing yet');
stub.text('details-altitude', 'no heading');
stub.text('details-azimuth', 'no heading');
stub.text('location-button', 'location');
stub.text('now-button', 'low');
stub.text('date-button', 'once');

const fixText = (p) =>
  `fix ${p.coords.latitude} ${p.coords.longitude} ±${p.coords.accuracy} m heading ${p.coords.heading} at ${iso(p.timestamp)}`;
const onFix = (p) => {
  taken.push({ at: platform.clock.now(), position: { lat: p.coords.latitude, lon: p.coords.longitude } });
  stub.text('location-notice', fixText(p));
};
const onError = (e) => stub.text('location-notice', `error ${e.code}`);
stub.provide({ positions: () => ({ options, taken: [...taken] }) });

const start = (opts) => {
  if (watch !== null) {
    watch.stop();
    watch = null;
    options = null;
    stub.text('location-notice', 'stopped');
    return;
  }
  options = opts;
  watch = platform.env.watchPosition(opts, onFix, onError);
};
stub.el('location-button').addEventListener('click', () => start({ enableHighAccuracy: true, maximumAge: 0 }));
stub.el('now-button').addEventListener('click', () => start({ enableHighAccuracy: false }));
stub.el('date-button').addEventListener('click', () => {
  navigator.geolocation.getCurrentPosition((p) => stub.text('location-notice', `once ${fixText(p)}`), onError, {
    maximumAge: 3_600_000,
  });
});

const showPermission = (state) => stub.text('sun-state', `permission ${state}`);
platform.env.locationPermission().then(showPermission);
platform.env.onLocationPermission(showPermission);

for (const [type, id] of [
  ['deviceorientationabsolute', 'details-altitude'],
  ['deviceorientation', 'details-azimuth'],
]) {
  window.addEventListener(type, (e) => stub.text(id, `${e.type} alpha ${e.alpha} absolute ${e.absolute}`));
}
