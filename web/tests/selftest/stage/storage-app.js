// An app's use of storage on the stub (steps 33 to 36, 40 to 42, 179, 180, 207, 258), through the
// real platform, as the app's stores would use it:
// - `#coordinates-text` shows the stored settings that the platform reads at the load:
//   `<coordinates> <detailsExpanded> <hintDismissed> <lastView> <customCellPt>`, `-` for none;
// - `#debug-box` shows how reading `localStorage` directly goes: `read ok` or the error's name, and
//   whether the platform has storage: `available true`;
// - `#search-notice` shows the database at the load: `places <n> answers <m>`, or `no database`;
// - `#search-result-<n>-line` shows at the load the records of the places `N1`, `N11`,
//   `N9000000001` and `N9000020000`: `<title> | <line> | <savedAt> | <words>`, or `no record`;
// - `#clear-saved-button` clears both stores in one transaction; `#clear-saved-message` says
//   `cleared true` or `cleared false`;
// - `#settings-button` saves a place `Stub place` and an answer to `stub` as the app would;
// - `#date-button` requests the tiles of the self-test's step 207 and `#offline-notice` shows how
//   they came: `<status> <Cache-Control>` for each.
const { platform } = window.__stub;
const stub = window.__stub;
const SCHEMA = {
  name: 'sunshine',
  version: 1,
  stores: [
    {
      name: 'places',
      keyPath: 'id',
      indexes: [
        { name: 'words', keyPath: 'words', multiEntry: true },
        { name: 'savedAt', keyPath: 'savedAt' },
      ],
    },
    { name: 'answers', keyPath: 'key', indexes: [{ name: 'receivedAt', keyPath: 'receivedAt' }] },
  ],
};

const settings = ['coordinates', 'detailsExpanded', 'hintDismissed', 'lastView', 'customCellPt'].map(
  (name) => platform.kv.get(`sunshine.${name}`) ?? '-',
);
stub.text('coordinates-text', settings.join(' '));
let direct;
try {
  window.localStorage.getItem('sunshine.coordinates');
  direct = 'read ok';
} catch (error) {
  direct = error.name;
}
stub.text('debug-box', `${direct}, available ${platform.kv.available}`);

const db = await platform.db.open(SCHEMA);
if (db === null) stub.text('search-notice', 'no database');
else stub.text('search-notice', `places ${await db.count('places')} answers ${await db.count('answers')}`);

const ids = ['N1', 'N11', 'N9000000001', 'N9000020000'];
for (const [i, id] of ids.entries()) {
  if (stub.el(`search-result-${i + 1}-line`) === null) stub.add(`search-result-${i + 1}-line`);
  const record = db === null ? undefined : await db.get('places', id);
  stub.text(
    `search-result-${i + 1}-line`,
    record === undefined
      ? 'no record'
      : `${record.title} | ${record.line} | ${new Date(record.savedAt).toISOString()} | ${record.words.join(' ')}`,
  );
}

stub.text('clear-saved-message', 'not cleared');
stub.el('clear-saved-button').addEventListener('click', async () => {
  if (db === null) {
    stub.text('clear-saved-message', 'no database');
    return;
  }
  stub.text('clear-saved-message', `cleared ${await db.clear(['places', 'answers'])}`);
});

stub.el('settings-button').addEventListener('click', async () => {
  if (db === null) return;
  const savedAt = platform.clock.now();
  await db.put('places', [
    {
      id: 'N5',
      title: 'Stub place',
      line: 'peak',
      position: { lat: 46.6, lon: 8.0 },
      extent: null,
      savedAt,
      words: ['stub', 'place'],
    },
  ]);
  await db.put('answers', [{ key: '46.7,7.9|stub', receivedAt: savedAt, placeIds: ['N5'] }]);
});

stub.text('offline-notice', 'no tiles');
stub.el('date-button').addEventListener('click', async () => {
  const out = [];
  for (const url of [
    'https://tile.opentopomap.org/13/4274/2891.png',
    'https://tiles.mapterhorn.com/12/2137/1445.webp',
  ]) {
    const answer = await platform.net.get(url);
    out.push(`${answer.status} ${answer.header('Cache-Control') ?? '-'}`);
  }
  stub.text('offline-notice', out.join(', '));
});
