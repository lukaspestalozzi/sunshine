// Self-tests of the generator of the runnable copies (tools/generate-features.mjs, TEST-1,
// STEPS.md 2.7). The expected output of the fixture is in tools/test/fixtures/basic-features/.
//
// Run with: node --test "tools/test/*.test.mjs"

import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { FIXTURE_FEATURES, edit, fixture, read, run, write } from './helpers.mjs';

test('the fixture gives exactly the expected feature files, byte for byte', () => {
  const dir = fixture();
  const r = run('generate-features.mjs', ['--root', dir]);
  assert.equal(r.status, 0, r.out);
  const expected = readdirSync(FIXTURE_FEATURES).sort();
  assert.deepEqual(readdirSync(join(dir, 'build/features')).sort(), expected);
  for (const f of expected) {
    assert.equal(read(dir, `build/features/${f}`), readFileSync(join(FIXTURE_FEATURES, f), 'utf8'), f);
  }
});

test('the same specs give the same bytes, into any folder', () => {
  const dir = fixture();
  run('generate-features.mjs', ['--root', dir, 'out-a']);
  run('generate-features.mjs', ['--root', dir, 'out-b']);
  for (const f of ['basics.feature', 'platforms.feature'])
    assert.equal(read(dir, `out-a/${f}`), read(dir, `out-b/${f}`));
});

test('the tags it adds: @<ID>, @case for a case scenario, @timing for a step of 6.16', () => {
  const dir = fixture();
  run('generate-features.mjs', ['--root', dir]);
  const basics = read(dir, 'build/features/basics.feature');
  const platforms = read(dir, 'build/features/platforms.feature');
  assert.match(basics, /^@android @ios @web @DOM-4 @case\nScenario: Interlaken at noon on 21 December$/m);
  assert.match(platforms, /^@android @ios @web @DATA-1 @timing\nScenario: The altitude at a tile corner/m);
  assert.match(platforms, /^@web @WEB-1\nScenario: The page is not indexed$/m);
});

test('a manual check gets no runnable copy', () => {
  const dir = fixture();
  run('generate-features.mjs', ['--root', dir]);
  assert.doesNotMatch(read(dir, 'build/features/basics.feature'), /Manual check/);
  assert.doesNotMatch(read(dir, 'build/features/platforms.feature'), /Manual check/);
});

test('feature files of an earlier run that no spec gives any more are removed', () => {
  const dir = fixture();
  write(dir, 'build/features/gone.feature', 'Feature: gone\n');
  write(dir, 'build/features/notes.txt', 'kept\n');
  run('generate-features.mjs', ['--root', dir]);
  assert.equal(existsSync(join(dir, 'build/features/gone.feature')), false);
  assert.equal(existsSync(join(dir, 'build/features/notes.txt')), true);
});

test('a step and its data table are copied as written', () => {
  const dir = fixture();
  edit(dir, 'openspec/specs/basics/spec.md', '| Details | expanded |', '| Details | expanded \\| x |');
  run('generate-features.mjs', ['--root', dir]);
  assert.match(
    read(dir, 'build/features/basics.feature'),
    /^Given the stored settings are:\n\| setting \| value {4}\|\n\| Details \| expanded \\\| x \|$/m,
  );
});
