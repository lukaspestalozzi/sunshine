// Step 110: two search results; the second has no second line.
const stub = window.__stub;
for (const part of ['title', 'line', 'distance']) stub.remove(`search-result-1-${part}`);
stub.style('search-results', 'height: auto');
const result = (n, title, line, distance) => {
  stub.add(`search-result-${n}`, { parent: 'search-results' });
  stub.style(`search-result-${n}`, 'height: auto');
  stub.add(`search-result-${n}-title`, { parent: `search-result-${n}`, text: title });
  if (line !== null) stub.add(`search-result-${n}-line`, { parent: `search-result-${n}`, text: line });
  stub.add(`search-result-${n}-distance`, { parent: `search-result-${n}`, text: distance });
};
result(1, 'Eiger', 'Peak · Bern, Switzerland', '16 km');
result(2, 'Eigerplatz', null, '40 km');
// A third one that is hidden is no result.
result(3, 'Eigergletscher', 'Glacier', '18 km');
stub.show('search-result-3', false);
