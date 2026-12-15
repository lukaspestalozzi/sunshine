// A page that adds a history entry, as SITE-3 asks: a tap on `#settings-button` opens "Settings" and
// pushes an entry; the browser's back comes back to the map. `#sun-state` says what is open.
const stub = window.__stub;
stub.text('sun-state', 'the map');
stub.el('settings-button').addEventListener('click', () => {
  window.history.pushState({ page: 'settings' }, '');
  stub.text('sun-state', 'Settings');
});
window.addEventListener('popstate', () => {
  stub.text('sun-state', 'the map, after back');
});
