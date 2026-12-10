// Helpers of the self-tests of tools/. Each test works on its own copy of the fixture spec tree
// `tools/test/fixtures/basic/` in a temp folder, with the real `openspec/STEPS.md`, so that the
// step patterns that the tests use are the vocabulary's own.

import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after } from 'node:test';
import { fileURLToPath } from 'node:url';

export const TOOLS = fileURLToPath(new URL('..', import.meta.url));
export const REPO = join(TOOLS, '..');
export const FIXTURE = join(TOOLS, 'test/fixtures/basic');
export const FIXTURE_FEATURES = join(TOOLS, 'test/fixtures/basic-features');

const scratch = mkdtempSync(join(tmpdir(), 'tools-test-'));
after(() => rmSync(scratch, { recursive: true, force: true }));
let count = 0;

/** A fresh copy of the fixture with the real STEPS.md; returns its folder. */
export function fixture() {
  const dir = join(scratch, `f${++count}`);
  cpSync(FIXTURE, dir, { recursive: true });
  cpSync(join(REPO, 'openspec/STEPS.md'), join(dir, 'openspec/STEPS.md'));
  return dir;
}

export function read(dir, path) {
  return readFileSync(join(dir, path), 'utf8');
}

export function write(dir, path, text) {
  mkdirSync(dirname(join(dir, path)), { recursive: true });
  writeFileSync(join(dir, path), text);
}

/** Replaces text in a file; fails the test when the text is not there exactly once. */
export function edit(dir, path, from, to) {
  const text = read(dir, path);
  if (text.split(from).length !== 2) throw new Error(`edit: "${from}" is not in ${path} exactly once`);
  write(dir, path, text.replace(from, to));
}

/** Runs a script of tools/ with node; returns { status, out } with stdout and stderr together. */
export function run(script, args, cwd = REPO) {
  const r = spawnSync(process.execPath, [join(TOOLS, script), ...args], { cwd, encoding: 'utf8' });
  return { status: r.status, out: `${r.stdout}${r.stderr}` };
}
