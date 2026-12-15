// Requests that the app gives up. `#search-notice` shows how a search ended that the app cancelled
// at once; `#search-none-found` how a second search for the same text ended, which the app sent
// right after it; `#search-attribution` how a held search ended, which a tap on `#search-clear`
// cancels.
const { platform } = window.__stub;
const stub = window.__stub;
const show = (id, what) => [
  (answer) => stub.text(id, `${what} was answered ${answer.status}`),
  (error) => stub.text(id, `${what} ended: ${error.kind}`),
];
const twice = 'https://photon.komoot.io/api/?q=twice';
const first = new AbortController();
platform.net.get(twice, { signal: first.signal }).then(...show('search-notice', 'the first'));
first.abort();
platform.net.get(twice).then(...show('search-none-found', 'the second'));

await window.__stage({ op: 'rule', search: 'held', outcome: 'held' });
const held = new AbortController();
stub.text('search-attribution', 'the held one is in progress');
platform.net
  .get('https://photon.komoot.io/api/?q=held', { signal: held.signal })
  .then(...show('search-attribution', 'the held one'));
stub.el('search-clear').addEventListener('click', () => held.abort());
