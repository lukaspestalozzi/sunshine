import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MAX_RECENT, parseRecent, type RecentEntry, recentText, recordedText, withRecorded } from './recent-format.ts';

const text = (t: string): RecentEntry => ({ kind: 'text', text: t });
const eiger: RecentEntry = {
  kind: 'place',
  place: { id: 'N1', title: 'Eiger', line: 'peak', position: { lat: 46.57763, lon: 8.00547 }, extent: null },
};

test('a text is recorded trimmed, with its white space collapsed (FIND-8)', () => {
  assert.equal(recordedText('  jungfrau \t  joch \n'), 'jungfrau joch');
  assert.equal(recordedText('   '), '');
});

test('an entry already recorded moves to the top as first recorded; 5 are kept (FIND-8)', () => {
  let list: RecentEntry[] = [];
  for (const t of ['Eiger', 'b', 'c']) list = withRecorded(list, text(t));
  list = withRecorded(list, text('EIGER'));
  assert.deepEqual(list, [text('Eiger'), text('c'), text('b')]);
  list = withRecorded(list, eiger);
  list = withRecorded(list, { ...eiger, place: { ...eiger.place, title: 'Eiger again' } });
  assert.deepEqual(list[0], eiger);
  assert.equal(list.length, 4);
  for (const t of ['x', 'y', 'z']) list = withRecorded(list, text(t));
  assert.equal(list.length, MAX_RECENT);
  assert.deepEqual(list.slice(0, 3), [text('z'), text('y'), text('x')]);
});

test('the stored text reads back; what cannot be read is left out', () => {
  const list = [text('eiger'), eiger];
  assert.deepEqual(parseRecent(recentText(list)), list);
  assert.deepEqual(parseRecent(null), []);
  assert.deepEqual(parseRecent('not json'), []);
  assert.deepEqual(parseRecent('{"kind":"text"}'), []);
  assert.deepEqual(
    parseRecent('[{"kind":"text","text":"  "},{"kind":"place","place":{"id":"N1"}},{"kind":"text","text":"a"}]'),
    [text('a')],
  );
});
