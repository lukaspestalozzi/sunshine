// The scenario runner (D6.2, QA-1): one Playwright test per scenario of the feature files, titled
// with the scenario's name inside a `describe` titled with the feature's name. Trust-critical
// (QA-8).
//
// Each step's text is matched with the matcher of the lint; the step that runs is therefore the
// step of openspec/STEPS.md. Around each step the runner does what section 5 says: the
// definition's action, the wait for idle, and for a σ step while the app runs an advance of S by
// 1 s. A step without a definition fails; nothing is skipped or pending.

import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { type Browser, selectors, type TestInfo, test } from '@playwright/test';
// The step definitions: one import per file of web/tests/steps/, written before the run.
import '../.cache/steps.ts';
import { TARGET_ENGINE, targetEngineScript } from './dom.ts';
import { type Feature, type FeatureScenario, type FeatureStep, readFeatures } from './gherkin.ts';
import { definedNumbers, definitionOf, type Engine } from './registry.ts';
import { FAILED_STEP, type FailedStep, plain, stepTitle } from './reporter.ts';
import { currentRun, FEATURES, SELFTEST, scenarioId } from './run.ts';
import { type SelftestTags, selftestTags, staging, writeRecord } from './selftest.ts';
import { matchStep, WEB } from './vocabulary.ts';
import { World } from './world.ts';

/** 5.5: the real-time limit of a step. */
const STEP_LIMIT_MS = 60_000;
/** 5.5: the limit of a step in the capabilities whose work is long, a whole `Sun & shade` day or a
 *  measurement. */
const LONG_STEP_LIMIT_MS = 300_000;
const LONG_CAPABILITIES: readonly string[] = ['sun-and-shade-overlay', 'performance'];
/** How long after its limit the runner ends a step whose definition has not ended by itself. */
const STEP_GRACE_MS = 5_000;

const run = currentRun();
const selftest = run.mode === 'selftest' || run.mode === 'probe';
const dist = selftest ? path.join(WEB, 'tests', 'stub', 'dist') : path.join(WEB, 'dist');
const version = (JSON.parse(readFileSync(path.join(WEB, 'package.json'), 'utf8')) as { version: string }).version;
const selected = run.select === null ? null : new Set(run.select);

/** How often each step's definition was called in this worker, for the self-test's `--complete`. */
const ran: Record<string, number> = {};
/** The failures that the self-test expected, with their messages. */
const expectedFailures: { scenario: string; step: string; message: string }[] = [];
const worlds = new Map<string, World>();
/** The step that each running test is at, for a test that Playwright ends at its own limit. */
const running = new Map<string, FailedStep>();
let engineRegistered = false;

function features(): Feature[] {
  if (!selftest) return existsSync(FEATURES) ? readFeatures(FEATURES) : [];
  const all = readFeatures(SELFTEST);
  if (run.feature === null) return all;
  const one = all.filter((feature) => path.basename(feature.file, '.feature') === run.feature);
  if (one.length === 0) throw new Error(`there is no feature file tests/selftest/${run.feature}.feature`);
  return one;
}

/** Whether the run's mode runs the scenario. */
function inMode(tags: readonly string[]): boolean {
  if (selftest) return tags.includes('@report-probe') === (run.mode === 'probe');
  if (tags.includes('@case')) return false; // The case runner reports the case scenarios.
  // A targeted run takes along the timing scenarios it names (scripts/scenarios.mjs); its project
  // `timing` runs them one after another.
  if (tags.includes('@timing')) return run.mode === 'timing' || run.part === 'targeted';
  return run.mode !== 'timing';
}

const messageOf = (error: unknown): string => plain(error instanceof Error ? error.message : String(error));

async function runStep(world: World, step: FeatureStep): Promise<void> {
  world.startStep();
  const body = async (): Promise<void> => {
    let failure: unknown = null;
    try {
      const { step: entry, captures } = matchStep(step.text);
      const definition = definitionOf(entry.number);
      if (definition === undefined) throw new Error(`step ${entry.number} has no web definition`);
      if (definition.engines !== null && !definition.engines.includes(world.engine)) {
        throw new Error(`step ${entry.number} is not available in ${world.engine} (D5.5)`);
      }
      ran[entry.number] = (ran[entry.number] ?? 0) + 1;
      await definition.impl(world, { number: entry.number, text: step.text, captures, table: step.table });
      await world.idle();
      const asked = world.takeSettleRequest();
      // 5.3: the settle second, while the app runs.
      if (world.running && (entry.s.settle === 'always' || (entry.s.settle === 'conditional' && asked))) {
        await world.clock.advance(1000);
      }
      await world.stepEnded();
    } catch (error) {
      failure = error;
    }
    world.takeSettleRequest();
    // 4.7: what the checks of every scenario found during this step.
    try {
      world.check();
    } catch (found) {
      throw failure === null ? found : new Error(`${messageOf(found)}\n${messageOf(failure)}`);
    }
    if (failure !== null) throw failure;
  };
  let timer: NodeJS.Timeout | undefined;
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error(`the step did not end within the real-time limit of ${world.stepLimitMs / 1000} s (5.5)`)),
      world.stepLimitMs + STEP_GRACE_MS,
    );
  });
  const work = body();
  // A step that the limit ended goes on in the background until the world is closed; what it then throws is
  // not a failure of another scenario.
  work.catch(() => {});
  try {
    await Promise.race([work, limit]);
  } finally {
    clearTimeout(timer);
  }
}

