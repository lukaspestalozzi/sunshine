// The requests of the request checks (tests/selftest/requests.feature), sent through the page's own
// network. Needs network-tools. Instants count from the page load, which is the scenario's start.
//   0 s     the map tiles 12/2137/1445, 12/2138/1445 and 13/4274/2891; the elevation tiles
//           12/2137/1445, 12/2138/1445 and 12/2139/1445; the search `eiger`
//   0.5 s   the elevation tile 12/2140/1445
//   1 s     the map tile 13/4274/2891 again
//   2 s     the search `eig`
//   3 s     the map tile 13/4274/2891 again
//   6 s     the map tile 13/4274/2891 again
const { platform } = window.__stub;
const map = (key) => `https://tile.opentopomap.org/${key}.png`;
const elevation = (key) => `https://tiles.mapterhorn.com/${key}.webp`;
const search = (q) => `https://photon.komoot.io/api/?q=${q}&lat=46.7&lon=7.9&limit=10`;
const ask = (url) => window.__ask('sun-state', url);
for (const url of [
  map('12/2137/1445'),
  map('12/2138/1445'),
  map('13/4274/2891'),
  elevation('12/2137/1445'),
  elevation('12/2138/1445'),
  elevation('12/2139/1445'),
  search('eiger'),
]) {
  ask(url);
}
const at = (ms, url) => platform.clock.setTimeout(() => ask(url), ms, 'a request of the stage');
at(500, elevation('12/2140/1445'));
at(1000, map('13/4274/2891'));
at(2000, search('eig'));
at(3000, map('13/4274/2891'));
at(6000, map('13/4274/2891'));
