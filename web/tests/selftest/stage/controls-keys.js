// Keys and what gets them. `#sun-state` shows the last key and the test id of the element that got it;
// a key on `#map` or `#time-tape` sets a timer of 1 s whose end `#sunshine-headline` shows.
const { platform } = window.__stub;
const stub = window.__stub;
stub.text('sun-state', 'no key');
stub.text('sunshine-headline', 'waiting');
document.addEventListener('keydown', (e) => {
  const key = e.key === ' ' ? 'Space' : e.shiftKey && e.key === 'Tab' ? 'Shift+Tab' : e.key;
  const target = e.target instanceof Element ? (e.target.getAttribute('data-testid') ?? e.target.tagName) : 'none';
  stub.text('sun-state', `${key} on ${target}`);
  if (target === 'map' || target === 'time-tape') {
    platform.clock.setTimeout(() => stub.text('sunshine-headline', `one second after a key on ${target}`), 1000);
  }
});
// Accessibility actions as key commands named in the accessible description (D8 decision 10).
stub.attr('map', 'aria-description', 'Zoom in (+), Zoom out (-)');
const described = document.createElement('span');
described.id = 'tape-keys';
described.hidden = true;
described.textContent = 'Earlier: Left arrow. Later: Right arrow.';
document.body.append(described);
stub.attr('time-tape', 'aria-describedby', 'tape-keys');
// Not there: an action on it has no target.
window.__stub.remove('first-run-hint');
