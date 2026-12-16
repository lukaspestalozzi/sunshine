// biome-ignore-all lint/suspicious/noTemplateCurlyInString: the fixtures hold sources as text
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkSource, checkTree, importsOf, layerOf, tokenize } from './check-boundaries.mjs';

const PRODUCTION = new Set(['preact', '@preact/signals', '@jsquash/webp', '@material-symbols/svg-500']);

/** The findings of a fixture: the rule of each, in brackets, with its line. */
const rules = (file, source) =>
  checkSource(file, source, PRODUCTION).map((f) => /^(.+?):(\d+): \[(\w+)\]/.exec(f).slice(2).join(' '));
const clean = (file, source) => assert.deepEqual(checkSource(file, source, PRODUCTION), [], `${file}: ${source}`);
const one = (file, source, rule) => assert.deepEqual(rules(file, source), [rule], `${file}: ${source}`);

// --- reading sources ---

test('tokenize leaves comments out and tells strings, templates and regular expressions from code', () => {
  const tokens = tokenize(
    [
      "const a = 'window'; // fetch in a comment",
      '/* setTimeout',
      '   in a block */ const b = "document";',
      'const c = `text ${navigator.x + `inner ${self}`} more`;',
      'const d = /fetch\\/[/]x/g.test(a) ? 1 / 2 : a / b;',
    ].join('\n'),
  );
  const words = tokens.filter((t) => t.kind === 'word').map((t) => t.text);
  assert.deepEqual(words, [
    'const',
    'a',
    'const',
    'b',
    'const',
    'c',
    'navigator',
    'x',
    'self',
    'const',
    'd',
    'test',
    'a',
    'a',
    'b',
  ]);
  assert.deepEqual(
    tokens.filter((t) => t.kind === 'string').map((t) => t.text),
    ['window', 'document'],
  );
  assert.deepEqual(
    tokens.filter((t) => t.kind === 'regex').map((t) => t.text),
    ['/fetch\\/[/]x/g'],
  );
  assert.equal(tokens.find((t) => t.text === 'b').line, 3);
  assert.equal(tokens.find((t) => t.text === 'd').line, 5);
});

test('tokenize reads the closing tag of an element as code, not as a regular expression', () => {
  const words = tokenize('const x = <p><b>a</b>{window.y}</p>;')
    .filter((t) => t.kind === 'word')
    .map((t) => t.text);
  assert.ok(words.includes('window'));
});

test('importsOf finds every form of an import', () => {
  const found = importsOf(
    tokenize(
      [
        "import a from './a.ts';",
        "import { b,\n  type c } from './b.ts';",
        "import type { d } from './d.ts';",
        "import type e from './e.ts';",
        "import type from './type.ts';",
        "import * as f from 'pkg/sub';",
        "import './side.css';",
        "export * from './g.ts';",
        "export { h } from './h.ts';",
        "export type { i } from './i.ts';",
        "const j = await import('./j.ts');",
        'const k = await import(name);',
        "const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });",
        "const u = new URL('https://example.org/x');",
        'export const local = 1;',
        "const from = 'not an import';",
        "obj.import('./method.ts');",
      ].join('\n'),
    ),
  );
  assert.deepEqual(
    found.map((i) => [i.address, i.typeOnly, i.how]),
    [
      ['./a.ts', false, 'import'],
      ['./b.ts', false, 'import'],
      ['./d.ts', true, 'import'],
      ['./e.ts', true, 'import'],
      ['./type.ts', false, 'import'],
      ['pkg/sub', false, 'import'],
      ['./side.css', false, 'import'],
      ['./g.ts', false, 'export'],
      ['./h.ts', false, 'export'],
      ['./i.ts', true, 'export'],
      ['./j.ts', false, 'dynamic'],
      [null, false, 'dynamic'],
      ['./worker.ts', false, 'url'],
    ],
  );
});

