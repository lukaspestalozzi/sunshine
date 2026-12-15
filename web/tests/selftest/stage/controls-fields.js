// The search field and what reaches it. `#search-notice` counts the changes of its text and shows the
// text; `#search-none-found` lists the text after each change; `#search-attribution` shows the text once
// it has not changed for 1 s of S. A tap on `#coordinates-label` puts the focus into the field.
const { platform } = window.__stub;
const stub = window.__stub;
const field = stub.el('search-field');
field.style.cssText = 'width: 200px';
let changes = 0;
const values = [];
let pause = null;
stub.text('search-notice', 'no change');
stub.text('search-attribution', 'no pause');
field.addEventListener('input', () => {
  changes++;
  values.push(field.value);
  stub.text('search-notice', `${changes} ${changes === 1 ? 'change' : 'changes'}: ${field.value}`);
  stub.text('search-none-found', values.join('|'));
  if (pause !== null) platform.clock.clearTimeout(pause);
  pause = platform.clock.setTimeout(() => stub.text('search-attribution', `paused at ${field.value}`), 1000);
});
stub.el('coordinates-label').addEventListener('click', () => field.focus());
// A field inside a wrapper that carries the test id.
const wrapper = stub.add('search-page', { tag: 'div' });
wrapper.style.cssText = 'width: 200px; height: 24px';
const inner = document.createElement('input');
inner.type = 'text';
wrapper.append(inner);
inner.addEventListener('input', () => stub.text('search-results', `inner: ${inner.value}`));
