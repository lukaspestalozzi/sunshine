#!/usr/bin/env node
// The format and content check of the capability specs (STEPS.md section 2, 3, 6 and 10).
// Trust-critical (QA-8).
//
//   node tools/spec/lint.mjs [--root <repository>] [files…]     default: every openspec/specs/*/spec.md
//
// Exit codes: 0 no finding, 1 findings (each on one line: file:line: [code] requirement, scenario:
// reason), 2 the command could not run (usage, STEPS.md not readable as the vocabulary).

import path from 'node:path';
import { parseArgs, run, specFiles } from './lib/cli.mjs';
import { formatFinding, lintFiles } from './lib/lint-core.mjs';
import { loadVocabulary } from './lib/steps-doc.mjs';

/** Lints the given files, or every capability spec of the repository. */
export function lintRepository(root, positional = []) {
  const vocabulary = loadVocabulary(root);
  const files = positional.length
    ? positional.map((p) => {
        const file = path.resolve(p);
        return { file, capability: path.basename(file) === 'spec.md' ? path.basename(path.dirname(file)) : null };
      })
    : specFiles(root);
  const specs = lintFiles(files, vocabulary, { root });
  return { vocabulary, specs, findings: specs.flatMap((s) => s.findings) };
}

async function main(argv) {
  const args = parseArgs(argv, { positional: true });
  const { specs, findings } = lintRepository(args.root, args.positional);
  for (const f of findings) console.log(formatFinding(f));
  const scenarios = specs.reduce((a, s) => a + s.scenarios.length, 0);
  if (findings.length) {
    console.error(`lint: ${findings.length} finding${findings.length === 1 ? '' : 's'} in ${specs.length} file${specs.length === 1 ? '' : 's'} (${scenarios} scenarios)`);
    return 1;
  }
  console.log(`lint: ${specs.length} file${specs.length === 1 ? '' : 's'}, ${scenarios} scenarios, no finding`);
  return 0;
}

run(main, import.meta.url);