test('layerOf gives each file its layer by its path', () => {
  assert.equal(layerOf('src/core/sun.ts'), 'core');
  assert.equal(layerOf('src/ui/map/MapView.tsx'), 'ui');
  assert.equal(layerOf('src/main.ts'), 'main');
  assert.equal(layerOf('src/worker.ts'), 'worker');
  assert.equal(layerOf('tests/harness/world.ts'), 'tests');
  assert.equal(layerOf('tests/selftest/stage/base-1.js'), 'tests');
  assert.equal(layerOf('src/other.ts'), 'outside');
  assert.equal(layerOf('src/helpers/x.ts'), 'outside');
  assert.equal(layerOf('src/vite-env.d.ts'), null);
  assert.equal(layerOf('src/generated/notices.json'), null);
  assert.equal(layerOf('src/ui/look/fonts.css'), null);
  assert.equal(layerOf('scripts/notices.mjs'), null);
});

// --- the import rules per layer ---

test('core imports only core', () => {
  clean('src/core/sun.ts', "import type { LatLon } from './types.ts';\nimport { toLocal } from './time.ts';");
  one('src/core/sun.ts', "import { x } from '../platform/types.ts';", '1 layer');
  one('src/core/sun.ts', "import type { Platform } from '../platform/types.ts';", '1 layer');
  one('src/core/sun.ts', "import { x } from '../data/scheduler.ts';", '1 layer');
  one('src/core/sun.ts', "import { x } from '../ui/App.tsx';", '1 layer');
});

test('platform imports core/types.ts, and the hook contract as types', () => {
  clean(
    'src/platform/net.ts',
    "import type { Instant } from '../core/types.ts';\nimport type { NetLogEntry } from '../testhook/contract.ts';\nimport { NetError } from './types.ts';",
  );
  one('src/platform/net.ts', "import { sunPosition } from '../core/sun.ts';", '1 layer');
  one('src/platform/net.ts', "import { x } from '../testhook/contract.ts';", '1 layer');
  one('src/platform/net.ts', "import { installHook } from '../testhook/install.ts';", '1 layer');
  for (const layer of ['data', 'engine', 'state', 'ui'])
    one('src/platform/net.ts', `import type { X } from '../${layer}/x.ts';`, '1 layer');
});

test('testhook imports core and platform, engine and state as types only, never ui', () => {
  clean(
    'src/testhook/install.ts',
    "import type { Instant } from '../core/types.ts';\nimport { harnessOf } from '../platform/index.ts';\nimport type { Works } from '../engine/works.ts';\nimport type { CameraController } from '../state/camera.ts';\nimport type { AppContext } from '../app/context.ts';",
  );
  one('src/testhook/install.ts', "import { createWorks } from '../engine/works.ts';", '1 layer');
  one('src/testhook/install.ts', "import { createCamera } from '../state/camera.ts';", '1 layer');
  one('src/testhook/install.ts', "import type { App } from '../ui/App.tsx';", '1 layer');
  one('src/testhook/install.ts', "import type { Scheduler } from '../data/scheduler.ts';", '1 layer');
});

test('data imports core and the platform types; the context as a type; never engine, state or ui', () => {
  clean(
    'src/data/scheduler.ts',
    "import { tileId } from '../core/types.ts';\nimport { NetError, type Platform } from '../platform/types.ts';\nimport type { AppContext } from '../app/context.ts';\nimport type { SimClock } from '../platform/clock-sim.ts';\nimport { signal } from '@preact/signals';",
  );
  one('src/data/scheduler.ts', "import { createPlatform } from '../platform/index.ts';", '1 layer');
  one('src/data/scheduler.ts', "import { composeApp } from '../app/compose.ts';", '1 layer');
  one('src/data/scheduler.ts', "import { AppContext } from '../app/context.ts';", '1 layer');
  for (const layer of ['engine', 'state', 'ui', 'testhook'])
    one('src/data/scheduler.ts', `import type { X } from '../${layer}/x.ts';`, '1 layer');
});

test('engine imports core, data and the platform types; never state or ui', () => {
  clean(
    'src/engine/point.ts',
    "import { altitude } from '../core/terrain.ts';\nimport type { ElevationStore } from '../data/elevation.ts';\nimport type { Platform } from '../platform/types.ts';",
  );
  one('src/engine/point.ts', "import type { CameraController } from '../state/camera.ts';", '1 layer');
  one('src/engine/point.ts', "import { App } from '../ui/App.tsx';", '1 layer');
});

