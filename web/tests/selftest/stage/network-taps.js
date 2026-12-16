// The network as the page sees it, after a tap (tests/selftest/network.feature). Needs network-tools.
//   #offline-notice      navigator.onLine and how many `online` and `offline` events the page heard
//   #search-back         a search for `tap`; while offline in the mode no-cache, so that it passes the
//                        browser's cache, which answers a fresh entry without a network -> #search-notice
//   #search-clear        the map tile 13/4274/2891                    -> #search-none-found
//   #now-button          the elevation tile 12/2137/1445, its top-left height -> #sun-state
//   #settings-button     the map tile 13/4274/2891 in the mode no-store -> #search-none-found
//   #date-button         the map tile 13/4274/2891 with its size      -> #sunshine-headline
const stub = window.__stub;
let events = 0;
const online = () => stub.text('offline-notice', `${navigator.onLine ? 'online' : 'offline'} after ${events} events`);
for (const name of ['online', 'offline']) {
  window.addEventListener(name, () => {
    events++;
    online();
  });
}
online();
const SEARCH = 'https://photon.komoot.io/api/?q=tap';
const MAP = 'https://tile.opentopomap.org/13/4274/2891.png';
const ELEVATION = 'https://tiles.mapterhorn.com/12/2137/1445.webp';
const MAP_HEADERS = ['cache-control', 'last-modified'];
window.__onTap('search-back', () =>
  window.__ask('search-notice', SEARCH, {
    ...(navigator.onLine ? {} : { cache: 'no-cache' }),
    headers: ['cache-control', 'content-language', 'retry-after'],
    body: 'json',
  }),
);
window.__onTap('search-clear', () => window.__ask('search-none-found', MAP, { headers: MAP_HEADERS, body: 'image' }));
window.__onTap('now-button', () => window.__ask('sun-state', ELEVATION, { body: 'height' }));
window.__onTap('settings-button', () =>
  window.__ask('search-none-found', MAP, { cache: 'no-store', headers: MAP_HEADERS, body: 'image' }),
);
window.__onTap('date-button', () => window.__ask('sunshine-headline', MAP, { body: 'size' }));
