// The web test ids of openspec/STEPS.md 10.2, as `node tools/spec/vocabulary.mjs --json` gives
// them. The stub's build and its tests read them here, so that the stub always has the ids of
// the vocabulary.

import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPOSITORY = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

export interface ListedTestId {
  /** As listed: it may hold `<n>` or `<option>`. */
  readonly id: string;
  /** The regular expression that an element's id matches. */
  readonly pattern: string;
}

/** Every test id that exists on the web. */
export function webTestIds(): ListedTestId[] {
  const json = execFileSync(process.execPath, [path.join(REPOSITORY, 'tools', 'spec', 'vocabulary.mjs'), '--json'], {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  const vocabulary = JSON.parse(json) as { testIds: { id: string; pattern: string; on: string[] }[] };
  return vocabulary.testIds.filter((t) => t.on.includes('web')).map((t) => ({ id: t.id, pattern: t.pattern }));
}