test('state imports core, data, engine and the platform types; never ui', () => {
  clean(
    'src/state/camera.ts',
    "import { project } from '../core/earth.ts';\nimport type { SettingsStore } from '../data/settings.ts';\nimport type { PointService } from '../engine/point.ts';",
  );
  one('src/state/camera.ts', "import { MapView } from '../ui/map/MapView.tsx';", '1 layer');
  one('src/state/camera.ts', "import { installHook } from '../testhook/install.ts';", '1 layer');
});

test('ui imports every layer above it, the platform only through its types', () => {
  clean(
    'src/ui/pages/SettingsPage.tsx',
    [
      "import { formatClock } from '../../core/time.ts';",
      "import { label } from '../../data/settings-format.ts';",
      "import type { PointService } from '../../engine/point.ts';",
      "import type { Router } from '../../state/router.ts';",
      "import type { Platform } from '../../platform/types.ts';",
      "import type { AppContext } from '../../app/context.ts';",
      "import type { HarnessSeed } from '../../testhook/contract.ts';",
      "import notices from '../../generated/notices.json';",
      "import './settings.css';",
      "import icon from '@material-symbols/svg-500/rounded/settings.svg?raw';",
      "import { useApp } from '../look/context.ts';",
    ].join('\n'),
  );
  one('src/ui/App.tsx', "import { createPlatform } from '../platform/index.ts';", '1 layer');
  one('src/ui/App.tsx', "import { composeApp } from '../app/compose.ts';", '1 layer');
  one('src/ui/App.tsx', "import { installHook } from '../testhook/install.ts';", '1 layer');
});

test('app composes the layers below ui', () => {
  clean(
    'src/app/compose.ts',
    "import type { Platform } from '../platform/types.ts';\nimport { installHook } from '../testhook/install.ts';\nimport { createScheduler } from '../data/scheduler.ts';\nimport { createWorks } from '../engine/works.ts';\nimport { createRouter } from '../state/router.ts';\nimport type { AppContext } from './context.ts';",
  );
  one('src/app/compose.ts', "import { App } from '../ui/App.tsx';", '1 layer');
});

test('main.ts imports anything of src; worker.ts only core and the compute worker', () => {
  clean(
    'src/main.ts',
    "import { createPlatform } from './platform/index.ts';\nimport { composeApp } from './app/compose.ts';\nimport { App } from './ui/App.tsx';\nimport { render } from 'preact';",
  );
  clean('src/main.ts', "const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });");
  clean(
    'src/worker.ts',
    "import { serve } from './engine/compute-worker.ts';\nimport { tileId } from './core/types.ts';",
  );
  one('src/worker.ts', "import { createPlatform } from './platform/index.ts';", '1 layer');
  one('src/worker.ts', "import { createScheduler } from './data/scheduler.ts';", '1 layer');
  one('src/worker.ts', "import type { Jobs } from './engine/compute-api.ts';", '1 layer');
});

test('only main.ts names the worker entry; a folder or an asset as an address is free', () => {
  one('src/engine/compute-client.ts', "const w = new URL('../worker.ts', import.meta.url);", '1 layer');
  clean('src/ui/look/fonts.ts', "const font = new URL('./atkinson.woff2', import.meta.url);");
  clean('tests/stub/stub.test.ts', "const web = fileURLToPath(new URL('../..', import.meta.url));");
});

test('a file under src/ outside the layers is a finding', () => {
  assert.deepEqual(rules('src/helpers.ts', 'export const a = 1;'), ['1 layer']);
  assert.deepEqual(rules('src/util/x.ts', "import { a } from '../core/types.ts';"), ['1 layer', '1 layer']);
});

