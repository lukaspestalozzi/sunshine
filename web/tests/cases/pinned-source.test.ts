import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { PinnedSource, REPOSITORY, readManifest, readPinnedTile } from './pinned-source.ts';

const manifest = readManifest();
const key = (id: string): { z: number; x: number; y: number } => {
  const [z, x, y] = id.split('/').map(Number);
  return { z: z!, x: x!, y: y! };
};

test('the manifest holds the 1057 tiles and the 13 sets of SETS.md', () => {
  assert.equal(manifest.rows.size, 1057);
  assert.deepEqual([...manifest.sets].sort(), [
    'T-BRI',
    'T-ELE',
    'T-GRI',
    'T-INT',
    'T-INT-O',
    'T-KS',
    'T-LAU',
    'T-LAU-O',
    'T-MUE',
    'T-RAT',
    'T-RJU',
    'T-VIC',
    'T-VIG',
  ]);
  // the tile counts of SETS.md
  const count = (set: string): number => [...manifest.rows.values()].filter((r) => r.sets.includes(set)).length;
  assert.equal(count('T-ELE'), 20);
  assert.equal(count('T-INT'), 211);
  assert.equal(count('T-LAU'), 192);
  assert.equal(count('T-RJU'), 345);
  assert.equal(count('T-INT-O'), 265);
  assert.equal(count('T-LAU-O'), 273);
  const row = manifest.rows.get('12/2137/1445')!;
  assert.equal(row.status, 200);
  assert.deepEqual([row.z, row.x, row.y], [12, 2137, 1445]);
  assert.ok(row.sets.includes('T-ELE') && row.sets.includes('T-INT'));
  assert.equal(row.file, path.join(REPOSITORY, 'spec', 'testdata', 'mapterhorn', '12', '2137', '1445.webp'));
});

test('a tile of the case sets is answered with its file, unchanged', async () => {
  const source = new PinnedSource(manifest, ['T-ELE']);
  assert.equal(source.rows().length, 20);
  const [tile] = await source.get([key('12/2137/1445')]);
  assert.equal(tile!.kind, 'bytes');
  const bytes = (tile as { bytes: Uint8Array }).bytes;
  const file = readFileSync(manifest.rows.get('12/2137/1445')!.file!);
  assert.equal(Buffer.compare(Buffer.from(bytes), file), 0);
  assert.equal(createHash('sha256').update(bytes).digest('hex'), manifest.rows.get('12/2137/1445')!.sha256);
  assert.deepEqual(source.requested, ['12/2137/1445']);
  assert.deepEqual(source.outside, []);
  assert.deepEqual(source.broken, []);
});

test('several tiles are answered in order, and each request is remembered', async () => {
  const source = new PinnedSource(manifest, ['T-ELE']);
  const tiles = await source.get([key('12/2136/1445'), key('12/2140/1448'), key('12/2136/1445')]);
  assert.deepEqual(
    tiles.map((t) => t.kind),
    ['bytes', 'bytes', 'bytes'],
  );
  assert.deepEqual(source.requested, ['12/2136/1445', '12/2140/1448', '12/2136/1445']);
  assert.equal((tiles[0] as { bytes: Uint8Array }).bytes.length, manifest.rows.get('12/2136/1445')!.bytes);
  assert.equal((tiles[1] as { bytes: Uint8Array }).bytes.length, manifest.rows.get('12/2140/1448')!.bytes);
  assert.deepEqual(await source.get([]), []);
});

test('a tile outside the case sets is not answered and is remembered, also when it belongs to another set', async () => {
  const source = new PinnedSource(manifest, ['T-ELE']);
  // 10/533/360 is in T-INT and other sets, not in T-ELE; 12/1/1 is in no set; 12/4096/1445 is no tile
  const tiles = await source.get([
    key('10/533/360'),
    key('12/2137/1445'),
    key('12/1/1'),
    key('10/533/360'),
    key('12/4096/1445'),
  ]);
  assert.deepEqual(
    tiles.map((t) => t.kind),
    ['failed', 'bytes', 'failed', 'failed', 'failed'],
  );
  assert.deepEqual(source.outside, ['10/533/360', '12/1/1', '12/4096/1445']);
  assert.equal(source.requested.length, 5);
  // with its set, the same tile is served
  const wider = new PinnedSource(manifest, ['T-ELE', 'T-INT']);
  assert.deepEqual(
    (await wider.get([key('10/533/360')])).map((t) => t.kind),
    ['bytes'],
  );
  assert.deepEqual(wider.outside, []);
});

