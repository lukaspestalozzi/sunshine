// A parser for exactly what `tools/spec/generate.mjs` writes (openspec/STEPS.md 2.7, D6.2): a
// comment line, `Feature:`, and per scenario a blank line, a tag line, `Scenario:`, step lines and
// data table lines, all without indentation. Anything else is an error, so a feature file that
// the runner would read differently from the generator never runs.

import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { splitTableRow } from '../../../tools/spec/lib/markdown.mjs';

export type Keyword = 'Given' | 'When' | 'Then' | 'And';

export interface FeatureStep {
  readonly keyword: Keyword;
  /** The step's text exactly as written, without its keyword. */
  readonly text: string;
  /** The rows of its data table, the header row first; null without a table. */
  readonly table: readonly (readonly string[])[] | null;
  readonly line: number;
}

export interface FeatureScenario {
  readonly name: string;
  /** With their `@`, in the order written. */
  readonly tags: readonly string[];
  readonly steps: readonly FeatureStep[];
  readonly line: number;
}

export interface Feature {
  /** The capability: the text after `Feature:`. */
  readonly name: string;
  readonly file: string;
  readonly scenarios: readonly FeatureScenario[];
}

const STEP = /^(Given|When|Then|And) (.+)$/;
const TAG = /^@[^\s@]+$/;

export function parseFeature(text: string, file: string): Feature {
  const lines = text.split('\n');
  if (lines[lines.length - 1] === '') lines.pop();
  let name: string | null = null;
  const scenarios: { name: string; tags: string[]; steps: FeatureStep[]; line: number }[] = [];
  let tags: string[] | null = null;
  let current: (typeof scenarios)[number] | null = null;
  let step: { keyword: Keyword; text: string; table: string[][] | null; line: number } | null = null;
  const wrong = (at: number, reason: string): Error => new Error(`${file}:${at}: ${reason}`);
  for (const [i, line] of lines.entries()) {
    const at = i + 1;
    if (line !== line.trimEnd() || /^\s/.test(line)) {
      throw wrong(at, 'a line has no indentation and no trailing white space');
    }
    if (name === null) {
      if (line.startsWith('#') || line === '') continue;
      if (!line.startsWith('Feature: ') || line.length === 9) throw wrong(at, 'expected `Feature: <capability>`');
      name = line.slice(9);
      continue;
    }
    if (line === '') {
      if (tags !== null) throw wrong(at, 'a tag line is followed by its `Scenario:` line');
      current = null;
      step = null;
      continue;
    }
    if (line.startsWith('@')) {
      if (current !== null || tags !== null) throw wrong(at, 'a tag line follows a blank line');
      tags = line.split(' ');
      for (const tag of tags) if (!TAG.test(tag)) throw wrong(at, `"${tag}" is no tag`);
      continue;
    }
    if (line.startsWith('Scenario: ')) {
      if (tags === null) throw wrong(at, 'a scenario has its tag line before it');
      if (line.length === 10) throw wrong(at, 'a scenario has a name');
      const scenario = { name: line.slice(10), tags, steps: [], line: at };
      if (scenarios.some((s) => s.name === scenario.name)) {
        throw wrong(at, `the scenario "${scenario.name}" is there twice`);
      }
      scenarios.push(scenario);
      current = scenario;
      tags = null;
      step = null;
      continue;
    }
    if (current === null) throw wrong(at, 'expected a blank line, a tag line and `Scenario: <name>`');
    if (line.startsWith('|')) {
      const cells = splitTableRow(line);
      if (step === null || cells === null) {
        throw wrong(at, 'a data table line stands below its step and starts and ends with `|`');
      }
      const row = cells.map((cell) => cell.replace(/\\\|/g, '|'));
      step.table ??= [];
      if (step.table.length > 0 && step.table[0]?.length !== row.length) {
        throw wrong(at, 'the rows of a data table have the same number of cells');
      }
      step.table.push(row);
      continue;
    }
    const m = STEP.exec(line);
    if (m === null) throw wrong(at, 'not a step: a scenario holds its tag line, its steps and their data tables');
    step = { keyword: m[1] as Keyword, text: m[2] as string, table: null, line: at };
    current.steps.push(step);
  }
  if (name === null) throw wrong(lines.length, 'the file has no `Feature:` line');
  if (tags !== null) throw wrong(lines.length, 'a tag line is followed by its `Scenario:` line');
  for (const scenario of scenarios) {
    if (scenario.steps.length === 0) throw wrong(scenario.line, 'a scenario has steps');
  }
  return { name, file, scenarios };
}

/** Every `*.feature` file directly in `dir`, in the order of their names. A folder that does not exist has none. */
export function readFeatures(dir: string): Feature[] {
  let names: string[];
  try {
    names = readdirSync(dir);
  } catch {
    return [];
  }
  const features = names
    .filter((name) => name.endsWith('.feature'))
    .sort()
    .map((name) => parseFeature(readFileSync(path.join(dir, name), 'utf8'), path.join(dir, name)));
  const seen = new Map<string, string>();
  for (const feature of features) {
    const other = seen.get(feature.name);
    if (other !== undefined) throw new Error(`${feature.file}: the feature "${feature.name}" is also in ${other}`);
    seen.set(feature.name, feature.file);
  }
  return features;
}
