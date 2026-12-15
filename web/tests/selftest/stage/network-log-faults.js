// Requests that the request checks must find (tests/selftest/requests.feature). Needs network-tools.
//   #search-back     a search whose text holds the coordinates of Interlaken (step 176)
//   #search-clear    a map tile with a header that the page sets, which needs a CORS preflight (step 173)
//   #now-button      a request to the website's own origin for no file, with data in its query (step 243)
const { platform } = window.__stub;
window.__onTap('search-back', () =>
  window.__ask('search-notice', 'https://photon.komoot.io/api/?q=46.6863%2C7.8632&lat=46.7&lon=7.9&limit=10'),
);
window.__onTap('search-clear', () => {
  // The platform's network calls `window.fetch` as it stands: for this one request it carries a header.
  const original = window.fetch;
  window.fetch = (url, init) => {
    window.fetch = original;
    return original(url, { ...init, headers: { 'X-Stage': 'set by the page' } });
  };
  return window.__ask('search-none-found', 'https://tile.opentopomap.org/1/0/0.png');
});
window.__onTap('now-button', () =>
  platform.busy.during(
    'a request of the stage',
    platform.net.get('https://sunshine.test/data.json?from=page').catch(() => {}),
  ),
);