test('with no set, every tile is outside', async () => {
  const source = new PinnedSource(manifest, []);
  assert.deepEqual(source.rows(), []);
  assert.deepEqual(
    (await source.get([key('12/2137/1445')])).map((t) => t.kind),
    ['failed'],
  );
  assert.deepEqual(source.outside, ['12/2137/1445']);
});

test('a set that the manifest does not have is an error', () => {
  assert.throws(
    () => new PinnedSource(manifest, ['T-ELE', 'T-NOWHERE']),
    /the tile set T-NOWHERE is not in spec\/testdata\/manifest\.csv/,
  );
});

test('a recorded 404 is answered as not published; a file that is not the manifest fails', async () => {
  const root = mkdtempSync(path.join(tmpdir(), 'sunshine-manifest-'));
  try {
    const dir = path.join(root, 'spec', 'testdata');
    const real = manifest.rows.get('12/2137/1445')!;
    mkdirSync(path.join(dir, 'mapterhorn', '12', '2137'), { recursive: true });
    cpSync(real.file!, path.join(dir, 'mapterhorn', '12', '2137', '1445.webp'));
    writeFileSync(path.join(dir, 'mapterhorn', '12', '2137', '1446.webp'), 'not the tile');
    writeFileSync(
      path.join(dir, 'manifest.csv'),
      [
        'z,x,y,status,bytes,sha256,sets',
        `12,2137,1445,200,${real.bytes},${real.sha256},T-A T-B`,
        '14,8549,5783,404,0,,T-A',
        `12,2137,1446,200,${real.bytes},${real.sha256},T-A`,
        `12,2137,1447,200,${real.bytes},${real.sha256},T-B`,
        '',
      ].join('\n'),
    );
    const small = readManifest(root);
    assert.equal(small.rows.size, 4);
    assert.deepEqual([...small.sets].sort(), ['T-A', 'T-B']);
    assert.equal(small.rows.get('14/8549/5783')!.file, null);
    const source = new PinnedSource(small, ['T-A']);
    const tiles = await source.get([
      key('14/8549/5783'),
      key('12/2137/1445'),
      key('12/2137/1446'),
      key('12/2137/1447'),
    ]);
    assert.deepEqual(
      tiles.map((t) => t.kind),
      ['not-published', 'bytes', 'failed', 'failed'],
    );
    assert.deepEqual(source.outside, ['12/2137/1447']);
    assert.equal(source.broken.length, 1);
    assert.match(source.broken[0]!, /the pinned tile 12\/2137\/1446 is not the file that manifest\.csv describes/);
    assert.throws(() => readPinnedTile(small.rows.get('14/8549/5783')!), /answered 404/);
    // a missing file of a row with status 200
    const b = new PinnedSource(small, ['T-B']);
    assert.deepEqual(
      (await b.get([key('12/2137/1447')])).map((t) => t.kind),
      ['failed'],
    );
    assert.equal(b.broken.length, 1);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('a manifest that is not what SETS.md describes is refused', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'sunshine-manifest-'));
  try {
    const file = path.join(root, 'spec', 'testdata', 'manifest.csv');
    mkdirSync(path.dirname(file), { recursive: true });
    const sha = 'a'.repeat(64);
    const refuse = (text: string, why: RegExp): void => {
      writeFileSync(file, text);
      assert.throws(() => readManifest(root), why, text);
    };
    refuse('z,x,y,status,sha256,sets\n', /the columns are/);
    refuse(`z,x,y,status,bytes,sha256,sets\n12,1,2,200,10,${sha}\n`, /7 columns/);
    refuse(`z,x,y,status,bytes,sha256,sets\n12,1,2,500,10,${sha},T-A\n`, /200 or 404/);
    refuse(`z,x,y,status,bytes,sha256,sets\n12,1.5,2,200,10,${sha},T-A\n`, /whole numbers/);
    refuse('z,x,y,status,bytes,sha256,sets\n12,1,2,200,10,,T-A\n', /has a sha256/);
    refuse(`z,x,y,status,bytes,sha256,sets\n12,1,2,200,10,${sha},\n`, /in no set/);
    refuse(`z,x,y,status,bytes,sha256,sets\n12,1,2,200,10,${sha},T-A\n12,1,2,200,10,${sha},T-B\n`, /two rows/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('every pinned file of the smallest set is the file that the manifest describes', () => {
  for (const row of new PinnedSource(manifest, ['T-ELE']).rows()) assert.equal(readPinnedTile(row).length, row.bytes);
});