test('tests import only the shared types, the formats, the contract and the spec tools', () => {
  clean(
    'tests/harness/world.ts',
    [
      "import type { LatLon } from '../../src/core/types.ts';",
      "import { toEntries } from '../../src/data/settings-format.ts';",
      "import { PLACE_DB } from '../../src/data/places-format.ts';",
      "import type { TestHook } from '../../src/testhook/contract.ts';",
      "import { matchStep } from '../../../tools/spec/lib/steps-doc.mjs';",
      "import { test } from '@playwright/test';",
      "import { readFileSync } from 'node:fs';",
      "import { geo } from './geo.ts';",
    ].join('\n'),
  );
  one('tests/harness/world.ts', "import { project } from '../../src/core/earth.ts';", '1 layer');
  one('tests/harness/world.ts', "import { createSettings } from '../../src/data/settings.ts';", '1 layer');
  one('tests/harness/world.ts', "import type { Platform } from '../../src/platform/types.ts';", '1 layer');
  one('tests/harness/world.ts', "import { installHook } from '../../src/testhook/install.ts';", '1 layer');
  one('tests/steps/map.ts', "import { App } from '../../src/ui/App.tsx';", '1 layer');
  one('tests/harness/world.ts', "import { lint } from '../../../tools/spec/lint.mjs';", '1 layer');
  one('tests/harness/world.ts', "import { x } from '../../../android/x.ts';", '1 layer');
});

test('the case runner and the proof also import core; the stub the platform and the hook; a test the decoders', () => {
  clean('tests/cases/sun.ts', "import { sunPosition } from '../../src/core/sun.ts';");
  clean(
    'tests/proof/wrong-calculation.test.ts',
    "import { terrariumHeight } from '../../src/core/terrarium.ts';\nimport { run } from '../cases/run.ts';",
  );
  one('tests/cases/sun.ts', "import { createScheduler } from '../../src/data/scheduler.ts';", '1 layer');
  clean(
    'tests/stub/main.ts',
    "import { createPlatform } from '../../src/platform/index.ts';\nimport { installHook } from '../../src/testhook/install.ts';",
  );
  one('tests/stub/main.ts', "import { App } from '../../src/ui/App.tsx';", '1 layer');
  clean(
    'tests/harness/terrain.test.ts',
    "import { createWebpDecoder } from '../../src/core/webp.ts';\nimport { decodeTerrarium } from '../../src/core/terrarium.ts';",
  );
  one('tests/harness/terrain.ts', "import { createWebpDecoder } from '../../src/core/webp.ts';", '1 layer');
  one('tests/harness/terrain.test.ts', "import { altitude } from '../../src/core/terrain.ts';", '1 layer');
});

test('the fake platform is for unit tests only', () => {
  clean(
    'src/data/scheduler.test.ts',
    "import { createFakePlatform } from '../platform/testing.ts';\nimport { createScheduler } from './scheduler.ts';",
  );
  clean('src/core/sun.test.ts', "import { createFakePlatform } from '../platform/testing.ts';");
  clean('src/platform/busy.ts', "import type { FakePlatform } from './testing.ts';");
  one('src/data/scheduler.ts', "import { createFakePlatform } from '../platform/testing.ts';", '1 layer');
  one('src/data/scheduler.ts', "import type { FakePlatform } from '../platform/testing.ts';", '1 layer');
  one('src/main.ts', "import { createFakePlatform } from './platform/testing.ts';", '1 layer');
  one('tests/harness/world.ts', "import { createFakePlatform } from '../../src/platform/testing.ts';", '1 layer');
});

test('a unit test keeps to its layer otherwise, and may use the spec tools', () => {
  one('src/core/sun.test.ts', "import { createScheduler } from '../data/scheduler.ts';", '1 layer');
  clean(
    'src/ui/testids.test.ts',
    "import { loadVocabulary } from '../../../tools/spec/lib/steps-doc.mjs';\nimport { execFileSync } from 'node:child_process';",
  );
  one('src/ui/testids.ts', "import { loadVocabulary } from '../../../tools/spec/lib/steps-doc.mjs';", '1 layer');
});

// --- addresses and packages ---

test('a relative address names its file with its extension, and a dynamic import is a literal', () => {
  one('src/core/sun.ts', "import { a } from './time';", '1 extension');
  one('src/core/sun.ts', "export * from './time';", '1 extension');
  one('src/ui/App.tsx', 'const m = await import(name);', '1 import');
  clean('src/ui/App.tsx', "const m = await import('./pages/SettingsPage.tsx');");
  one('src/ui/App.tsx', "import a from '/src/core/types.ts';", '1 import');
  one('src/ui/App.tsx', "import a from 'https://cdn.example/x.js';", '1 import');
});

