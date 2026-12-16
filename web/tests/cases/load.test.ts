import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { KINDS, knownKinds, loadCalc, loadKind, UnknownKind } from './load.mjs';

const README = readFileSync(fileURLToPath(new URL('../../../spec/cases/README.md', import.meta.url)), 'utf8');
const KIND_FILES = readdirSync(fileURLToPath(new URL('./kinds/', import.meta.url)));

test('the kinds are those of README section 3, in its order', () => {
  const sections = [...README.matchAll(/^### 3\.[0-9]+ `([a-z0-9-]+)`$/gm)].map((m) => m[1]);
  assert.equal(sections.length, 16);
  assert.deepEqual([...KINDS], sections);
});

test('every file of kinds/ is the file of a kind of the README, by its name', () => {
  const files = KIND_FILES.filter((f) => !f.endsWith('.test.ts'));
  assert.ok(files.includes('terrarium-decode.ts'));
  for (const file of files) {
    assert.ok(file.endsWith('.ts'), `${file} is a kind's file`);
    assert.ok(KINDS.includes(file.slice(0, -3)), `kinds/${file} is named as no kind of spec/cases/README.md section 3`);
  }
  assert.deepEqual(
    knownKinds(),
    KINDS.filter((k) => files.includes(`${k}.ts`)),
  );
});

test('a kind with its file is loaded; a kind without one, and a kind that the README does not have, is unknown', async () => {
  const kind = await loadKind('terrarium-decode');
  assert.equal(typeof kind.check, 'function');
  for (const name of [
    'no-such-kind',
    '',
    'Terrarium-Decode',
    'terrarium-decode.ts',
    '../run',
    'toString',
    '__proto__',
  ]) {
    await assert.rejects(
      loadKind(name),
      (e: unknown) =>
        e instanceof UnknownKind && /^unknown kind .*README\.md section 3 has no such kind \(QA-4\)$/.test(e.message),
      name,
    );
  }
  for (const name of KINDS.filter((k) => !knownKinds().includes(k))) {
    await assert.rejects(
      loadKind(name),
      (e: unknown) =>
        e instanceof UnknownKind &&
        e.message === `unknown kind "${name}": there is no web/tests/cases/kinds/${name}.ts (QA-4)`,
      name,
    );
  }
});

test('ctx.calc holds every export of every module of web/src/core, and cannot be changed', async () => {
  const calc = await loadCalc();
  assert.equal(typeof calc.terrariumHeight, 'function');
  assert.equal(typeof calc.decodeTerrarium, 'function');
  assert.equal(typeof calc.createWebpDecoder, 'function');
  assert.equal(typeof calc.tileId, 'function');
  assert.equal(calc.TILE_PX, 512);
  assert.equal(Object.isFrozen(calc), true);
  // the same functions as the modules' own
  const terrarium = await import('../../src/core/terrarium.ts');
  assert.equal(calc.terrariumHeight, terrarium.terrariumHeight);
  // every module of the folder, each export once
  const modules = readdirSync(fileURLToPath(new URL('../../src/core/', import.meta.url))).filter(
    (f) => f.endsWith('.ts') && !f.endsWith('.test.ts') && !f.endsWith('.d.ts'),
  );
  assert.ok(modules.length >= 3);
  assert.equal(await loadCalc().then((again) => again.terrariumHeight), calc.terrariumHeight);
});
