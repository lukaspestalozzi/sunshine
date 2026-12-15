import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { Fields, MalformedCase, parseCase, parseColour, parseTileKey, readCase } from './case-file.ts';

const CASES = fileURLToPath(new URL('../../../spec/cases/', import.meta.url));

const GOOD = `ref = "REF-25"
description = "Terrarium decoding of three colours"
rules = ["TERR-1"]
kind = "terrarium-decode"
dem = []

[input]
rgb = ["#800000", "#823800", "#7FFF80"]

[expected]
heights_m = [0.0, 568.0, -0.5]

[tolerance]
# none: exact
`;

const malformed = (text: string, why: RegExp): void => {
  assert.throws(
    () => parseCase(text, 'x', '/x'),
    (error: unknown) => error instanceof MalformedCase && why.test(error.message),
    `${why}`,
  );
};

test('a case is read with every field of README section 1', () => {
  const c = parseCase(GOOD, 'ref-25', '/somewhere/ref-25');
  assert.equal(c.name, 'ref-25');
  assert.equal(c.dir, '/somewhere/ref-25');
  assert.equal(c.ref, 'REF-25');
  assert.equal(c.description, 'Terrarium decoding of three colours');
  assert.deepEqual(c.rules, ['TERR-1']);
  assert.equal(c.kind, 'terrarium-decode');
  assert.deepEqual(c.dem, []);
  assert.deepEqual(c.platforms, ['android', 'ios', 'web']);
  assert.deepEqual(c.input.strings('rgb'), ['#800000', '#823800', '#7FFF80']);
  assert.deepEqual({ ...c.expected }, { heights_m: [0, 568, -0.5] });
  assert.deepEqual({ ...c.tolerance }, {});
});

test('platforms may leave platforms out; a case of a generation has the ref ""', () => {
  const c = parseCase(
    GOOD.replace('ref = "REF-25"', 'ref = ""').replace(
      'dem = []',
      'dem = ["T-INT", "T-LAU"]\nplatforms = ["android", "ios"]',
    ),
    'x',
    '/x',
  );
  assert.equal(c.ref, '');
  assert.deepEqual(c.dem, ['T-INT', 'T-LAU']);
  assert.deepEqual(c.platforms, ['android', 'ios']);
});

test('every approved case is read', () => {
  const names = readdirSync(CASES).filter((n) => n !== 'README.md');
  assert.equal(names.length, 96);
  for (const name of names) {
    const c = readCase(path.join(CASES, name));
    assert.equal(c.name, name);
    assert.match(c.ref, /^REF-[0-9]+$/, name);
    assert.ok(name.startsWith(c.ref.toLowerCase()), `${name} starts with its ref ${c.ref}`);
    assert.ok(Object.keys(c.expected).length > 0, `${name} expects something`);
    assert.deepEqual(c.platforms, ['android', 'ios', 'web'], name);
  }
});

