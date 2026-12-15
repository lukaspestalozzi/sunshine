// The readable states of 10.3 (D5.3 item 4) on the stub's elements: the sun line and its symbol, the badge,
// the needle and the hour labels, the strip of 2025-12-21 in Zurich (96 steps of 15 min: night until 08:00,
// sun until 12:00, shade until 13:00, unknown until 17:00, night after), the location button waiting, and
// a fresh position dot at 46.6913° N, 7.8732° E with a circle of 300 m, for a camera at Interlaken at
// zoom 12 with the map filling the window. At 5 s the needle moves onto the step of 12:15.
const stub = window.__stub;
const { platform } = stub;
const plain = 'position: fixed; outline: none; min-width: 0; margin: 0; padding: 0; border: 0; box-sizing: border-box';
stub.attr('sun-line', 'data-style', 'dashed');
stub.attr('sun-line', 'data-azimuth', '359.5');
stub.attr('sun-line', 'data-length', '120.3');
stub.attr('sun-symbol', 'data-fill', 'hatched');
stub.attr('sun-state', 'data-state', 'not computed');
stub.attr('time-tape', 'data-needle-time', '2025-12-21T11:07:30Z');
stub.attr('time-tape', 'data-hour-labels', JSON.stringify(Array.from({ length: 24 }, (_, h) => String(h))));
const start = Date.parse('2025-12-20T23:00:00Z');
const steps = [];
for (let k = 0; k < 96; k++) {
  const minute = k * 15;
  const state =
    minute < 480 ? 'night' : minute < 720 ? 'sun' : minute < 780 ? 'shade' : minute < 1020 ? 'unknown' : 'night';
  steps.push({ start: new Date(start + minute * 60_000).toISOString().replace('.000Z', 'Z'), state });
}
stub.attr('time-tape-strip', 'data-steps', JSON.stringify(steps));
stub.attr('location-button', 'data-symbol', 'location_searching');
stub.attr('location-button', 'data-icon', 'pulsing');
platform.clock.setTimeout(
  () => stub.attr('time-tape', 'data-needle-time', '2025-12-21T11:15:00Z'),
  5000,
  'the needle of the stage',
);

// The map and the dot, by Web Mercator at 512 pt per tile.
stub.style('map', `${plain}; left: 0; top: 0; width: 400px; height: 850px`);
const camera = { centre: { lat: 46.6863, lon: 7.8632 }, zoom: 12 };
stub.provide({ camera: () => ({ ...camera, bearing: 0, tilt: 0 }) });
const size = 512 * 2 ** camera.zoom;
const x = (lon) => ((lon + 180) / 360) * size;
const y = (lat) => {
  const s = Math.sin((lat * Math.PI) / 180);
  return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * size;
};
const at = { x: 200 + x(7.8732) - x(camera.centre.lon), y: 425 + y(46.6913) - y(camera.centre.lat) };
const metresPerPt = (2 * Math.PI * 6_371_000 * Math.cos((46.6913 * Math.PI) / 180)) / size;
const r = 300 / metresPerPt;
stub.style('position-dot', `${plain}; left: ${at.x - 5}px; top: ${at.y - 5}px; width: 10px; height: 10px`);
stub.style(
  'position-accuracy',
  `${plain}; left: ${at.x - r}px; top: ${at.y - r}px; width: ${2 * r}px; height: ${2 * r}px`,
);
stub.attr('position-dot', 'data-age', 'fresh');
