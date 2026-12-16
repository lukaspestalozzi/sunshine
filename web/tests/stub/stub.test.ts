import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { instanceOf, kindOf } from './kinds.ts';
import { webTestIds } from './test-ids.ts';

const WEB = fileURLToPath(new URL('../..', import.meta.url));

test('the vocabulary lists the web test ids, and each instance matches the pattern of its id', () => {
  const ids = webTestIds();
  assert.ok(ids.length > 100, `${ids.length} ids`);
  assert.ok(ids.some((t) => t.id === 'map'));
  assert.ok(ids.some((t) => t.id === 'search-result-<n>-title'));
  const instances = ids.map((t) => instanceOf(t.id));
  for (const [i, t] of ids.entries()) assert.match(instances[i] as string, new RegExp(t.pattern), t.id);
  assert.equal(new Set(instances).size, instances.length, 'no two elements carry the same id');
  assert.equal(instanceOf('search-result-<n>-title'), 'search-result-1-title');
  assert.equal(instanceOf('choice-option-<option>'), 'choice-option-option');
});

test('the kinds follow the contract of the elements (D8)', () => {
  assert.deepEqual(kindOf('map-screen'), { tag: 'div' });
  assert.equal(kindOf('settings-button').tag, 'button');
  assert.equal(kindOf('settings-back').tag, 'button');
  assert.equal(kindOf('date-dialog-ok').tag, 'button');
  assert.equal(kindOf('first-run-hint-got-it').tag, 'button');
  assert.equal(kindOf('search-result-1').tag, 'button');
  assert.equal(kindOf('search-result-1-title').tag, 'h1');
  assert.equal(kindOf('search-result-1-distance').tag, 'span');
  assert.deepEqual(kindOf('setting-keep-screen-on').attrs, { type: 'button', role: 'switch', 'aria-checked': 'false' });
  assert.deepEqual(kindOf('debug-switch-timings').attrs?.role, 'switch');
  assert.deepEqual(kindOf('setting-overlay-opacity'), {
    tag: 'input',
    attrs: { type: 'range', min: '0', max: '100', value: '50' },
  });
  assert.equal(kindOf('setting-overlay-opacity-value').tag, 'span');
  assert.equal(kindOf('custom-sun-shade-step').attrs?.type, 'range');
  assert.equal(kindOf('overlay-toggle').attrs?.role, 'radiogroup');
  assert.equal(kindOf('overlay-option-sun-shade').attrs?.role, 'radio');
  assert.equal(kindOf('choice-option-512-mib').attrs?.role, 'radio');
  assert.equal(kindOf('choice-dialog-cancel').tag, 'button');
  assert.deepEqual(kindOf('date-dialog'), { tag: 'dialog', attrs: { open: '' } });
  assert.equal(kindOf('search-field').attrs?.type, 'search');
  assert.equal(kindOf('search-clear').tag, 'button');
  assert.equal(kindOf('overlay-layer').tag, 'canvas');
  assert.equal(kindOf('time-tape').attrs?.role, 'slider');
  assert.equal(kindOf('settings-title').tag, 'h1');
  assert.equal(kindOf('settings-section-display').tag, 'h2');
  assert.equal(kindOf('setting-start-at').tag, 'button');
  assert.equal(kindOf('setting-start-at-note').tag, 'span');
  assert.equal(kindOf('clear-saved-message').tag, 'span');
});

test('the stub builds: a page of our own files only, with every web test id', () => {
  const out = mkdtempSync(path.join(tmpdir(), 'stub-'));
  try {
    const vite = path.join(WEB, 'node_modules', 'vite', 'bin', 'vite.js');
    const build = spawnSync(
      process.execPath,
      [vite, 'build', '--config', 'vite.stub.config.ts', '--outDir', out, '--logLevel', 'warn'],
      {
        cwd: WEB,
        encoding: 'utf8',
      },
    );
    assert.equal(build.status, 0, build.stderr + build.stdout);
    const html = readFileSync(path.join(out, 'index.html'), 'utf8');
    assert.match(html, /<html lang="en">/);
    assert.match(html, /<div id="stub"><\/div>/);
    const addresses = [...html.matchAll(/\s(?:src|href)="([^"]*)"/g)].map((m) => m[1] as string);
    assert.ok(addresses.length >= 1);
    for (const address of addresses) assert.match(address, /^\.\/assets\//, 'the page loads its own files only');
    const scripts = readdirSync(path.join(out, 'assets')).filter((f) => f.endsWith('.js'));
    assert.equal(scripts.length, 1);
    const script = readFileSync(path.join(out, 'assets', scripts[0] as string), 'utf8');
    for (const t of webTestIds())
      assert.ok(script.includes(JSON.stringify(t.id).slice(1, -1)), `the stub holds ${t.id}`);
    assert.ok(script.includes('__stub'));
    assert.ok(script.includes('__sunshineHarness'), 'the real platform reads the seed');
    assert.ok(script.includes('__sunshine'), 'the real hook is installed');
    assert.doesNotMatch(script, /https?:\/\/(?!www\.w3\.org\/)/, 'no address of another origin');
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});
