// Step 264: two recent entries; the second, a text, has no distance (FIND-8).
const stub = window.__stub;
for (const part of ['title', 'line', 'distance']) stub.remove(`search-recent-1-${part}`);
const entry = (n, title, line, distance) => {
  stub.add(`search-recent-${n}`);
  stub.style(`search-recent-${n}`, 'height: auto');
  stub.add(`search-recent-${n}-title`, { parent: `search-recent-${n}`, text: title });
  stub.add(`search-recent-${n}-line`, { parent: `search-recent-${n}`, text: line });
  if (distance !== null) stub.add(`search-recent-${n}-distance`, { parent: `search-recent-${n}`, text: distance });
};
entry(1, 'Eiger', 'peak · Grindelwald, Bern, CH', '16 km');
entry(2, 'jungfrau joch', 'search', null);
// A third one that is hidden is no recent entry.
entry(3, 'alpha', 'search', null);
stub.show('search-recent-3', false);
