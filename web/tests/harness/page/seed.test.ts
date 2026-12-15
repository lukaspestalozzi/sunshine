// The first part of the init script: it reads the load from the script's own text, not by a request. The
// function runs by its source in a V8 context that has a `window.location` and no way to send a request
// (no `XMLHttpRequest`, no `fetch`), as Playwright's WebKit leaves an init script: its synchronous request is
// not routed there (review R1).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import vm from 'node:vm';
import { makeSeed } from '../seed.ts';
import { DEFAULT_STATES, initScript } from './index.ts';
import { type PageLoad, readHarness } from './seed.ts';

const ORIGIN = 'https://sunshine.test';

function readIn(href: string, load: PageLoad): unknown {
  const url = new URL(href);
  const context = vm.createContext({ window: { location: { origin: url.origin, pathname: url.pathname } } });
  return vm.runInContext(
    `JSON.stringify((${readHarness.toString()})(${JSON.stringify(ORIGIN)}, ${JSON.stringify(load)}))`,
    context,
  );
}

const LOAD: PageLoad = {
  world: { ...DEFAULT_STATES, online: { online: false } },
  seed: makeSeed({ start: 1766314800000, horizons: [], recordOverlayColours: true }),
};

test("the app's page reads its load without a request", () => {
  assert.deepEqual(JSON.parse(readIn(`${ORIGIN}/`, LOAD) as string), LOAD);
  assert.deepEqual(JSON.parse(readIn(`${ORIGIN}/?x=1`, LOAD) as string), LOAD);
});

test("another page and the harness's own pages read nothing", () => {
  assert.equal(readIn('https://example.test/', LOAD), 'null');
  assert.equal(readIn('about:blank', LOAD), 'null');
  assert.equal(readIn(`${ORIGIN}/__harness/blank`, LOAD), 'null');
});

test('the init script holds its load and sends no request', () => {
  const script = initScript(ORIGIN, { world: DEFAULT_STATES, seed: LOAD.seed });
  assert.ok(script.includes(JSON.stringify({ world: DEFAULT_STATES, seed: LOAD.seed })), 'the load as JSON');
  assert.doesNotMatch(script, /XMLHttpRequest|fetch\(|__harness\/(?:world|seed)\.json/);
  // On a page of another origin the script ends before it installs anything.
  const context = vm.createContext({ window: { location: { origin: 'https://example.test', pathname: '/' } } });
  vm.runInContext(script, context);
  assert.equal(
    vm.runInContext('window.__sunshineHarness === undefined && window.__sunshineWorld === undefined', context),
    true,
  );
});