test('core, platform and testhook import no package, but core/webp.ts the decoder', () => {
  one('src/core/sun.ts', "import { signal } from '@preact/signals';", '1 package');
  one('src/platform/net.ts', "import { h } from 'preact';", '1 package');
  one('src/testhook/install.ts', "import { h } from 'preact';", '1 package');
  clean('src/core/webp.ts', "import decode, { init } from '@jsquash/webp/decode.js';");
  one('src/core/terrarium.ts', "import decode from '@jsquash/webp/decode.js';", '1 package');
  one('src/core/webp.ts', "import { h } from 'preact';", '1 package');
});

test('the page imports production dependencies only, and no Node module; a test imports any', () => {
  clean(
    'src/ui/App.tsx',
    "import { render } from 'preact';\nimport { signal } from '@preact/signals';\nimport { jsx } from 'preact/jsx-runtime';",
  );
  one('src/ui/App.tsx', "import fc from 'fast-check';", '1 package');
  one('src/data/photon.ts', "import { parse } from 'smol-toml';", '1 package');
  one('src/data/photon.ts', "import { readFileSync } from 'node:fs';", '1 package');
  one('src/core/webp.ts', "import { readFileSync } from 'node:fs';", '1 package');
  clean(
    'src/core/sun.test.ts',
    "import fc from 'fast-check';\nimport assert from 'node:assert/strict';\nimport { test } from 'node:test';",
  );
  clean('tests/cases/run.ts', "import { parse } from 'smol-toml';\nimport { readFileSync } from 'node:fs';");
});

// --- the globals of the seam ---

const DOORS = [
  ['window.innerWidth;', 'window'],
  ['globalThis.setTimeout(f, 1);', 'globalThis'],
  ['self.postMessage(1);', 'self'],
  ['navigator.onLine;', 'navigator'],
  ["fetch('https://a.example/');", 'fetch'],
  ['new XMLHttpRequest();', 'XMLHttpRequest'],
  ["new WebSocket('wss://a.example');", 'WebSocket'],
  ["new Worker(new URL('./x.ts', import.meta.url));", 'new Worker'],
  ['setTimeout(() => {}, 100);', 'setTimeout'],
  ['clearTimeout(id);', 'clearTimeout'],
  ['setInterval(tick, 1000);', 'setInterval'],
  ['clearInterval(id);', 'clearInterval'],
  ['requestAnimationFrame(draw);', 'requestAnimationFrame'],
  ['cancelAnimationFrame(id);', 'cancelAnimationFrame'],
  ['requestIdleCallback(work);', 'requestIdleCallback'],
  ['const t = Date.now();', 'Date.now'],
  ['const d = new Date();', 'new Date()'],
  ['const d = new Date;', 'new Date()'],
  ['const s = Date();', 'new Date()'],
  ['const t = performance.now();', 'performance'],
  ["localStorage.getItem('a');", 'localStorage'],
  ["sessionStorage.getItem('a');", 'sessionStorage'],
  ["indexedDB.open('a');", 'indexedDB'],
  ['const r = Math.random();', 'Math.random'],
  ['const s = AbortSignal.timeout(500);', 'AbortSignal.timeout'],
];

test('outside platform/ no source uses a door of the platform', () => {
  for (const layer of ['core', 'testhook', 'data', 'engine', 'state', 'ui', 'app']) {
    for (const [source, name] of DOORS) {
      const findings = checkSource(`src/${layer}/x.ts`, source, PRODUCTION).filter((f) => f.includes('[global]'));
      assert.equal(findings.length, 1, `${layer}: ${source}: ${findings.join(' | ')}`);
      assert.ok(findings[0].includes(`\`${name}\``), findings[0]);
    }
  }
});

test('platform/ may use every door, and so may a unit test', () => {
  for (const [source] of DOORS) {
    clean('src/platform/x.ts', source);
    clean('src/data/x.test.ts', source);
  }
});

