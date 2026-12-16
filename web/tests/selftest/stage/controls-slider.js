// Sliders as D8 makes them: an `<input type="range">` whose `aria-valuetext` is the value as shown.
// `#setting-overlay-opacity` runs from 20 % to 90 % in steps of 10 %, at 60 %; its value text shows in
// `#setting-overlay-opacity-value`, and `#setting-start-at-note` says whether the finger is down and
// where the slider was let go. `#custom-sun-shade-step` is a wrapper that holds a slider of 5 to 60 min.
const stub = window.__stub;
const percent = stub.add('setting-overlay-opacity', { attrs: { min: '20', max: '90', step: '10', value: '60' } });
percent.style.cssText = 'width: 300px; height: 24px; display: block';
const shown = stub.el('setting-overlay-opacity-value');
const note = stub.el('setting-start-at-note');
const show = () => {
  percent.setAttribute('aria-valuetext', `${percent.value} %`);
  shown.textContent = `${percent.value} %`;
};
show();
note.textContent = 'not touched';
percent.addEventListener('input', show);
percent.addEventListener('pointerdown', () => {
  note.textContent = 'held';
});
percent.addEventListener('change', () => {
  note.textContent = `let go at ${percent.value} %`;
});

const wrapper = stub.add('custom-sun-shade-step', { tag: 'div' });
wrapper.style.cssText = 'width: 240px; height: 24px; display: block';
const minutes = document.createElement('input');
Object.assign(minutes, { type: 'range', min: '5', max: '60', step: '5', value: '15' });
minutes.style.cssText = 'width: 220px';
wrapper.append(minutes);
const label = () => {
  minutes.setAttribute('aria-valuetext', `${minutes.value} min`);
  stub.text('custom-sun-shade-step-value', `${minutes.value} min`);
};
label();
minutes.addEventListener('input', label);
