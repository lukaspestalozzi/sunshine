// `#settings-page` scrolls: 200 pt high, with `#about-version` 1500 pt down its content. `#sun-state`
// shows its scroll offset.
const stub = window.__stub;
const page = stub.el('settings-page');
page.style.cssText = 'position: fixed; left: 0; top: 400px; width: 200px; height: 200px; overflow-y: auto';
const spacer = document.createElement('div');
spacer.style.cssText = 'height: 1500px';
page.append(spacer);
const version = stub.add('about-version', { parent: 'settings-page', text: 'Sunshine 0.2.0' });
version.style.cssText = 'display: block; height: 20px';
const after = document.createElement('div');
after.style.cssText = 'height: 300px';
page.append(after);
stub.text('sun-state', 'scrolled to 0');
page.addEventListener('scroll', () => stub.text('sun-state', `scrolled to ${Math.round(page.scrollTop)}`));
// Not there: an action on it has no target.
window.__stub.remove('first-run-hint');
