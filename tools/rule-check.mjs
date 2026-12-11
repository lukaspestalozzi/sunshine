#!/usr/bin/env node
// The rule check of TEST-2 and TEST-3. Trust-critical (PROJ-3).
//
// The rules are the paragraphs of `spec/SPEC.md` that start with a bold id and title,
// `**HOR-6 Incomplete horizon: lower bound.**`, in sections 1–8 and Appendix A; the rules of
// sections 0 and 9 are checked by the checks they define, and Appendices B and C hold no rules
// (TEST-2). The requirements and scenarios are those of `openspec/specs/*/spec.md`. The check fails
//   - when a rule has no requirement whose name starts with `<ID> ` (TEST-2);
//   - when a requirement's name does not start with an id, starts with an id that the spec does
//     not have anywhere, or with the id of a paragraph that is no rule (sections 0 and 9,
//     Appendices B and C) (TEST-2, STEPS.md 7.1);
//   - when a requirement's name is not `<ID> <Title>` or `<ID> <Title> – <aspect>`, the title as
//     the spec writes it without its final period (STEPS.md 2.2);
//   - when a requirement has no scenario: a behaviour scenario, a case scenario or a manual check
//     (TEST-2);
//   - when a scenario has no platform tag, a tag other than @android, @ios and @web, or its tags in
//     another order (TEST-3, STEPS.md 2.3);
//   - when a scenario carries a platform outside its requirement's scope, or the scenarios of a
//     rule leave out a platform of the rule's scope (TEST-3, STEPS.md 2.4). The scope of a rule:
//     section 6 Android, 7 iOS, 8 the website, "(apps only)" in its title or its subsection's
//     heading the apps, "(website only)" there the website (0.2), else all three; a requirement
//     whose text starts with `Web:`, `Android:` or `iOS:` has that one platform;
//   - when a case scenario names a case that is not a folder of `spec/cases/` or
//     `spec/extra-cases/` (TEST-4, STEPS.md 2.5).
// The format of the scenarios (steps, tables, keywords) is the scenario check's; strict validation
// (`openspec validate --all --strict`) runs as its own step of CI and of scripts/verify-local.sh.
//
// Usage: node tools/rule-check.mjs [--root <repository root>]   (default: the current directory)
// Exit status: 0 pass, 1 fail, 2 could not run.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readCases } from './lib/cases.mjs';
import {
  allScenarios,
  caseNameOf,
  PLATFORM_TAGS,
  readCapabilities,
  readSpecRules,
  tagLineProblem,
} from './lib/specs.mjs';

const ONE_PLATFORM = { 'Web:': '@web', 'Android:': '@android', 'iOS:': '@ios' };

