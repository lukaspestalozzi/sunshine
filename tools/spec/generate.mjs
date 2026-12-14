#!/usr/bin/env node
// The generator of STEPS.md 2.7: writes the runnable copies of a platform's scenarios, one Gherkin
// feature file per capability. Trust-critical (QA-8).
//
//   node tools/spec/generate.mjs --platform <android|ios|web> --out <dir> [--root <repository>]
//
// Writes <dir>/<capability>.feature for every capability that has a scenario for the platform, and
// deletes every other *.feature file of <dir>. Exit codes: 0 written, 1 the specs have lint
// findings (nothing is written), 2 the command could not run.

import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs, run, UsageError } from './lib/cli.mjs';
import { featureFiles } from './lib/generate-core.mjs';
import { formatFinding } from './lib/lint-core.mjs';
import { PLATFORMS } from './lib/steps-doc.mjs';
import { lintRepository } from './lint.mjs';

/** The feature files that the generator writes for a platform now, with the lint's findings. */
export function generate(root, platform) {
  if (!PLATFORMS.includes(platform)) throw new UsageError(`--platform must be one of ${PLATFORMS.join(', ')}`);
  const { specs, findings } = lintRepository(root);
  return { files: findings.length ? new Map() : featureFiles(specs, platform), findings };
}

async function main(argv) {
  const args = parseArgs(argv, { values: ['platform', 'out'] });
  if (!args.platform || !args.out) throw new UsageError('--platform <android|ios|web> and --out <dir> are required');
  const { files, findings } = generate(args.root, args.platform);
  if (findings.length) {
    for (const f of findings) console.log(formatFinding(f));
    console.error(`generate: nothing written: the specs have ${findings.length} lint finding${findings.length === 1 ? '' : 's'}`);
    return 1;
  }
  const out = path.resolve(args.out);
  mkdirSync(out, { recursive: true });
  let removed = 0;
  for (const name of readdirSync(out)) {
    if (name.endsWith('.feature') && !files.has(name)) {
      rmSync(path.join(out, name));
      removed++;
    }
  }
  for (const [name, text] of files) writeFileSync(path.join(out, name), text);
  console.log(`generate: ${files.size} feature file${files.size === 1 ? '' : 's'} for ${args.platform} in ${args.out}${removed ? `, ${removed} stale removed` : ''}`);
  return 0;
}

run(main, import.meta.url);
