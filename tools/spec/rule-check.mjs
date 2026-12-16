#!/usr/bin/env node
// The rule check of QA-1: the rules of spec/SPEC.md against the requirements, scenarios and case
// scenarios of openspec/specs/. Trust-critical (QA-8).
//
//   node tools/spec/rule-check.mjs [--root <repository>]
//
// Exit codes: 0 no finding, 1 findings (one per line), 2 the command could not run.

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs, run, specFiles } from './lib/cli.mjs';
import { caseNames, lintFiles } from './lib/lint-core.mjs';
import { caseRules, parseRules } from './lib/spec-rules.mjs';
import { loadVocabulary } from './lib/steps-doc.mjs';

/** Runs the rule check. Returns { findings: [{ code, message }], counts }. */
export function ruleCheck(root) {
  const vocabulary = loadVocabulary(root);
  const rules = parseRules(readFileSync(path.join(root, 'spec', 'SPEC.md'), 'utf8'));
  const byId = new Map(rules.map((r) => [r.id, r]));
  const specs = lintFiles(specFiles(root), vocabulary, { root });
  const cases = caseNames(root);
  const findings = [];
  const add = (code, message) => findings.push({ code, message });

  const requirements = specs.flatMap((s) => s.requirements.map((r) => ({ ...r, spec: s, ref: r })));
  const at = (r) => `${r.spec.file}:${r.line}: requirement "${r.name}"`;
  const plainNames = new Map();

  for (const r of requirements) {
    if (!r.id) {
      add('requirement-id', `${at(r)}: its name does not start with a rule id`);
      continue;
    }
    const rule = byId.get(r.id);
    if (!rule) {
      add('requirement-id', `${at(r)}: its name starts with ${r.id}, an id that spec/SPEC.md does not have`);
    } else if (!rule.needsRequirement) {
      add('requirement-id', `${at(r)}: ${r.id} is a rule of ${rule.subsection === '4.2' ? '4.2' : `section ${rule.section}`}, which gets no requirement (STEPS.md 7.1)`);
    } else if (r.title === rule.title) {
      const key = r.name;
      if (plainNames.has(key)) add('requirement-title', `${at(r)}: a second requirement of this name (also ${plainNames.get(key)}); each further requirement of a rule is named \`${rule.id} ${rule.title} – <aspect>\` (STEPS.md 2.2)`);
      else plainNames.set(key, `${r.spec.file}:${r.line}`);
    } else if (!(r.title.startsWith(`${rule.title} – `) && r.title.length > rule.title.length + 3)) {
      add('requirement-title', `${at(r)}: the title must be the rule's, "${rule.title}", optionally followed by " – <aspect>" (space, en dash U+2013, space) (STEPS.md 2.2)`);
    }
    if (r.scenarios.length === 0) add('no-scenario', `${at(r)}: no scenario, case scenario or manual check (QA-1)`);
    for (const sc of r.scenarios) {
      if (sc.platforms.length === 0) add('no-platform', `${r.spec.file}:${sc.line}: scenario "${sc.name}": names no platform (QA-1)`);
    }
    if (r.ref.scope && r.ref.scope.platforms && r.scenarios.length) {
      for (const p of r.ref.scope.platforms) {
        if (!r.scenarios.some((sc) => sc.platforms.includes(p))) add('scope-coverage', `${at(r)}: no scenario or manual check tagged \`@${p}\`, a platform of its scope (${r.ref.scope.sources.join(', and ')}) (STEPS.md 2.4)`);
      }
    }
  }

  for (const rule of rules) {
    if (!rule.needsRequirement) continue;
    const own = requirements.filter((r) => r.id === rule.id);
    if (own.length === 0) add('rule-without-requirement', `spec/SPEC.md:${rule.line}: the rule ${rule.id} ${rule.title} has no requirement whose name starts with its id (QA-1)`);
    else if (!own.some((r) => r.title === rule.title)) add('requirement-title', `spec/SPEC.md:${rule.line}: the rule ${rule.id} has requirements, but none is named "${rule.id} ${rule.title}": the first requirement of a rule carries no aspect (STEPS.md 2.2)`);
  }

  // cases (QA-4, STEPS.md 2.5 and 7.2)
  const caseScenarios = specs.flatMap((s) => s.scenarios.filter((sc) => sc.kind === 'case' && sc.caseName).map((sc) => ({ sc, spec: s })));
  for (const c of cases.values()) {
    if (!c.valid) {
      add('case-file', `${c.dir}/${c.name}: the folder holds no case.toml`);
      continue;
    }
    let named;
    try {
      named = caseRules(c.file);
    } catch (e) {
      add('case-file', e.message);
      continue;
    }
    const using = caseScenarios.filter((x) => x.sc.caseName === c.name);
    if (using.length === 0) add('case-without-scenario', `${c.dir}/${c.name}: no case scenario names this case (STEPS.md 2.5)`);
    for (const id of named) {
      if (!byId.has(id)) {
        add('case-file', `${c.dir}/${c.name}/case.toml: its \`rules\` name ${id}, an id that spec/SPEC.md does not have`);
        continue;
      }
      if (!using.some((x) => x.sc.requirement && x.sc.requirement.id === id)) add('case-rule-without-scenario', `${c.dir}/${c.name}: it proves ${id}, but no requirement of ${id} has a case scenario that names it (STEPS.md 7.2)`);
    }
  }

  // the lint's findings stop the rule check from being trusted
  const lintFindings = specs.flatMap((s) => s.findings);
  return {
    findings,
    lintFindings,
    counts: { rules: rules.filter((r) => r.needsRequirement).length, requirements: requirements.length, scenarios: specs.reduce((a, s) => a + s.scenarios.length, 0), cases: cases.size },
  };
}

async function main(argv) {
  const args = parseArgs(argv);
  const { findings, lintFindings, counts } = ruleCheck(args.root);
  for (const f of findings) console.log(`[${f.code}] ${f.message}`);
  if (lintFindings.length) console.log(`[lint] the specs have ${lintFindings.length} lint finding${lintFindings.length === 1 ? '' : 's'}; run tools/spec/lint.mjs: the rule check reads what the lint could read`);
  const total = findings.length + (lintFindings.length ? 1 : 0);
  const summary = `${counts.rules} rules that need a requirement, ${counts.requirements} requirements, ${counts.scenarios} scenarios, ${counts.cases} cases`;
  if (total) {
    console.error(`rule check: ${findings.length} finding${findings.length === 1 ? '' : 's'} (${summary})`);
    return 1;
  }
  console.log(`rule check: no finding (${summary})`);
  return 0;
}

run(main, import.meta.url);
