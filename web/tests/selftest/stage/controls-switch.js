// Switches as D8 makes them: `<button role="switch">` with `aria-checked`, which a tap turns. Each one's
// state and taps show in `#clear-saved-message` and `#setting-start-at-note`. `#debug-switch-tiles`
// is a wrapper that holds its switch; `#debug-switch-timings` is in a state that is neither.
const stub = window.__stub;
const watch = (button, shows) => {
  let taps = 0;
  const show = () =>
    stub.text(shows, `${button.getAttribute('aria-checked') === 'true' ? 'on' : 'off'} after ${taps} taps`);
  show();
  button.addEventListener('click', () => {
    taps++;
    button.setAttribute('aria-checked', String(button.getAttribute('aria-checked') !== 'true'));
    show();
  });
};
watch(stub.el('setting-keep-screen-on'), 'clear-saved-message');
const wrapper = stub.add('debug-switch-tiles', { tag: 'div' });
wrapper.style.cssText = 'width: 120px; height: 24px';
const inner = document.createElement('button');
inner.type = 'button';
inner.setAttribute('role', 'switch');
inner.setAttribute('aria-checked', 'true');
inner.textContent = 'Tiles';
wrapper.append(inner);
watch(inner, 'setting-start-at-note');
stub.attr('debug-switch-timings', 'aria-checked', 'mixed');
// Not there: an action on it has no target.
window.__stub.remove('first-run-hint');