async function runScenario(
  feature: Feature,
  scenario: FeatureScenario,
  marks: SelftestTags,
  browser: Browser,
  engine: Engine,
  testInfo: TestInfo,
): Promise<void> {
  const stepLimitMs =
    marks.stepLimitMs ?? (LONG_CAPABILITIES.includes(feature.name) ? LONG_STEP_LIMIT_MS : STEP_LIMIT_MS);
  testInfo.setTimeout(scenario.steps.length * (stepLimitMs + STEP_GRACE_MS + 10_000) + 60_000);
  if (!engineRegistered) {
    await selectors.register(TARGET_ENGINE, { content: targetEngineScript() });
    engineRegistered = true;
  }
  const world = new World({
    browser,
    engine,
    scenario: {
      capability: feature.name,
      name: scenario.name,
      tags: scenario.tags,
      selftest,
      steps: scenario.steps.map((step) => step.text),
    },
    dist,
    version,
    stepLimitMs,
  });
  worlds.set(testInfo.testId, world);
  if (selftest) world.use(staging(world, path.join(SELFTEST, 'stage'), marks.stages));
  const failed = async (step: FailedStep): Promise<void> => {
    running.delete(testInfo.testId);
    await testInfo.attach(FAILED_STEP, { body: JSON.stringify(step), contentType: 'application/json' });
  };
  // The self-test expects the failure of `@fails-at-<n>`; the probe lets it fail as written.
  const expected = run.mode === 'selftest' ? marks.failsAt : null;
  for (const [i, step] of scenario.steps.entries()) {
    const index = i + 1;
    running.set(testInfo.testId, { index, text: step.text, message: 'the step did not end' });
    try {
      await test.step(stepTitle(index, step.keyword, step.text), () => runStep(world, step));
    } catch (error) {
      if (expected === index) {
        running.delete(testInfo.testId);
        expectedFailures.push({
          scenario: `${feature.name}: ${scenario.name}`,
          step: step.text,
          message: messageOf(error),
        });
        return;
      }
      await failed({ index, text: step.text, message: messageOf(error) });
      throw error;
    }
    if (expected === index) {
      const message = `the step passed, and the self-test expects it to fail (@fails-at-${index})`;
      await failed({ index, text: step.text, message });
      throw new Error(message);
    }
  }
  running.delete(testInfo.testId);
}

test.afterEach(async () => {
  const testInfo = test.info();
  // A scenario that Playwright ended at its own limit names the step it was at.
  const at = running.get(testInfo.testId);
  running.delete(testInfo.testId);
  if (at !== undefined && testInfo.status !== 'passed' && !testInfo.attachments.some((a) => a.name === FAILED_STEP)) {
    await testInfo.attach(FAILED_STEP, { body: JSON.stringify(at), contentType: 'application/json' });
  }
  const world = worlds.get(testInfo.testId);
  worlds.delete(testInfo.testId);
  await world?.dispose();
  if (run.records !== null)
    writeRecord(run.records, String(process.pid), { defined: definedNumbers(), ran, expected: expectedFailures });
});

for (const feature of features()) {
  test.describe(feature.name, () => {
    for (const scenario of feature.scenarios) {
      if (!inMode(scenario.tags)) continue;
      if (selected !== null && !selected.has(scenarioId(feature.name, scenario.name))) continue;
      const tags = [...new Set([...scenario.tags, ...(selftest ? ['@selftest'] : [])])];
      test(scenario.name, { tag: tags }, async ({ browser, browserName }, testInfo) => {
        const marks: SelftestTags = selftest
          ? selftestTags(scenario.tags, scenario.steps.length)
          : { failsAt: null, stages: [], stepLimitMs: null, probe: false };
        await runScenario(feature, scenario, marks, browser, browserName, testInfo);
      });
    }
  });
}
