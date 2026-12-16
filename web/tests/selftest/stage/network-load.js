// Requests that the page sends at its load (tests/selftest/network.feature). Needs network-tools.
//   a search for `load`                      -> #search-attribution
//   the elevation tile 12/2137/1445          -> #coordinates-text
//   the map tile 12/2137/1445                -> #overlay-notice
window.__ask('search-attribution', 'https://photon.komoot.io/api/?q=load', { body: 'json' });
window.__ask('coordinates-text', 'https://tiles.mapterhorn.com/12/2137/1445.webp', { body: 'height' });
window.__ask('overlay-notice', 'https://tile.opentopomap.org/12/2137/1445.png', { body: 'image' });
