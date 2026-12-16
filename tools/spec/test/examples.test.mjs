// The scenario examples of STEPS.md itself: the complete examples of section 8 and the case
// scenario of 2.5 must pass the lint as they are written. They are read from STEPS.md, so a change
// of an example is tested too.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { caseNames, lintParsed } from '../lib/lint-core.mjs';
import { parseSpec } from '../lib/spec-file.mjs';
import { loadVocabulary } from '../lib/steps-doc.mjs';
import { REPO, STEPS } from './helpers.mjs';

const vocabulary = loadVocabulary(REPO);

test('every complete example of section 8 and the case scenario of 2.5 pass the lint', () => {
  const blocks = [...STEPS.matchAll(/```markdown\n([\s\S]*?)```/g)].map((m) => m[1]);
  assert.equal(blocks.length, 3, 'STEPS.md holds three markdown blocks: 2.1, 2.5 and 8');
  const section8 = blocks[2].trimEnd();
  const names = [...section8.matchAll(/^#### Scenario: (.+)$/gm)].map((m) => m[1]);
  assert.equal(names.length, 16);
  const again = blocks[1].trimEnd().replace('#### Scenario: Interlaken has two sun periods on 21 December', '#### Scenario: The case scenario of 2.5');
  const text = `# examples Specification\n\n## Purpose\n\nThe complete examples of STEPS.md, section 8 and 2.5, as one capability file for the lint.\n\n## Requirements\n\n### Requirement: VIEW-6 Map\nThe examples MUST pass the lint.\n\n${section8}\n\n${again}\n`;
  const spec = parseSpec(text, { file: 'examples/spec.md', capability: 'examples' });
  lintParsed(spec, vocabulary, { cases: caseNames(REPO) });
  assert.deepEqual(spec.findings, []);
  assert.equal(spec.scenarios.length, 17);
  assert.deepEqual(spec.scenarios.map((s) => s.kind).filter((k) => k !== 'behaviour'), ['case', 'manual', 'case']);
  // every step of a behaviour or case scenario matched exactly one pattern
  for (const sc of spec.scenarios) {
    if (sc.kind !== 'manual') for (const s of sc.steps) assert.ok(s.match, `${sc.name}: ${s.text}`);
  }
  const numbers = (name) => spec.scenarios.find((s) => s.name === name).steps.map((s) => s.match.number);
  assert.deepEqual(numbers('A second search request waits until 1 s after the first'), [51, 79, 84, 4, 84, 3, 168, 163]);
  assert.deepEqual(numbers('The altitude at a four-tile corner is ready in under 0.1 ms with its tiles held'), [22, 194, 195, 196, 198]);
});

test('the pattern of 2.1 with its placeholders is no valid spec (it is a template)', () => {
  const template = [...STEPS.matchAll(/```markdown\n([\s\S]*?)```/g)][0][1];
  const spec = parseSpec(template, { file: 'template.md', capability: null });
  lintParsed(spec, vocabulary, { cases: caseNames(REPO) });
  assert.ok(spec.findings.length > 0);
});