test('document belongs to ui/ and to main.ts; Intl to core/time.ts', () => {
  clean('src/ui/App.tsx', "document.getElementById('app');");
  clean('src/main.ts', "render(app, document.getElementById('app'));");
  for (const layer of ['core', 'data', 'engine', 'state', 'testhook', 'app'])
    one(`src/${layer}/x.ts`, "document.querySelector('a');", '1 global');
  clean('src/core/time.ts', "const f = new Intl.DateTimeFormat('en-GB', { timeZone: id });");
  one('src/core/sun.ts', 'const f = new Intl.DateTimeFormat();', '1 global');
  one('src/ui/panel/TimeChip.tsx', 'const f = new Intl.DateTimeFormat();', '1 global');
  one('src/ui/App.tsx', 'window.innerWidth;', '1 global');
});

test('main.ts starts the workers; worker.ts is the worker and measures its own work', () => {
  clean(
    'src/main.ts',
    "createPlatform({ spawnWorker: () => new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }) });",
  );
  one('src/main.ts', 'setTimeout(start, 0);', '1 global');
  one('src/main.ts', 'window.onload = start;', '1 global');
  clean(
    'src/worker.ts',
    'self.onmessage = (e) => handle(e.data, (m) => self.postMessage(m), () => performance.now());',
  );
  one('src/worker.ts', "fetch('https://a.example');", '1 global');
  one('src/worker.ts', 'setTimeout(f, 1);', '1 global');
  one('src/worker.ts', 'const t = Date.now();', '1 global');
});

test('what comes from the Platform object, and what only has the name of a global, is no finding', () => {
  clean(
    'src/data/scheduler.ts',
    [
      "const id = ctx.platform.clock.setTimeout(retry, 2000, 'retry');",
      'platform.clock.clearTimeout(id);',
      'const now = clock.now();',
      'const worker = platform.workers.spawn();',
      'platform.frames.request(draw);',
      'const at = new Date(instant).toISOString();',
      'const d = new Date(2025, 11, 21);',
      'const utc = Date.UTC(2025, 11, 21);',
      'const p = Date.parse(text);',
      'const m = Math.max(1, Math.floor(x));',
      'let w: PlatformWorker | null = null;',
      "const text = 'window fetch setTimeout Date.now()';",
      'const t = `${n} ms until fetch`;',
      '// setTimeout(f, 1) and window in a comment',
      '/* fetch(url) in a block comment */',
      'const re = /fetch|window/;',
      'event?.performance;',
      'const fake = { fetch: f, performance: p, navigator: undefined };',
      'interface Host { fetch(url: string): Promise<Response>; setTimeout(fn: () => void, ms: number): number; performance?: number }',
      'const host = { setTimeout(fn, ms) { return 1; } };',
    ].join('\n'),
  );
});

test('a global in a condition, a call or a value is a finding, also beside a member of the same name', () => {
  one('src/data/x.ts', 'const w = online ? window : null;', '1 global');
  one('src/data/x.ts', 'const host = { fetch: fetch };', '1 global');
  one('src/data/x.ts', "if (typeof window !== 'undefined') go();", '1 global');
  one('src/data/x.ts', 'run(\n  setTimeout,\n);', '2 global');
  one('src/data/x.ts', 'const p = `took ${performance.now()} ms`;', '1 global');
  one('src/state/x.ts', 'wait(() => setTimeout(done, 250));', '1 global');
});

// --- tests run as written ---

const NOT_RUN = [
  "test.skip('a', () => {});",
  "test.fixme('a', () => {});",
  "test.fail('a', () => {});",
  "test.only('a', () => {});",
  "test.todo('a');",
  "it.only('a', () => {});",
  "describe.only('a', () => {});",
  "describe.skip('a', () => {});",
  "test.describe.only('a', () => {});",
  "test.describe.skip('a', () => {});",
  "test.describe.fixme('a', () => {});",
  "test('a', (t) => { t.skip(); });",
  "test('a', (t) => { t.todo('later'); });",
  "test('a', { skip: true }, () => {});",
  "test('a', { skip: 'no browser' }, () => {});",
  "test('a', { todo: true }, () => {});",
  "test('a', { timeout: 5, skip }, () => {});",
  "test('a', {\n  todo,\n}, () => {});",
  'test.skip(({ browserName }) => browserName !== "chromium");',
];

