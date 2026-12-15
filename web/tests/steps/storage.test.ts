// The storage steps against a world of their own: what they hand to the world's parts.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { answerKey, PLACE_DB } from '../../src/data/places-format.ts';
import { definitionOf, type StepCall } from '../harness/registry.ts';
import type { Answer } from '../harness/servers.ts';
import { matchStep } from '../harness/vocabulary.ts';
import type { World } from '../harness/world.ts';
import './storage.ts';

const S = Date.UTC(2025, 11, 21, 11);

function call(text: string, table: string[][] | null = null): StepCall {
  const { step, captures } = matchStep(text);
  return { number: step.number, text, captures, table };
}

async function run(world: unknown, text: string, table: string[][] | null = null): Promise<void> {
  const c = call(text, table);
  const definition = definitionOf(c.number);
  assert.ok(definition, `step ${c.number} has a definition`);
  await definition.impl(world as World, c);
}

test('step 207 puts the tile of the simulated world into the cache at its address, with the header', async () => {
  const put: { url: string; answer: Answer; at: number }[] = [];
  const world = {
    running: false,
    clock: { now: () => S },
    cache: { put: (url: string, answer: Answer, at: number) => put.push({ url, answer, at }) },
    terrain: {
      tile: async () => ({ status: 200, headers: { 'Content-Type': 'image/webp' }, body: Buffer.from('webp') }),
    },
  };
  await run(
    world,
    'the browser has cached the map tile `13/4274/2891`, received 10 min ago with the header `Cache-Control: max-age=3600`',
  );
  await run(world, 'the browser has cached the elevation tile `12/2137/1445`, received 1 h ago');
  assert.equal(put[0]?.url, 'https://tile.opentopomap.org/13/4274/2891.png');
  assert.equal(put[0]?.at, S - 600_000);
  assert.equal(put[0]?.answer.status, 200);
  assert.deepEqual(put[0]?.answer.headers, { 'Content-Type': 'image/png', 'Cache-Control': 'max-age=3600' });
  assert.equal(put[1]?.url, 'https://tiles.mapterhorn.com/12/2137/1445.webp');
  assert.equal(put[1]?.at, S - 3_600_000);
  assert.deepEqual(put[1]?.answer.headers, { 'Content-Type': 'image/webp' });
  assert.equal(String(put[1]?.answer.body), 'webp');
});

test('step 207 fails for an elevation tile that the terrain does not answer with HTTP 200', async () => {
  const world = {
    running: false,
    clock: { now: () => S },
    cache: { put: () => assert.fail('nothing is cached') },
    terrain: { tile: async () => ({ status: 500, headers: {}, body: '' }) },
  };
  await assert.rejects(
    run(world, 'the browser has cached the elevation tile `14/8550/5781`, received 1 h ago'),
    /HTTP 500/,
  );
});

test('step 36 writes the kept places and the answer by the formats of the app', async () => {
  const written: {
    places: readonly { id: string; savedAt: number; words: readonly string[] }[];
    answers: unknown[];
  }[] = [];
  const world = {
    running: false,
    clock: { now: () => S },
    storage: {
      write: async (schema: unknown, records: (typeof written)[number]) => {
        assert.equal(schema, PLACE_DB);
        written.push(records);
      },
    },
  };
  await run(
    world,
    'the app has saved the answer to `eiger` for the rounded crosshair 46.7, 7.9, received 1 day ago, with these places:',
    [
      ['osm', 'lat', 'lon', 'name'],
      ['N1', '46.57763', '8.00547', 'Eiger Nordwand'],
      ['N2', '46.6', '7.9', '<blank>'],
    ],
  );
  const at = S - 86_400_000;
  assert.deepEqual(
    written[0]?.places.map((p) => [p.id, p.savedAt, p.words]),
    [['N1', at, ['eiger', 'nordwand']]],
  );
  assert.deepEqual(written[0]?.answers, [
    { key: answerKey('eiger', { lat: 46.7, lon: 7.9 }), receivedAt: at, placeIds: ['N1'] },
  ]);
});

test('step 258 writes the generated places and answers', async () => {
  interface Written {
    places: readonly { title: string }[];
    answers: readonly { key: string; placeIds: unknown[] }[];
  }
  const records: Written[] = [];
  const world = {
    running: false,
    clock: { now: () => S },
    storage: {
      write: async (_schema: unknown, r: Written) => {
        records.push(r);
      },
    },
  };
  await run(world, 'the app has saved 4 generated places and 2 generated answers, the newest received 1 h ago');
  assert.deepEqual(
    records[0]?.places.map((p) => p.title),
    ['Generated place 1', 'Generated place 2', 'Generated place 3', 'Generated place 4'],
  );
  assert.deepEqual(
    records[0]?.answers.map((a) => [a.key, a.placeIds]),
    [
      [answerKey('generated 1', { lat: 46.8, lon: 8.2 }), []],
      [answerKey('generated 2', { lat: 46.8, lon: 8.2 }), []],
    ],
  );
});

test('the steps that set stored data fail while the app runs', async () => {
  const world = { running: true, clock: { now: () => S } };
  await assert.rejects(run(world, 'the first-run hint has been dismissed'), /before the launch/);
  await assert.rejects(run(world, 'the stored settings cannot be read as a whole'), /before the launch/);
});