test('a malformed case is refused, with the reason', () => {
  malformed('ref = "REF-1', /no TOML/);
  malformed(GOOD.replace('ref = "REF-25"\n', ''), /has no ref/);
  malformed(GOOD.replace('rules = ["TERR-1"]\n', ''), /has no rules/);
  malformed(GOOD.replace('[tolerance]\n', ''), /has no tolerance/);
  malformed(GOOD.replace('[expected]\nheights_m = [0.0, 568.0, -0.5]\n', ''), /has no expected/);
  malformed(GOOD.replace('dem = []', 'dem = []\nnote = "x"'), /unknown field "note"/);
  malformed(GOOD.replace('ref = "REF-25"', 'ref = "ref-25"'), /ref must be/);
  malformed(GOOD.replace('ref = "REF-25"', 'ref = 25'), /ref must be/);
  malformed(GOOD.replace('"Terrarium decoding of three colours"', '""'), /description must be/);
  malformed(GOOD.replace('rules = ["TERR-1"]', 'rules = "TERR-1"'), /rules must be an array of strings/);
  malformed(GOOD.replace('rules = ["TERR-1"]', 'rules = ["terr 1"]'), /no rule id/);
  malformed(GOOD.replace('kind = "terrarium-decode"', 'kind = ["a"]'), /kind must be a string/);
  malformed(GOOD.replace('dem = []', 'dem = "T-INT"'), /dem must be an array of strings/);
  malformed(GOOD.replace('dem = []', 'dem = ["T-INT", "T-INT"]'), /names an entry twice/);
  malformed(GOOD.replace('dem = []', 'dem = []\nplatforms = ["web", "windows"]'), /no platform/);
  malformed(GOOD.replace('[input]\nrgb = ["#800000", "#823800", "#7FFF80"]', 'input = 3'), /\[input\] must be a table/);
  // the fields stand in the README's order
  malformed(
    GOOD.replace(
      'description = "Terrarium decoding of three colours"\nrules = ["TERR-1"]',
      'rules = ["TERR-1"]\ndescription = "Terrarium decoding of three colours"',
    ),
    /in the order/,
  );
  malformed(
    `${GOOD.replace('[expected]\nheights_m = [0.0, 568.0, -0.5]\n\n', '')}\n[expected]\nheights_m = [0.0, 568.0, -0.5]\n`,
    /in the order/,
  );
});

test('a folder without a case.toml is a malformed case', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'sunshine-case-'));
  try {
    assert.throws(
      () => readCase(dir),
      (e: unknown) => e instanceof MalformedCase && /no case\.toml/.test(e.message),
    );
    writeFileSync(path.join(dir, 'case.toml'), GOOD);
    assert.equal(readCase(dir).name, path.basename(dir));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a field is taken with its type, and another type makes the case malformed', () => {
  const f = new Fields(
    {
      lat: 46.5,
      zoom: 12,
      zone: 'Europe/Zurich',
      flag: true,
      azimuths: [0, 90.5],
      steps: [5, 10],
      names: ['a', 'b'],
      from: [46.6863, 7.8632],
      points: [
        [1, 2],
        [3, 4],
      ],
      when: new Date(0),
    },
    'input',
  );
  assert.equal(f.number('lat'), 46.5);
  assert.equal(f.integer('zoom'), 12);
  assert.equal(f.string('zone'), 'Europe/Zurich');
  assert.equal(f.boolean('flag'), true);
  assert.deepEqual(f.numbers('azimuths'), [0, 90.5]);
  assert.deepEqual(f.integers('steps'), [5, 10]);
  assert.deepEqual(f.strings('names'), ['a', 'b']);
  assert.deepEqual(f.tuple('from', 2), [46.6863, 7.8632]);
  assert.deepEqual(f.tuples('points', 2), [
    [1, 2],
    [3, 4],
  ]);
  assert.equal(f.numberOrNumbers('lat'), 46.5);
  assert.deepEqual(f.numberOrNumbers('azimuths'), [0, 90.5]);
  assert.deepEqual(f.value('names'), ['a', 'b']);
  const wrong = (take: () => unknown, why: RegExp): void => {
    assert.throws(take, (e: unknown) => e instanceof MalformedCase && why.test(e.message), `${why}`);
  };
  wrong(() => f.number('zone'), /input\.zone must be a number, found "Europe\/Zurich"/);
  wrong(() => f.integer('lat'), /input\.lat must be an integer/);
  wrong(() => f.string('lat'), /input\.lat must be a string/);
  wrong(() => f.boolean('lat'), /true or false/);
  wrong(() => f.numbers('names'), /an array of numbers/);
  wrong(() => f.numbers('lat'), /an array of numbers/);
  wrong(() => f.integers('azimuths'), /an array of integers/);
  wrong(() => f.strings('azimuths'), /an array of strings/);
  wrong(() => f.tuple('from', 3), /an array of 3 numbers/);
  wrong(() => f.tuples('points', 3), /arrays of 3 numbers/);
  wrong(() => f.tuples('from', 2), /arrays of 2 numbers/);
  wrong(() => f.numberOrNumbers('zone'), /a number or an array of numbers/);
  wrong(() => f.table('lat'), /a table/);
  wrong(() => f.tables('names'), /inline tables/);
  // an unquoted TOML date is no string
  wrong(() => f.string('when'), /input\.when must be a string/);
  wrong(() => f.number('missing'), /input\.missing is missing/);
});

