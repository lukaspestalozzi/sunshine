// Shows the stated horizons and the stated sun as the page has them: from the seed at the load, and
// from the hook's setters while the page runs. A horizon is shown by its position, its number of
// angles and its angle at some azimuths, with the upper bound where it lies above the angle.
const stub = window.__stub;
const { seed } = stub.platform;
const AZIMUTHS = [0, 10, 80, 90, 90.25, 100, 180, 350];

const horizons = (from, list) => {
  const text =
    list.length === 0
      ? 'none'
      : list
          .map((h) => {
            const at = AZIMUTHS.map((a) => {
              const i = Math.round(a / 0.25);
              const upper = h.upper !== undefined && h.upper[i] > h.angles[i] ? ` to ${h.upper[i]}` : '';
              return `${a}° ${h.angles[i]}${upper}`;
            });
            return `${h.at.lat}, ${h.at.lon}: ${h.angles.length} angles; ${at.join(', ')}`;
          })
          .join(' | ');
  stub.text('details-azimuth', `${from}: ${text}`);
};
const sun = (from, s) =>
  stub.text(
    'details-elevation',
    `${from}: ${s === null ? 'none' : `azimuth ${s.azimuth}°, elevation ${s.elevation}°`}`,
  );

horizons('seed', seed.horizons);
sun('seed', seed.sun);
stub.provide({
  setHorizons: (list) => horizons('hook', list),
  setSun: (s) => sun('hook', s),
});
