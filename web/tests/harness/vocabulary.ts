// The step vocabulary of openspec/STEPS.md, read once with the matcher of the lint (D6.2): the
// step that runs is the step of STEPS.md by construction.

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  type Capture,
  loadVocabulary,
  matchStep as matchWith,
  type Vocabulary,
  type VocabularyStep,
} from '../../../tools/spec/lib/steps-doc.mjs';

export type { Capture, Vocabulary, VocabularyStep };

/** The repository's root and the website's folder. */
export const REPOSITORY = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
export const WEB = path.join(REPOSITORY, 'web');

let loaded: Vocabulary | null = null;

export function vocabulary(): Vocabulary {
  loaded ??= loadVocabulary(REPOSITORY);
  return loaded;
}

export interface StepMatch {
  readonly step: VocabularyStep;
  readonly captures: readonly Capture[];
}

/** The one step and the one reading of a step text. Throws when no pattern matches it, when two do, or when
 *  the text can be read in two ways (3.1), and when the step does not exist on the web. */
export function matchStep(text: string): StepMatch {
  const hits = matchWith(vocabulary(), text);
  if (hits.length === 0) throw new Error(`no step of openspec/STEPS.md matches "${text}"`);
  if (hits.length > 1) {
    throw new Error(`"${text}" matches the steps ${hits.map((h) => h.step.number).join(' and ')} of openspec/STEPS.md`);
  }
  const hit = hits[0]!;
  if (hit.readings.length !== 1) {
    throw new Error(`step ${hit.step.number} reads "${text}" in ${hit.readings.length} ways`);
  }
  if (!hit.step.on.includes('web')) throw new Error(`step ${hit.step.number} does not exist on the web: "${text}"`);
  return { step: hit.step, captures: hit.readings[0]! };
}

/** The numbers of the steps that exist on the web, in ascending order. */
export function webStepNumbers(): number[] {
  return vocabulary()
    .steps.filter((s) => s.on.includes('web'))
    .map((s) => s.number)
    .sort((a, b) => a - b);
}