test('numbers that TOML allows and a case cannot mean are refused', () => {
  const c = parseCase(GOOD.replace('rgb = ["#800000", "#823800", "#7FFF80"]', 'a = nan\nb = inf'), 'x', '/x');
  assert.throws(() => c.input.number('a'), MalformedCase);
  assert.throws(() => c.input.number('b'), MalformedCase);
  assert.throws(() => c.input.numbers('a'), MalformedCase);
  // an integer that a number cannot hold exactly
  malformed(GOOD.replace('rgb = ["#800000", "#823800", "#7FFF80"]', 'c = 9007199254740993'), /no TOML/);
});

test('the fields that nothing took are named, also inside tables; asking whether a field is there takes none', () => {
  const c = parseCase(
    GOOD.replace(
      'rgb = ["#800000", "#823800", "#7FFF80"]',
      'lat = 1.0\nlon = 2.0\nheight_pt = 850\n\n[input.terrain]\nground_m = 500.0\nplain_m = 0.0\nsectors = [\n  { from_m = 1.0, to_m = 2.0, colour = "red" },\n  { from_m = 3.0 },\n]',
    ),
    'x',
    '/x',
  );
  assert.deepEqual(c.input.names(), ['lat', 'lon', 'height_pt', 'terrain']);
  assert.equal(c.input.has('lat'), true);
  assert.equal(c.input.has('zone'), false);
  assert.deepEqual(c.input.unused(), ['input.lat', 'input.lon', 'input.height_pt', 'input.terrain']);
  c.input.number('lat');
  c.input.number('lon');
  const terrain = c.input.table('terrain');
  assert.deepEqual(c.input.unused(), [
    'input.height_pt',
    'input.terrain.ground_m',
    'input.terrain.plain_m',
    'input.terrain.sectors',
  ]);
  terrain.number('ground_m');
  const sectors = terrain.tables('sectors');
  for (const s of sectors) s.number('from_m');
  sectors[0]!.number('to_m');
  assert.deepEqual(c.input.unused(), ['input.height_pt', 'input.terrain.plain_m', 'input.terrain.sectors[0].colour']);
  c.input.integer('height_pt');
  terrain.number('plain_m');
  sectors[0]!.string('colour');
  assert.deepEqual(c.input.unused(), []);
});

test('a colour is #RRGGBB', () => {
  assert.deepEqual(parseColour('#823800'), [0x82, 0x38, 0x00]);
  assert.deepEqual(parseColour('#7FFF80'), [127, 255, 128]);
  assert.deepEqual(parseColour('#bc1780'), [0xbc, 0x17, 0x80]);
  for (const bad of ['823800', '#8238', '#82380000', '#82380G', ' #823800', 'rgb(1,2,3)', '']) {
    assert.throws(() => parseColour(bad), MalformedCase, bad);
  }
});

test('a tile key is z/x/y of a tile that the zoom has', () => {
  assert.deepEqual(parseTileKey('12/2137/1445'), { z: 12, x: 2137, y: 1445 });
  assert.deepEqual(parseTileKey('0/0/0'), { z: 0, x: 0, y: 0 });
  assert.deepEqual(parseTileKey('12/4095/0'), { z: 12, x: 4095, y: 0 });
  for (const bad of [
    '12/4096/0',
    '12/0/4096',
    '0/1/0',
    '12/2137',
    '12/2137/1445/1',
    '12/02137/1445',
    '-1/0/0',
    'a/b/c',
    '12/2137.5/1445',
  ]) {
    assert.throws(() => parseTileKey(bad), MalformedCase, bad);
  }
});
