import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AppContext } from '../app/context.ts';
import { createFakePlatform, DEFAULT_START, type FakePlatform } from '../platform/testing.ts';
import { createEngineStats, DEBUG_LINES, durationText, type EngineStats, FRAME_RING, tileCountsText } from './stats.ts';

function setup(): { p: FakePlatform; stats: EngineStats } {
  const p = createFakePlatform();
  const stats = createEngineStats({ platform: p } as unknown as AppContext);
  return { p, stats };
}

const frame = (at: number) => ({
  at,
  camera: { centre: { lat: 46, lon: 8 }, zoom: 12 },
  tiles: [],
  overlayColours: null,
});

test('a computation is recorded with its start and its end on the app clock (4.6 item 11)', () => {
  const { p, stats } = setup();
  const end = stats.begin('horizon');
  assert.equal(stats.computations.length, 1);
  assert.deepEqual(stats.computations[0], { seq: 1, kind: 'horizon', startedAt: DEFAULT_START, endedAt: null });
  p.advance(1500);
  end();
  p.advance(1000);
  end(); // a second end changes nothing
  assert.equal(stats.computations[0]!.endedAt, DEFAULT_START + 1500);
});

test('a Sun & shade step names its day and its step; sequence numbers rise', () => {
  const { stats } = setup();
  stats.begin('horizon');
  const day = {
    area: { centre: { lat: 46.6, lon: 7.9 }, zoom: 12, widthPt: 400, heightPt: 850 },
    date: { y: 2025, m: 12, d: 21 },
    cellPt: 4,
    stepMin: 15,
  };
  stats.begin('Sun & shade', { day, step: DEFAULT_START });
  const r = stats.computations[1]!;
  assert.equal(r.seq, 2);
  assert.deepEqual(r.day, day);
  assert.equal(r.step, DEFAULT_START);
  assert.ok(!('day' in stats.computations[0]!));
});

test('frames are numbered from 1 and kept in a ring of 2000; framesFrom gives those at or after a number', () => {
  const { stats } = setup();
  for (let i = 0; i < FRAME_RING + 5; i++) stats.recordFrame(frame(i));
  const all = stats.framesFrom(0);
  assert.equal(all.length, FRAME_RING);
  assert.equal(all[0]!.seq, 6);
  assert.equal(all.at(-1)!.seq, FRAME_RING + 5);
  assert.deepEqual(
    stats.framesFrom(FRAME_RING + 4).map((f) => f.seq),
    [FRAME_RING + 4, FRAME_RING + 5],
  );
});

test('positions: the options of the request and each position taken (4.6 item 8)', () => {
  const { stats } = setup();
  assert.equal(stats.positions.options, null);
  stats.recordPositionRequest({ enableHighAccuracy: true, maximumAge: 0 });
  stats.recordPosition(5, { lat: 46.1, lon: 7.2 });
  assert.deepEqual(stats.positions.options, { enableHighAccuracy: true, maximumAge: 0 });
  assert.deepEqual(stats.positions.taken, [{ at: 5, position: { lat: 46.1, lon: 7.2 } }]);
});

test('debug lines: the latest value of each label, with its group; an equal value changes nothing', () => {
  const { stats } = setup();
  let changes = 0;
  const off = stats.lines.subscribe(() => changes++);
  stats.setLine('timings', 'Horizon', '120 ms (tiles 30 ms)');
  stats.setLine('timings', 'Horizon', '80 ms (tiles 0.0 ms)');
  stats.setLine('timings', 'Horizon', '80 ms (tiles 0.0 ms)');
  off();
  assert.equal(changes, 3); // the first call of subscribe, then two changes
  assert.equal(stats.lines.value.get('Horizon'), '80 ms (tiles 0.0 ms)');
  assert.equal(stats.groupOf?.('Horizon'), 'timings');
  assert.equal(stats.groupOf?.('Kept days'), undefined);
});

test('tile counts are the Tiles lines in the form that step 225 reads', () => {
  const { stats } = setup();
  stats.countTiles('horizon', { network: 3, storage: 0, memory: 2, unavailable: 1 });
  stats.countTiles('overlay', { network: 0, storage: 0, memory: 0, unavailable: 0 });
  assert.equal(stats.lines.value.get('Horizon tiles'), 'network 3, storage 0, memory 2, unavailable 1');
  assert.equal(
    stats.lines.value.get('Overlay tiles'),
    tileCountsText({ network: 0, storage: 0, memory: 0, unavailable: 0 }),
  );
  assert.equal(stats.groupOf?.('Overlay tiles'), 'tiles');
  // the regular expression of the step definition (tests/harness/text.ts) finds the counts after `<label>:`
  const shown = [...stats.lines.value].map(([l, v]) => `${l}: ${v}`).join('\n');
  assert.match(shown, /Horizon tiles: network 3, storage 0, memory 2, unavailable 1/);
});

test('every group of CFG-4 has its labels; durations read in ms', () => {
  assert.deepEqual(Object.keys(DEBUG_LINES), ['timings', 'tiles', 'day-state', 'agreement']);
  assert.ok(DEBUG_LINES.tiles.includes('Horizon tiles') && DEBUG_LINES.tiles.includes('Overlay tiles'));
  assert.equal(durationText(0.04), '0.0 ms');
  assert.equal(durationText(4.26), '4.3 ms');
  assert.equal(durationText(412.6), '413 ms');
  assert.equal(durationText(Number.NaN), '…');
});
