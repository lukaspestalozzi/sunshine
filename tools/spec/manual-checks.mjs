#!/usr/bin/env node
// Writes docs/manual-checks.md, the list of every manual check (QA-7), or checks it.
// Trust-critical (QA-8).
//
//   node tools/spec/manual-checks.mjs [--check] [--root <repository>]
//
// Exit codes: 0 written, or (--check) the file is what the tool writes now; 1 the specs have lint
// findings (nothing is written), or (--check) the file is missing or different; 2 the command
// could not run.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs, run } from './lib/cli.mjs';
import { manualChecksText } from './lib/generate-core.mjs';
import { formatFinding } from './lib/lint-core.mjs';
import { lintRepository } from './lint.mjs';

async function main(argv) {
  const args = parseArgs(argv, { flags: ['check'] });
  const { specs, findings } = lintRepository(args.root);
  const file = path.join(args.root, 'docs', 'manual-checks.md');
  if (findings.length) {
    for (const f of findings) console.log(formatFinding(f));
    console.error(`manual checks: the specs have ${findings.length} lint finding${findings.length === 1 ? '' : 's'}`);
    return 1;
  }
  const text = manualChecksText(specs);
  const count = specs.reduce((a, s) => a + s.scenarios.filter((sc) => sc.kind === 'manual').length, 0);
  if (args.check) {
    if (!existsSync(file)) {
      console.log('docs/manual-checks.md: missing; run node tools/spec/manual-checks.mjs');
      return 1;
    }
    const actual = readFileSync(file, 'utf8');
    if (actual !== text) {
      const a = actual.split('\n');
      const e = text.split('\n');
      let k = 0;
      while (k < a.length && k < e.length && a[k] === e[k]) k++;
      console.log(`docs/manual-checks.md:${k + 1}: differs from the manual checks of openspec/specs/; run node tools/spec/manual-checks.mjs\n    file:  ${JSON.stringify(a[k] ?? '(end of file)')}\n    specs: ${JSON.stringify(e[k] ?? '(end of file)')}`);
      return 1;
    }
    console.log(`manual checks: docs/manual-checks.md lists the ${count} manual check${count === 1 ? '' : 's'} of the specs`);
    return 0;
  }
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, text);
  console.log(`manual checks: wrote docs/manual-checks.md with ${count} manual check${count === 1 ? '' : 's'}`);
  return 0;
}

run(main, import.meta.url);
