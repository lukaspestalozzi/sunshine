/**
 * Spec 9.6: "the app itself, not only the case runner, shows at Interlaken on 21 December 2025, on
 * the pinned tiles of T-INT, the two sun periods of REF-60 in its headline."
 *
 * The app is the e2e build in the pinned Chromium, launched exactly as the scenarios launch it: the
 * scenario world (test/bdd/support/world.ts) with its simulated servers, which serve the pinned
 * tiles of `spec/testdata/` by `manifest.csv`, and its clock S. The place, the date, the zone, the
 * tile sets, the expected periods and the tolerance are read from the approved case
 * `spec/cases/ref-60/case.toml`, never copied. The world's own checks of every scenario apply
 * (STEPS.md 4.7): an error in the page or an elevation tile outside the case's sets fails the run.
 *
 * Not a scenario: its own Playwright config (playwright.ref60.config.ts) and `npm run test:ref60`,
 * so that the scenario report never sees it. It writes `test-results/ref60-headline.png` (the map
 * screen) and `test-results/ref60-headline.txt` (one line: PASS or FAIL, what the headline showed).
 */
import { rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { findCaseFolders, loadCase } from '../cases/engine/case-file';
import { readManifest } from '../cases/engine/tiles';
import { currentScreen, shownElement } from '../bdd/support/actions';
import { test } from '../bdd/support/fixtures';
import { addSettings } from '../bdd/support/storage-seed';
import { expectedPeriods, headlineProblem, readHeadline } from './headline';

const SPEC_DIR = fileURLToPath(new URL('../../../spec/', import.meta.url));
/** Relative to `web/`, where Playwright runs. */
const SCREENSHOT = resolve('test-results/ref60-headline.png');
const RESULT = resolve('test-results/ref60-headline.txt');
/** The map zoom of the scenarios on a point set (STEPS.md 7.6: the crosshair stays at the centre). */
const MAP_ZOOM = 12;
/** The launch's wall-clock time on the case's date: noon, as the scenarios' default start. */
const START = { h: 12, min: 0, s: 0 };

/** REF-60 as the approved case gives it. */
function ref60() {
  const manifest = readManifest(join(SPEC_DIR, 'testdata'));
  const folder = findCaseFolders(SPEC_DIR).find((f) => f.source === 'spec/cases/ref-60');
  if (folder === undefined) throw new Error('spec/cases/ref-60 not found');
  const c = loadCase(folder, manifest.sets);
  if (c.kind !== 'sun-periods') throw new Error(`spec/cases/ref-60 is of kind ${c.kind}, not sun-periods`);
  const lat = c.input['lat'] as number;
  const lon = c.input['lon'] as number;
  const date = c.input['date'] as string;
  const zone = c.input['zone'] as string;
  const toleranceMin = c.tolerance['boundary_minutes'];
  if (toleranceMin === undefined) throw new Error('spec/cases/ref-60 has no boundary_minutes');
  return {
    ref: c.ref,
    lat,
    lon,
    date,
    zone,
    dem: [...c.dem],
    expectedText: (c.expected['periods'] as string[][]).map((p) => p.join('–')).join(', '),
    expected: expectedPeriods(c.expected['periods'], date, zone),
    toleranceMin,
  };
}

/** `46.6863° N, 7.8632° E`: a `{position}` of STEPS.md 3.2. */
function written(lat: number, lon: number): string {
  return `${Math.abs(lat)}° ${lat < 0 ? 'S' : 'N'}, ${Math.abs(lon)}° ${lon < 0 ? 'W' : 'E'}`;
}

function writeResult(line: string): void {
  mkdirSync(dirname(RESULT), { recursive: true });
  writeFileSync(RESULT, `${line}\n`);
  console.log(line);
}

test('REF-60 in the headline of the app at Interlaken on 2025-12-21 (spec 9.6)', async ({ world: w }) => {
  test.setTimeout(900_000);
  // No result of an earlier run may stand for this one.
  rmSync(SCREENSHOT, { force: true });
  rmSync(RESULT, { force: true });
  const c = ref60();
  const where = `${written(c.lat, c.lon)} on ${c.date} (${c.zone}, pinned ${c.dem.join(', ')})`;
  const expectation = `expected ${c.expectedText}, ±${c.toleranceMin} min per boundary`;
  let headline: string | undefined;
  try {
    // Steps 1 and 22, then step 52 (`the app is launched showing … at map zoom 12`) as the
    // definitions do them; every step ends idle and with the checks of 4.7.
    const [y, m, d] = c.date.split('-').map(Number) as [number, number, number];
    w.zone = c.zone;
    w.setStart({ y, m, d, ...START }, undefined);
    w.terrain = { pinned: c.dem };
    addSettings(w, [{ setting: 'Last view', value: `${written(c.lat, c.lon)} at map zoom ${MAP_ZOOM}` }]);
    await w.launch();
    await w.idle();
    await w.afterStep();

    const screen = await currentScreen(w);
    if (screen !== 'map-screen') throw new Error(`the app shows ${screen ?? 'no screen'}, not the map screen`);
    const selected = (await w.selectedDate()).text;
    if (selected !== c.date) throw new Error(`the selected date is ${selected}, not ${c.date}`);
    const el = await shownElement(w, { kind: 'id', id: 'sunshine-headline', raw: '#sunshine-headline' });
    headline = await el.evaluate((e) => window.__sunshineBddHelpers!.visibleText(e));
    await w.requirePage().screenshot({ path: SCREENSHOT, animations: 'allow', caret: 'hide' });

    const problem = headlineProblem(readHeadline(headline, c.date, c.zone), c.expected, c.toleranceMin);
    if (problem !== undefined) throw new Error(problem);
    await w.afterStep();
    writeResult(`PASS ${c.ref}: the app's headline at ${where} is "${headline}"; ${expectation}`);
  } catch (e) {
    // The screen as it was when the check failed, where there is one.
    if (w.page !== undefined && !w.page.isClosed())
      await w.page
        .screenshot({ path: SCREENSHOT, animations: 'allow', caret: 'hide', timeout: 30_000 })
        .catch(() => undefined);
    const shown = headline === undefined ? 'no headline was read' : `the headline is "${headline}"`;
    const message = `FAIL ${c.ref}: at ${where} ${shown}: ${(e as Error).message.split('\n').join(' ')}; ${expectation}`;
    writeResult(message);
    throw new Error(message, { cause: e });
  }
});
