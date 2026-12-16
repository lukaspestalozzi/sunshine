// Steps 114 to 117: the choice, date and clock dialogs as D8's contract has them.
const stub = window.__stub;
stub.remove('choice-option-option');
stub.style('choice-dialog', 'height: auto');
stub.el('choice-dialog').innerHTML = '<h2>Coordinates</h2>';
const option = (slug, text, checked) =>
  stub.add(`choice-option-${slug}`, { parent: 'choice-dialog', text, attrs: { 'aria-checked': String(checked) } });
option('decimal', 'Decimal', false);
option('degrees-minutes-seconds', 'Degrees, minutes, seconds', true);
option('swiss-grid-lv95', 'Swiss grid LV95', false);
stub.add('choice-dialog-cancel', { parent: 'choice-dialog', text: 'Cancel' });

stub.attr('date-dialog', 'data-value', '2025-12-21');
stub.attr('date-dialog', 'data-min', '2000-01-01');
stub.attr('date-dialog', 'data-max', '2100-12-31');

const select = (part, count, selected) => {
  const element = document.createElement('select');
  element.dataset.part = part;
  for (let i = 0; i < count; i++) {
    const text = String(i).padStart(2, '0');
    element.append(new Option(text, text, false, i === selected));
  }
  return element;
};
stub.style('time-dialog', 'height: auto');
stub.el('time-dialog').replaceChildren(select('hour', 24, 8), select('minute', 60, 5));
