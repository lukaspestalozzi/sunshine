/**
 * Every step of every web scenario in openspec/specs/ matches exactly one Cucumber expression of
 * the definitions, the expansion of the pattern that the scenario check matches it with
 * (tools/lib/steps.mjs, the writers' own matcher), and each argument parses with its type's parser.
 * This is the match that playwright-bdd makes, checked against the patterns' numbers.
 */
import { CucumberExpression, ParameterType, ParameterTypeRegistry } from '@cucumber/cucumber-expressions';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';
// @ts-expect-error: a JavaScript module of the repository's tools, without types
import { allScenarios, readCapabilities } from '../../../../tools/lib/specs.mjs';
// @ts-expect-error: as above
import { matchStep, readVocabulary } from '../../../../tools/lib/steps.mjs';
import { expand } from '../support/expand';
import { PARAM_TYPES } from '../support/params';

const root = fileURLToPath(new URL('../../../../', import.meta.url));

function webPatterns(): { num: number; pattern: string }[] {
  const out: { num: number; pattern: string }[] = [];
  let section = '';
  for (const line of readFileSync(join(root, 'openspec/STEPS.md'), 'utf8').split('\n')) {
    if (line.startsWith('## ')) section = '';
    const h = /^### (6\.\d+) /.exec(line);
    if (h) section = h[1]!;
    const m = section ? /^\| (\d+) \| `([^`]*)` \|.*\| ([a-z, ]+) \|$/.exec(line) : null;
    if (m && m[3]!.split(',').some((s) => ['all', 'web'].includes(s.trim())))
      out.push({ num: Number(m[1]), pattern: m[2]! });
  }
  return out;
}

describe('the steps of the web scenarios', () => {
  const registry = new ParameterTypeRegistry();
  for (const t of PARAM_TYPES) {
    registry.defineParameterType(
      new ParameterType(t.name, new RegExp(t.regexp), null, (s: string) => t.parse(s), false, false),
    );
  }
  const expressions = webPatterns().flatMap((p) =>
    expand(p.pattern).map((e) => ({
      num: p.num,
      table: p.pattern.endsWith(':'),
      expr: new CucumberExpression(e.expression, registry),
    })),
  );
  const vocabulary = readVocabulary(root);
  const scenarios = (
    allScenarios(readCapabilities(root)) as {
      name: string;
      manual: boolean;
      tags: string[];
      steps: { text: string }[];
    }[]
  ).filter((s) => !s.manual && s.tags.includes('@web'));

  test('there are web scenarios', () => {
    expect(scenarios.length).toBeGreaterThan(1000);
  });

  test('each step matches one expression, of the pattern the writers matched, and parses', () => {
    const problems: string[] = [];
    const texts = new Set(scenarios.flatMap((s) => s.steps.map((st) => st.text)));
    for (const text of texts) {
      const writers = (matchStep(vocabulary, text) as { num: number }[]).map((s) => s.num);
      const hits = expressions.filter((e) => e.expr.match(text) !== null);
      if (hits.length !== 1) {
        problems.push(`${hits.length} expressions match "${text}" (${hits.map((h) => h.num).join(', ')})`);
        continue;
      }
      if (writers.length !== 1 || writers[0] !== hits[0]!.num)
        problems.push(`"${text}": step ${hits[0]!.num}, the writers' ${writers.join(', ')}`);
      try {
        for (const a of hits[0]!.expr.match(text)!) a.getValue(null);
      } catch (e) {
        problems.push(`"${text}": ${(e as Error).message}`);
      }
    }
    expect(problems).toEqual([]);
  });
});
