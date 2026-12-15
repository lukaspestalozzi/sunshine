// A search that the server holds: `#search-notice` shows how it ended, a tap on `#search-clear`
// lets the server answer it.
const { platform } = window.__stub;
const stub = window.__stub;
await window.__stage({ op: 'rule', search: 'held', outcome: 'held' });
stub.text('search-notice', 'waiting');
platform.net.get('https://photon.komoot.io/api/?q=held').then(
  (answer) => stub.text('search-notice', `answered ${answer.status}`),
  () => stub.text('search-notice', 'failed'),
);
stub.el('search-clear').addEventListener('click', () => {
  window.__stage({ op: 'release', search: 'held' });
});
