#!/usr/bin/env node
// The scenario check of QA-1 and STEPS.md 2.7: the runnable copies of a platform against what the
// generator writes from openspec/specs/ now, and the lint. Trust-critical (QA-8).
//
//   node tools/spec/scenario-check.mjs --platform <android|ios|web> --dir <dir> [--root <repository>]
//
// Exit codes: 0 the copies are the generator's and the specs pass the lint; 1 a copy is missing,
// extra or different, or the lint has findings; 2 the command could not run.

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs, run, UsageError } from './lib/cli.mjs';
import { featureFiles } from './lib/generate-core.mjs';
import { formatFinding } from './lib/lint-core.mjs';
import { PLATFORMS } from './lib/steps-doc.mjs';
import { lintRepository } from './lint.mjs';

/** Compares a directory of feature files with the generator's output. Returns { problems, findings }. */
export function scenarioCheck(root, platform, dir) {
  if (!PLATFORMS.includes(platform)) throw new UsageError(`--platform must be one of ${PLATFORMS.join(', ')}`);
  const { specs, findings } = lintRepository(root);
  const problems = [];
  // the copies are compared also when the lint fails: with what the generator would write from
  // what the lint could read
  const expected = featureFiles(specs, platform);
  const present = existsSync(dir) ? readdirSync(dir).filter((n) => n.endsWith('.feature')).sort() : [];
  if (!existsSync(dir)) problems.push(`${dir}: the directory does not exist`);
  for (const [name, text] of expected) {
    const file = path.join(dir, name);
    if (!present.includes(name)) {
      problems.push(`${file}: missing: the runnable copy of openspec/specs/${name.replace(/\.feature$/, '')}/spec.md`);
      continue;
    }
    const actual = readFileSync(file, 'utf8');
    if (actual !== text) {
      const a = actual.split('\n');
      const e = text.split('\n');
      let k = 0;
      while (k < a.length && k < e.length && a[k] === e[k]) k++;
      problems.push(`${file}:${k + 1}: different from what the generator writes now\n    copy:      ${JSON.stringify(a[k] ?? '(end of file)')}\n    generator: ${JSON.stringify(e[k] ?? '(end of file)')}`);
    }
  }
  for (const name of present) {
    if (!expected.has(name)) problems.push(`${path.join(dir, name)}: extra: the generator writes no such file for ${platform}`);
  }
  return { problems, findings, count: expected.size };
}

async function main(argv) {
  const args = parseArgs(argv, { values: ['platform', 'dir'] });
  if (!args.platform || !args.dir) throw new UsageError('--platform <android|ios|web> and --dir <dir> are required');
  const { problems, findings, count } = scenarioCheck(args.root, args.platform, args.dir);
  for (const f of findings) console.log(formatFinding(f));
  for (const p of problems) console.log(p);
  if (problems.length || findings.length) {
    console.error(`scenario check: ${problems.length} cop${problems.length === 1 ? 'y' : 'ies'} missing, extra or different; ${findings.length} lint finding${findings.length === 1 ? '' : 's'}`);
    return 1;
  }
  console.log(`scenario check: the ${count} feature file${count === 1 ? '' : 's'} of ${args.platform} in ${args.dir} are the generator's; the specs pass the lint`);
  return 0;
}

run(main, import.meta.url);