test('no test is skipped, pending, expected to fail or run alone, in src/ and in tests/', () => {
  for (const file of [
    'src/core/sun.test.ts',
    'tests/harness/runner.spec.ts',
    'tests/steps/base.ts',
    'tests/selftest/stage/base-1.js',
  ]) {
    for (const source of NOT_RUN) {
      const found = checkSource(file, source, PRODUCTION);
      assert.equal(found.length, 1, `${file}: ${source}: ${found.join(' | ')}`);
      assert.match(found[0], /\[test\].*QA-3/);
    }
  }
});

test('what only looks like it is no finding', () => {
  clean(
    'tests/harness/runner.spec.ts',
    [
      "assert.fail('must not happen');",
      "test('only the first', () => {});",
      "test('skip nothing', () => {});",
      'const forbidOnly = true;',
      'const onlyThese = list.filter(Boolean);',
      '// test.only in a comment, { skip: true }',
      "const text = 'test.skip';",
      'function skip(n) { return n; }',
      'const todo = 1;',
      'reject(new Error(`no ${a.fail}`));',
    ].join('\n'),
  );
});

// --- the whole tree and the command ---

function tree(files) {
  const root = mkdtempSync(path.join(tmpdir(), 'boundaries-'));
  for (const [file, text] of Object.entries({
    'package.json': '{ "dependencies": { "preact": "11.3.0" }, "devDependencies": { "fast-check": "4.11.0" } }',
    ...files,
  })) {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFileSync(path.join(root, file), text);
  }
  return root;
}

test('checkTree reads src/ and tests/, takes the production dependencies from package.json and leaves built files out', () => {
  const root = tree({
    'src/core/types.ts': 'export type Instant = number;',
    'src/core/sun.ts': "import type { Instant } from './types.ts';\nexport const now = (): Instant => Date.now();",
    'src/ui/App.tsx': "import { render } from 'preact';\nimport fc from 'fast-check';",
    'src/generated/notices.json': '[]',
    'src/ui/look/fonts.css': 'body { color: red }',
    'tests/harness/world.ts': "import { sunPosition } from '../../src/core/sun.ts';",
    'tests/stub/dist/assets/index.js': 'window.setTimeout(() => {}, 1); test.only();',
    'tests/.features/a.feature': 'Feature: a',
    'scripts/tool.mjs': 'setTimeout(() => {}, 1);',
    'node_modules/pkg/index.js': 'test.only();',
  });
  try {
    const { files, findings } = checkTree(root);
    assert.equal(files, 4);
    assert.deepEqual(
      findings.map((f) => f.replace(/\].*$/, ']')),
      ['src/core/sun.ts:2: [global]', 'src/ui/App.tsx:2: [package]', 'tests/harness/world.ts:1: [layer]'],
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('the command prints the findings and exits with 1; without findings with 0; with a wrong option with 2', () => {
  const script = fileURLToPath(new URL('./check-boundaries.mjs', import.meta.url));
  const run = (...args) => spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' });
  const bad = tree({ 'src/core/sun.ts': 'export const now = () => Date.now();' });
  const good = tree({ 'src/core/sun.ts': 'export const noon = 12;' });
  try {
    const failing = run('--root', bad);
    assert.equal(failing.status, 1);
    assert.match(
      failing.stdout,
      /^src\/core\/sun\.ts:1: \[global\] `Date\.now` outside platform\/: time comes from Platform\.clock \(D3, D5\)\n/,
    );
    assert.match(failing.stdout, /1 finding in 1 files/);
    const passing = run('--root', good);
    assert.equal(passing.status, 0);
    assert.match(passing.stdout, /1 files, no finding/);
    assert.equal(run('--nonsense').status, 2);
    assert.equal(run('--root', path.join(bad, 'missing')).status, 2);
  } finally {
    rmSync(bad, { recursive: true, force: true });
    rmSync(good, { recursive: true, force: true });
  }
});

test('the sources of this project pass', () => {
  const root = fileURLToPath(new URL('..', import.meta.url));
  assert.deepEqual(checkTree(root).findings, []);
});
