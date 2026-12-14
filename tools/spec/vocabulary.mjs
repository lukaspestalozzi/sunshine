#!/usr/bin/env node
// Reads openspec/STEPS.md and reports what it holds; `--json` prints the whole vocabulary.
// Trust-critical (QA-8). Exit codes: 0 read, 2 STEPS.md cannot be read as the vocabulary.

import { parseArgs, run } from './lib/cli.mjs';
import { loadVocabulary, vocabularyJson } from './lib/steps-doc.mjs';

export { loadVocabulary, vocabularyJson };

async function main(argv) {
  const args = parseArgs(argv, { flags: ['json'] });
  const v = loadVocabulary(args.root);
  const json = vocabularyJson(v);
  if (args.json) {
    process.stdout.write(`${JSON.stringify(json, null, 2)}\n`);
  } else {
    const c = json.counts;
    console.log(`STEPS.md ${json.version} for draft ${json.specDraft}: ${c.steps} steps, ${c.types} parameter types, ${c.enumerations} enumerations, ${c.testIds} test ids, ${c.namedPositions} named positions; no two patterns overlap on the self-test's samples.`);
  }
  return 0;
}

run(main, import.meta.url);