/** Runs the check on a repository. Returns { rules, capabilities, scenarios, problems, missing }. */
export function ruleCheck(root) {
  const { rules, knownIds } = readSpecRules(readFileSync(join(root, 'spec/SPEC.md'), 'utf8'));
  const capabilities = readCapabilities(root);
  const caseNames = new Set(readCases(root).map((c) => c.name));
  const ruleById = new Map(rules.map((r) => [r.id, r]));
  const problems = [];
  const covered = new Map(); // rule id -> the platforms its scenarios carry

  for (const c of capabilities) {
    for (const req of c.requirements) {
      const at = `${c.file}:${req.line}`;
      const fail = (message) => problems.push(`${at}: requirement "${req.name}": ${message}`);
      const rule = ruleById.get(req.id);
      if (!req.id) fail('its name does not start with a rule id (TEST-2, STEPS.md 2.2)');
      else if (!knownIds.has(req.id)) fail(`${req.id} is no id of spec/SPEC.md (TEST-2)`);
      else if (!rule) fail(`${req.id} is no rule of sections 1–8 or Appendix A, which alone get requirements (TEST-2)`);
      else if (req.name !== `${rule.id} ${rule.title}` && !req.name.startsWith(`${rule.id} ${rule.title} – `)) {
        fail(`the name is "${rule.id} ${rule.title}", or that followed by " – <aspect>" (STEPS.md 2.2)`);
      }
      if (req.scenarios.length === 0) fail('no scenario (TEST-2)');

      // The requirement's scope: its rule's, or one platform for a `Web:`, `Android:` or `iOS:` text.
      const prefix = Object.keys(ONE_PLATFORM).find((p) => (req.text[0] ?? '').startsWith(p));
      const ruleScope = rule ? rule.scope : PLATFORM_TAGS;
      const scope = prefix ? ruleScope.filter((t) => t === ONE_PLATFORM[prefix]) : ruleScope;
      for (const s of req.scenarios) {
        const where = `${c.file}:${s.line}: scenario "${s.name}"`;
        const tags = tagLineProblem(s);
        if (tags) problems.push(`${where}: ${tags}`);
        const outside = s.tags.filter((t) => PLATFORM_TAGS.includes(t) && !scope.includes(t));
        if (outside.length > 0)
          problems.push(
            `${where}: ${outside.join(' ')} is outside its requirement's scope "${scope.join(' ') || 'none'}" (STEPS.md 2.4)`,
          );
        const caseName = caseNameOf(s);
        if (caseName && !caseNames.has(caseName))
          problems.push(`${where}: the case ${caseName} is in neither spec/cases/ nor spec/extra-cases/`);
        if (rule) covered.set(rule.id, new Set([...(covered.get(rule.id) ?? []), ...s.tags]));
      }
    }
  }

  const requirementIds = new Set(capabilities.flatMap((c) => c.requirements.map((q) => q.id)));
  const missing = rules.filter((r) => !requirementIds.has(r.id));
  for (const r of rules) {
    const tags = covered.get(r.id);
    const left = tags ? r.scope.filter((t) => !tags.has(t)) : [];
    if (left.length > 0)
      problems.push(
        `${r.id} ${r.title}: no scenario carries ${left.join(' ')}, which the rule's scope "${r.scope.join(' ')}" holds (STEPS.md 2.4)`,
      );
  }
  return { rules, capabilities, scenarios: allScenarios(capabilities), problems, missing };
}

/** The ids, comma-separated, in lines of at most about 100 characters. */
function wrapIds(ids) {
  const lines = [];
  let line = '';
  for (const id of ids) {
    if (line && line.length + id.length > 94) {
      lines.push(`${line},`);
      line = id;
    } else line = line ? `${line}, ${id}` : id;
  }
  if (line) lines.push(line);
  return lines.map((l) => `    ${l}`).join('\n');
}

function main(argv) {
  const args = [...argv];
  let root = '.';
  const r = args.indexOf('--root');
  if (r >= 0) [, root] = args.splice(r, 2);
  if (root === undefined || args.length > 0) {
    console.error('usage: node tools/rule-check.mjs [--root <repository root>]');
    return 2;
  }
  let result;
  try {
    result = ruleCheck(root);
  } catch (e) {
    console.error(`rule-check: cannot run: ${e.message}`);
    return 2;
  }
  const { rules, capabilities, scenarios, problems, missing } = result;
  const requirements = capabilities.reduce((n, c) => n + c.requirements.length, 0);
  const automated = scenarios.filter((s) => !s.manual);
  const per = (tag) => automated.filter((s) => s.tags.includes(tag)).length;
  console.log(`rule-check (TEST-2, TEST-3): ${rules.length} rules in sections 1–8 and Appendix A of spec/SPEC.md`);
  console.log(
    `  ${capabilities.length} capability file(s), ${requirements} requirement(s), ${scenarios.length} scenario(s):`,
  );
  console.log(
    `  ${automated.length} automated (android ${per('@android')}, ios ${per('@ios')}, web ${per('@web')}), ` +
      `${scenarios.length - automated.length} manual check(s), ${scenarios.filter((s) => caseNameOf(s)).length} case scenario(s)`,
  );
  if (missing.length > 0)
    console.log(`  no requirement for ${missing.length} rule(s):\n${wrapIds(missing.map((m) => m.id))}`);
  for (const p of problems) console.log(`  ${p}`);
  const total = missing.length + problems.length;
  if (total === 0) {
    console.log('rule-check: PASS, every rule has a requirement, every requirement a scenario');
    return 0;
  }
  console.log(`rule-check: FAIL, ${missing.length} rule(s) without a requirement, ${problems.length} other problem(s)`);
  return 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) process.exitCode = main(process.argv.slice(2));
