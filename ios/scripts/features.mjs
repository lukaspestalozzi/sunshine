#!/usr/bin/env node
// The scenarios of the iPhone app as the generator wrote them (design D6.8): lists them, each with
// the numbers of its steps. shards.mjs, weights.mjs and verify-model-report.mjs read them through
// it. Trust-critical (QA-8).
//
//   node ios/scripts/features.mjs [--folder <dir>] [--step <n>] [--json]
//
//   --folder  the generated features, by default ios/build/features, which
//             `node ios/scripts/run.mjs scenarios` writes
//   --step    only the scenarios that use the step with that number
//   --json    everything as JSON; else a line per scenario: its id and its steps' numbers
//
// Exit codes: 0 listed; 2 the command could not run.

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { DEFAULT_ROOT, parseArgs, run, UsageError } from '../../tools/spec/lib/cli.mjs';
import { loadVocabulary, matchStep } from '../../tools/spec/lib/steps-doc.mjs';

export const FOLDER = 'ios/build/features';

/** The scenarios of one generated file: [{ id, capability, name, tags, steps }], steps without their keyword. */
export function readFeature(text, file = 'a feature') {
  const out = [];
  let capability = null;
  let tags = [];
  for (const line of text.split('\n').map((l) => l.trim())) {
    if (line.startsWith('Feature: ')) capability = line.slice('Feature: '.length);
    else if (line.startsWith('@')) tags.push(...line.split(/\s+/).map((t) => t.slice(1)));
    else if (line.startsWith('Scenario: ')) {
      if (capability === null) throw new UsageError(`${file}: a scenario before the line "Feature:"`);
      const name = line.slice('Scenario: '.length);
      out.push({ id: `${capability}: ${name}`, capability, name, tags, steps: [] });
      tags = [];
    } else if (/^(Given|When|Then|And|But) /.test(line)) out.at(-1)?.steps.push(line.slice(line.indexOf(' ') + 1));
    else if (line !== '' && !line.startsWith('#') && !line.startsWith('|')) throw new UsageError(`${file}: not understood: ${line}`);
  }
  return out;
}

/** Every scenario of a folder of generated features. */
export function readFeatures(folder) {
  if (!existsSync(folder)) throw new UsageError(`no folder ${folder}: node ios/scripts/run.mjs scenarios --list writes it`);
  const files = readdirSync(folder).filter((f) => f.endsWith('.feature')).sort();
  if (files.length === 0) throw new UsageError(`no feature in ${folder}`);
  return files.flatMap((f) => readFeature(readFileSync(path.join(folder, f), 'utf8'), f));
}

/** What the command `scenarios` runs: the case runner and the timing run have the others (DX-4). */
export const isBehaviour = (s) => !s.tags.includes('case') && !s.tags.includes('timing');

/** A journey (openspec/STEPS.md 2.3 and 2.7), whose result counts from the simulator (4.8). */
export const isJourney = (s) => s.tags.includes('journey');

/** Gives a scenario's step numbers, by a vocabulary of tools/spec. */
export function stepNumbers(vocabulary) {
  const known = new Map();
  const numberOf = (text) => {
    if (!known.has(text)) {
      const found = matchStep(vocabulary, text);
      if (found.length !== 1) throw new UsageError(`${found.length} patterns match the step: ${text}`);
      known.set(text, found[0].step.number);
    }
    return known.get(text);
  };
  return (scenario) => scenario.steps.map(numberOf);
}

async function main(argv) {
  const args = parseArgs(argv, { values: ['folder', 'step'], flags: ['json'] });
  const numbers = stepNumbers(loadVocabulary(DEFAULT_ROOT));
  if (args.step !== undefined && !/^\d+$/.test(args.step)) throw new UsageError('--step takes a number');
  const all = readFeatures(path.resolve(args.root, args.folder ?? FOLDER))
    .map((s) => ({ ...s, numbers: numbers(s) }))
    .filter((s) => args.step === undefined || s.numbers.includes(Number(args.step)));
  if (args.json) console.log(JSON.stringify(all, null, 2));
  else {
    for (const s of all) console.log(`${s.id}\t${s.numbers.join(' ')}`);
    console.log(`${all.length} scenarios, ${all.filter(isBehaviour).length} of them of the command scenarios`);
  }
  return 0;
}

await run(main, import.meta.url);
