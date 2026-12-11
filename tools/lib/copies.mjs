// What the runnable copy of each scenario must hold (TEST-1, STEPS.md 2.7). Trust-critical (PROJ-3).
//
// The generator writes these copies as Gherkin; the scenario check reads the feature files that a
// platform runs with its own reader (tools/lib/gherkin.mjs) and compares them with these. So the
// two sides meet only here, and a fault in the writing or the reading shows up as a difference.

import { caseNameOf } from './specs.mjs';
import { usesTimingStep } from './steps.mjs';

/** The Gherkin keyword of a step keyword of the specs (STEPS.md 2.7). */
export const GHERKIN_KEYWORD = { GIVEN: 'Given', WHEN: 'When', THEN: 'Then', AND: 'And' };

/**
 * The runnable copies of one capability file, in the order of the file, manual checks left out:
 * [{ capability, name, tags, steps: [{ keyword, text, rows }] }]. The tags are the words of the
 * scenario's tag line, then `@<ID>` of its requirement, `@case` for a case scenario and `@timing`
 * for a scenario that uses a step of STEPS.md 6.16. `rows` are the raw table rows or null.
 */
export function copiesOf(capability, vocabulary) {
  const copies = [];
  for (const requirement of capability.requirements) {
    for (const scenario of requirement.scenarios) {
      if (scenario.manual) continue;
      const tags = [...scenario.tags];
      if (requirement.id) tags.push(`@${requirement.id}`);
      if (caseNameOf(scenario)) tags.push('@case');
      if (usesTimingStep(vocabulary, scenario)) tags.push('@timing');
      copies.push({
        capability: capability.capability,
        name: scenario.name,
        tags,
        steps: scenario.steps.map((s) => ({ keyword: GHERKIN_KEYWORD[s.keyword], text: s.text, rows: s.rows })),
      });
    }
  }
  return copies;
}
