/**
 * How a step of STEPS.md section 6 is defined: `given`, `when` and `then` take the step's number
 * and its pattern exactly as STEPS.md writes it, and a handler. The pattern is expanded into the
 * Cucumber expressions that playwright-bdd matches (expand.ts), with the parameter types of
 * STEPS.md 3.2 and 3.3 registered under their own names (params.ts).
 *
 * Every step, whatever its handler does, ends as STEPS.md 5.2 and 4.7 require: the definitions wait
 * in real time until the app is idle, then fail the step on what fails every scenario.
 */
import { appendFileSync } from 'node:fs';
import { createBdd, defineParameterType, type DataTable } from 'playwright-bdd';
import { expand } from './expand';
import { test } from './fixtures';
import { PARAM_TYPES } from './params';
import type { ScenarioWorld } from './world';

for (const t of PARAM_TYPES) {
  defineParameterType({
    name: t.name,
    regexp: new RegExp(t.regexp),
    transformer: (s: string) => t.parse(s),
    useForSnippets: false,
  });
}

const { Given, When, Then } = createBdd(test);

/** What a handler gets, in the order of the pattern (expand.ts). */
export interface StepArgs {
  /** Each `{type}` parameter, parsed; undefined where its optional part is absent. */
  // The values' types follow the pattern; each handler names them where it takes them.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  p: any[];
  /** Each alternative word chosen (`is/are`, `on/off`, …). */
  alt: string[];
  /** Each optional part: whether the step text holds it. */
  opt: boolean[];
  /** The data table of a pattern that ends with `:`, its rows as objects by the header row. */
  rows: Record<string, string>[];
  /** The data table's header row (its column names); empty without a table. */
  header: string[];
  /** The step text as written. */
  text: string;
}

export type Handler = (w: ScenarioWorld, a: StepArgs) => Promise<void>;

/** The steps defined, by number: what the coverage test compares with STEPS.md section 6. */
export const DEFINED = new Map<number, string>();

function define(kind: 'Given' | 'When' | 'Then', num: number, pattern: string, handler: Handler): void {
  if (DEFINED.has(num)) throw new Error(`step ${num} is defined twice`);
  DEFINED.set(num, pattern);
  const register = kind === 'Given' ? Given : kind === 'When' ? When : Then;
  const hasTable = pattern.endsWith(':');
  for (const ex of expand(pattern)) {
    register(ex.expression, async ({ world, $step }, ...args: unknown[]) => {
      const table = hasTable ? (args.pop() as DataTable) : undefined;
      let k = 0;
      const p = ex.paramsPresent.map((present) => (present ? args[k++] : undefined));
      if (k !== args.length) throw new Error(`step ${num}: ${args.length} arguments for ${k} parameters`);
      const rows = table ? tableRows(table) : [];
      const header = table ? (table.raw()[0] ?? []) : [];
      world.stepIndex += 1;
      try {
        await handler(world, { p, alt: ex.alternatives, opt: ex.optionals, rows, header, text: $step.title });
        // STEPS.md 5.2: every step ends with the app idle; 4.7: then the checks of every scenario.
        await world.idle();
        await world.afterStep();
        logStep(num, $step.title, null);
      } catch (e) {
        logStep(num, $step.title, e);
        throw e;
      }
    });
  }
}

/**
 * With `SUNSHINE_BDD_STEP_LOG` set to a file, each step that runs appends a line to it (JSON: the
 * step's number, its text and its error or null): which definitions ran, and how they ended. Only
 * for the development of the definitions; it changes nothing else.
 */
function logStep(num: number, text: string, error: unknown): void {
  const file = process.env['SUNSHINE_BDD_STEP_LOG'];
  if (!file) return;
  const message =
    error === null
      ? null
      : String(error instanceof Error ? error.message : error)
          .split('\n')[0]!
          .slice(0, 300);
  appendFileSync(file, `${JSON.stringify({ num, text, error: message })}\n`);
}

/** A data table's rows by its header row (STEPS.md 2.3), cells as written (trimmed). */
function tableRows(t: DataTable): Record<string, string>[] {
  const raw = t.raw();
  const header = raw[0] ?? [];
  return raw.slice(1).map((r) => Object.fromEntries(header.map((h, i) => [h, r[i] ?? ''])));
}

export const given = (num: number, pattern: string, handler: Handler): void => define('Given', num, pattern, handler);
export const when = (num: number, pattern: string, handler: Handler): void => define('When', num, pattern, handler);
export const then = (num: number, pattern: string, handler: Handler): void => define('Then', num, pattern, handler);

/** A step that STEPS.md marks as available on the web but whose meaning cannot be met in one of
 *  the browsers: it fails with the reason, never passes. */
export function unavailable(what: string): never {
  throw new Error(`not available here: ${what}`);
}
