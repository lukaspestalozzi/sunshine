// The step definitions by their number (D6.2). A step file calls `defineStep` once per step; the
// runner finds the definition of the step that the vocabulary's matcher names.

import type { Capture } from './vocabulary.ts';
import type { World } from './world.ts';

export type { Capture };

export interface StepCall {
  /** The step's number in openspec/STEPS.md. */
  readonly number: number;
  /** The step's text as written, without its keyword. */
  readonly text: string;
  /** What the matcher read: `{ type, text }` for a parameter (the text as written, backticks included),
   *  `{ alt }` for the word chosen of `a/b`, `{ opt }` for an optional part, followed by the captures inside
   *  it when it is there. `params.ts` reads them. */
  readonly captures: readonly Capture[];
  /** The rows of the data table, the header row first; null without one. */
  readonly table: readonly (readonly string[])[] | null;
}

export type StepImpl = (world: World, call: StepCall) => Promise<void>;
export type Engine = 'chromium' | 'firefox' | 'webkit';

export interface StepOptions {
  /** The engines in which the step is available (D5.5); default all. In another engine the step fails: it is
   *  never skipped. */
  readonly engines?: readonly Engine[];
}

export interface Definition {
  readonly number: number;
  readonly impl: StepImpl;
  readonly engines: readonly Engine[] | null;
}

const definitions = new Map<number, Definition>();

/** Registers the web definition of a step. A definition does its action or reads its state once: the runner
 *  waits for idle after it and adds the settle second (section 5); a definition never waits and never sleeps. */
export function defineStep(number: number, impl: StepImpl, opts: StepOptions = {}): void {
  if (!Number.isInteger(number) || number < 1) throw new Error(`defineStep: ${number} is no step number`);
  if (definitions.has(number)) throw new Error(`defineStep: step ${number} is defined twice`);
  definitions.set(number, { number, impl, engines: opts.engines ?? null });
}

export function definitionOf(number: number): Definition | undefined {
  return definitions.get(number);
}

/** The numbers that have a definition, in ascending order. */
export function definedNumbers(): number[] {
  return [...definitions.keys()].sort((a, b) => a - b);
}

/** For unit tests of the registry only. */
export function clearDefinitions(): void {
  definitions.clear();
}
