// The self-test (D6.2): hand-written scenarios that run against the stub page, to show that each
// step definition passes when it should and fails when it should, and that the harness itself
// keeps section 5. This file reads the tags of such a scenario, stages the stub, and keeps the
// record of the steps that ran, for `--complete`.
//
// Tags of a self-test scenario:
//   @fails-at-<n>       the n-th step must fail and the steps before it pass; the scenario then
//                       counts as passed, and as failed if that step passes
//   @stage-<name>       runs tests/selftest/stage/<name>.js in the page after each launch
//   @step-limit-<n>s    the real-time limit of a step is n seconds instead of 60 (5.5), so that a
//                       scenario about the limit itself ends soon
//   @report-probe       the scenario runs apart, fails as written, and the self-test reads its
//                       report part: the part must name the step of `@fails-at-<n>`

import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { BrowserContext, Page } from '@playwright/test';
import type { Outcome } from './servers.ts';
import type { World, WorldPart } from './world.ts';

export interface SelftestTags {
  readonly failsAt: number | null;
  readonly stages: readonly string[];
  readonly stepLimitMs: number | null;
  readonly probe: boolean;
}

/** Reads the self-test's tags of a scenario; fails on one that is written wrongly. */
export function selftestTags(tags: readonly string[], steps: number): SelftestTags {
  let failsAt: number | null = null;
  let stepLimitMs: number | null = null;
  const stages: string[] = [];
  for (const tag of tags) {
    if (tag.startsWith('@fails-at-')) {
      const n = /^@fails-at-([1-9]\d*)$/.exec(tag);
      if (n === null) throw new Error(`${tag}: the tag is @fails-at-<n>, with the number of a step from 1`);
      if (failsAt !== null) throw new Error('a scenario has one @fails-at-<n>');
      failsAt = Number(n[1]);
      if (failsAt > steps) throw new Error(`${tag}: the scenario has ${steps} steps`);
    } else if (tag.startsWith('@stage-')) {
      const name = /^@stage-([a-z0-9][a-z0-9-]*)$/.exec(tag);
      if (name === null) throw new Error(`${tag}: the tag is @stage-<name>, in lower-case letters, digits and hyphens`);
      stages.push(name[1] as string);
    } else if (tag.startsWith('@step-limit-')) {
      const n = /^@step-limit-([1-9]\d*)s$/.exec(tag);
      if (n === null) throw new Error(`${tag}: the tag is @step-limit-<n>s, in whole seconds`);
      stepLimitMs = Number(n[1]) * 1000;
    }
  }
  return { failsAt, stages, stepLimitMs, probe: tags.includes('@report-probe') };
}

/** What a stage script may ask of the world, through `window.__selftest(command)` in the page: the
 *  mechanisms that the steps of later packages drive, so that the harness's own scenarios need none of them. */
export type SelftestCommand =
  /** Adds a rule for the requests to the search server whose text is `search`: an outcome, a delay or both. */
  | {
      readonly op: 'rule';
      readonly search: string;
      readonly outcome?: 'held' | 'network-error';
      readonly status?: number;
      readonly body?: string;
      readonly delayMs?: number;
    }
  /** Answers the held requests for that text now. */
  | { readonly op: 'release'; readonly search: string }
  /** The device goes offline or online, as a mechanism: requests fail at once. */
  | { readonly op: 'online'; readonly online: boolean };

/** The helper that a stage script calls: it keeps the page busy until the world has done what was asked, so
 *  that the step's wait for idle includes it. */
const PAGE_HELPER = `window.__stage = (command) => {
  const done = window.__stub.platform.busy.begin('a command of the self-test');
  return window.__selftest(command).finally(done);
};`;

/** The part of the world that stages the stub for a self-test scenario. */
export function staging(world: World, stageDir: string, names: readonly string[]): WorldPart {
  const scripts = names.map((name) => {
    const file = path.join(stageDir, `${name}.js`);
    try {
      return { name, source: readFileSync(file, 'utf8') };
    } catch {
      throw new Error(`@stage-${name}: there is no ${path.relative(path.dirname(stageDir), file)}`);
    }
  });
  const command = async (c: SelftestCommand): Promise<void> => {
    const filter = { kind: 'searches', text: 'search' in c ? c.search : null } as const;
    if (c.op === 'rule') {
      let outcome: Outcome | undefined;
      if (c.outcome === 'held') outcome = { kind: 'held' };
      else if (c.outcome === 'network-error') outcome = { kind: 'network-error' };
      else if (c.status !== undefined || c.body !== undefined) {
        outcome = {
          kind: 'answer',
          answer: { status: c.status ?? 200, headers: { 'Content-Type': 'text/plain' }, body: c.body ?? '' },
        };
      }
      world.servers.addRule({
        selector: { filter, next: null },
        ...(outcome === undefined ? {} : { outcome }),
        ...(c.delayMs === undefined ? {} : { delayMs: c.delayMs }),
      });
    } else if (c.op === 'release') await world.servers.release(filter);
    else if (c.op === 'online') world.servers.online = c.online;
    else throw new Error(`the self-test has no command ${JSON.stringify(c)}`);
  };
  return {
    async contextMade(context: BrowserContext) {
      await context.exposeBinding('__selftest', (_source, c: SelftestCommand) => command(c));
    },
    async afterLoad(page: Page) {
      await page.evaluate(PAGE_HELPER);
      for (const { name, source } of scripts) {
        try {
          await page.evaluate(`(async () => {\n${source}\n})()`);
        } catch (error) {
          throw new Error(
            `the stage script ${name}.js failed: ${error instanceof Error ? error.message : String(error)}`,
          );
        }
      }
    },
  };
}

/** What one worker of a self-test run saw: the steps that have a definition, and how often each step ran. */
export interface StepRecord {
  readonly defined: readonly number[];
  readonly ran: Readonly<Record<string, number>>;
  /** The failures that `@fails-at-<n>` expected, with their messages: whoever reads them sees whether each
   *  step failed for the reason that its scenario names. */
  readonly expected: readonly { readonly scenario: string; readonly step: string; readonly message: string }[];
}

/** Writes a worker's record; a later record of the same worker replaces it. */
export function writeRecord(dir: string, worker: string, record: StepRecord): void {
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, `steps-${worker}.json`), JSON.stringify(record));
}

export function readRecords(dir: string): StepRecord[] {
  let names: string[];
  try {
    names = readdirSync(dir);
  } catch {
    return [];
  }
  return names
    .filter((name) => /^steps-.*\.json$/.test(name))
    .sort()
    .map((name) => JSON.parse(readFileSync(path.join(dir, name), 'utf8')) as StepRecord);
}

/** `--complete`: the web steps of the vocabulary that have no definition, and those that have one and did
 *  not run in the self-test. Both empty: the self-test is complete. */
export function completeness(
  webSteps: readonly number[],
  records: readonly StepRecord[],
): { undefinedSteps: number[]; notRun: number[] } {
  const defined = new Set<number>();
  const ran = new Set<number>();
  for (const record of records) {
    for (const n of record.defined) defined.add(n);
    for (const [n, times] of Object.entries(record.ran)) if (times > 0) ran.add(Number(n));
  }
  return {
    undefinedSteps: webSteps.filter((n) => !defined.has(n)),
    notRun: webSteps.filter((n) => defined.has(n) && !ran.has(n)),
  };
}
