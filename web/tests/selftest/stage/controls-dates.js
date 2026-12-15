// The date and clock dialogs by the contract of D8 (decision 8 and the text under its table), closed
// until `#date-button` or `#selected-time` is tapped. The date dialog offers 2000-01-01 to 2100-12-31
// except 2025-12-25, and its grid starts on Monday, with the last days of the month before. OK sets
// `#date-button` or `#selected-time`; `#sun-state` shows the last pick, `#sunshine-headline` how many
// months the dialog has turned.
const stub = window.__stub;
const pad = (n) => String(n).padStart(2, '0');
const iso = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
for (const id of ['date-dialog', 'time-dialog', 'choice-dialog']) stub.el(id).close();
stub.text('sun-state', 'nothing picked');
stub.text('sunshine-headline', '0 turns');
stub.text('date-button', '2025-12-21');
stub.text('selected-time', '12:00');

// --- the date dialog ---
const dateDialog = stub.el('date-dialog');
dateDialog.setAttribute('data-min', '2000-01-01');
dateDialog.setAttribute('data-max', '2100-12-31');
const heading = document.createElement('h2');
const previous = document.createElement('button');
previous.type = 'button';
previous.dataset.action = 'previous-month';
previous.textContent = '<';
const next = document.createElement('button');
next.type = 'button';
next.dataset.action = 'next-month';
next.textContent = '>';
const grid = document.createElement('div');
grid.style.cssText = 'display: grid; grid-template-columns: repeat(7, 28px); gap: 1px';
const ok = stub.add('date-dialog-ok', { parent: 'date-dialog', text: 'OK' });
dateDialog.prepend(heading, previous, next, grid);
let shown = { y: 2025, m: 12 };
let turns = 0;
const render = () => {
  heading.textContent = `${shown.y}-${pad(shown.m)}`;
  grid.replaceChildren();
  const first = new Date(Date.UTC(shown.y, shown.m - 1, 1));
  const lead = (first.getUTCDay() + 6) % 7;
  const days = new Date(Date.UTC(shown.y, shown.m, 0)).getUTCDate();
  for (let i = -lead; i < days; i++) {
    const day = new Date(Date.UTC(shown.y, shown.m - 1, 1 + i));
    const date = iso(day.getUTCFullYear(), day.getUTCMonth() + 1, day.getUTCDate());
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.date = date;
    button.textContent = String(day.getUTCDate());
    button.disabled = date < '2000-01-01' || date > '2100-12-31' || date === '2025-12-25';
    button.addEventListener('click', () => {
      dateDialog.setAttribute('data-value', date);
      stub.text('sun-state', `picked ${date}`);
    });
    grid.append(button);
  }
  previous.disabled = shown.y === 2000 && shown.m === 1;
  next.disabled = shown.y === 2100 && shown.m === 12;
};
const turn = (by) => {
  const month = shown.y * 12 + shown.m - 1 + by;
  shown = { y: Math.floor(month / 12), m: (month % 12) + 1 };
  turns++;
  stub.text('sunshine-headline', `${turns} turns`);
  render();
};
previous.addEventListener('click', () => turn(-1));
next.addEventListener('click', () => turn(1));
stub.el('date-button').addEventListener('click', () => {
  const value = stub.el('date-button').textContent;
  dateDialog.setAttribute('data-value', value);
  shown = { y: Number(value.slice(0, 4)), m: Number(value.slice(5, 7)) };
  render();
  dateDialog.show();
});
ok.addEventListener('click', () => {
  stub.text('date-button', dateDialog.getAttribute('data-value'));
  dateDialog.close();
});

// --- the clock dialog ---
const timeDialog = stub.el('time-dialog');
const select = (part, count) => {
  const element = document.createElement('select');
  element.dataset.part = part;
  for (let i = 0; i < count; i++) element.append(new Option(pad(i), String(i)));
  element.addEventListener('change', () => stub.text('sun-state', `${part} ${pad(Number(element.value))}`));
  timeDialog.prepend(element);
  return element;
};
const minute = select('minute', 60);
const hour = select('hour', 24);
stub.add('time-dialog-ok', { parent: 'time-dialog', text: 'OK' }).addEventListener('click', () => {
  stub.text('selected-time', `${pad(Number(hour.value))}:${pad(Number(minute.value))}`);
  timeDialog.close();
});
stub.el('selected-time').addEventListener('click', () => {
  const [h, m] = stub.el('selected-time').textContent.split(':');
  hour.value = String(Number(h));
  minute.value = String(Number(m));
  timeDialog.show();
});
for (const id of ['date-dialog', 'time-dialog']) {
  stub.el(id).style.cssText = 'position: fixed; left: 10px; top: 200px; width: 300px; height: auto; z-index: 1';
}
