// A Settings page with two choice entries, each a button with its label and its value, and the
// choice dialog of D8: a radio group whose options a tap chooses, which closes it. `Map` is a section
// heading, no entry.
const stub = window.__stub;
for (const id of ['date-dialog', 'time-dialog', 'choice-dialog']) stub.el(id).close();
const page = stub.el('settings-page');
page.style.cssText = 'position: fixed; left: 0; top: 400px; width: 300px; height: 200px; background: #fff';
const values = { 'shade-resolution': 'Normal', coordinates: 'Decimal' };
const options = {
  'shade-resolution': ['Fast', 'Normal', 'Detailed', 'Custom'],
  coordinates: ['Decimal', 'Degrees, minutes, seconds', 'Swiss grid LV95'],
};
const labels = { 'shade-resolution': 'Shade resolution', coordinates: 'Coordinates' };
stub.add('settings-section-map', { parent: 'settings-page', text: 'Map' });
const dialog = stub.el('choice-dialog');
dialog.style.cssText = 'width: 260px; height: auto';
for (const key of Object.keys(values)) {
  const entry = stub.add(`setting-${key}`, { parent: 'settings-page' });
  entry.style.cssText = 'display: block; width: 280px; height: 40px';
  const render = () => {
    entry.innerHTML = `<span>${labels[key]}</span><br><span>${values[key]}</span>`;
  };
  render();
  entry.addEventListener('click', () => {
    dialog.replaceChildren();
    const title = document.createElement('h2');
    title.textContent = labels[key];
    dialog.append(title);
    for (const option of options[key]) {
      const button = document.createElement('button');
      button.type = 'button';
      button.setAttribute('role', 'radio');
      button.setAttribute('aria-checked', String(option === values[key]));
      button.textContent = option;
      button.addEventListener('click', () => {
        values[key] = option;
        render();
        dialog.close();
      });
      dialog.append(button);
    }
    dialog.showModal();
  });
}
