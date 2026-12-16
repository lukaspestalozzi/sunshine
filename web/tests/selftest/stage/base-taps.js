// Elements that answer a tap. `#sun-state` shows the last tap.
const { platform } = window.__stub;
const stub = window.__stub;
const show = (text) => stub.text('sun-state', text);
const onTap = (element, action) => element.addEventListener('click', action);
const child = (parent, tag, text) => {
  const element = document.createElement(tag);
  element.textContent = text;
  stub.el(parent).append(element);
  return element;
};
show('no tap yet');

// By test id, and by its text.
stub.text('now-button', 'Now');
onTap(stub.el('now-button'), () => show(`Now tapped, scrolled ${window.scrollY > 0 ? 'down' : 'not at all'}`));

// The same text in two elements: `Open` in `#sun-panel` and in `#details`.
stub.style('sun-panel', 'height: auto');
stub.style('details', 'height: auto');
onTap(child('sun-panel', 'button', 'Open'), () => show('Open of the sun panel tapped'));
onTap(child('details', 'button', 'Open'), () => show('Open of the details tapped'));

// The settle second: one second after its tap, each of these says so.
for (const id of ['location-button', 'settings-button', 'search-result-1']) {
  stub.text(id, id);
  onTap(stub.el(id), () => {
    show(`${id} tapped`);
    platform.clock.setTimeout(() => show(`one second after ${id}`), 1000, 'the settle timer of the stage');
  });
}
// A part of a search result.
child('search-result-1', 'span', 'Eiger');

// A line with a link: a tap on the line is a tap on the link's text.
stub.el('about-licence').innerHTML = 'Licensed under <a href="#licence">Apache-2.0</a>';
onTap(stub.el('about-licence').querySelector('a'), () => show('the link tapped'));

// Far below the window: tapped after scrolling.
stub.style('about-version', 'margin-top: 3000px');
stub.text('about-version', 'Version');
onTap(stub.el('about-version'), () => show(`Version tapped, scrolled ${window.scrollY > 0 ? 'down' : 'not at all'}`));

// Hidden, not there, and covered by another element.
stub.show('date-button', false);
stub.remove('first-run-hint');
stub.remove('debug-box');
const cover = document.createElement('div');
cover.setAttribute('data-testid', 'debug-box');
const box = stub.el('details-toggle').getBoundingClientRect();
cover.style.cssText = `position: fixed; left: ${box.left}px; top: ${box.top}px; width: ${box.width}px; height: ${box.height}px; background: #ccc`;
document.body.append(cover);
