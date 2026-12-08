#!/usr/bin/env node
// The rule check of TEST-2 (and the checks of TEST-1, TEST-3 and TEST-4 on the specs' form).
// It fails when:
//   - a rule of sections 1–8 or Appendix A of spec/SPEC.md has no requirement whose name starts
//     with its id;
//   - a requirement's name does not start with a rule id of those sections;
//   - a requirement has no scenario;
//   - a scenario has no platforms, or a form error (openspec/STEPS.md, first section);
//   - a step of an automated scenario matches no expression of openspec/STEPS.md, or more than one;
//   - openspec/STEPS.md has an invalid expression;
//   - a case of spec/cases/ or spec/extra-cases/ appears in no case scenario, or a case scenario
//     names a case that does not exist.
//
//   node scripts/check-rules.mjs [--specs <dir>]   (default openspec/specs; a change's delta
//                                                   specs can be checked with --specs)
// Trust-critical (PROJ-3).

import { join } from 'node:path';
import {
  ROOT,
  readSpecRules,
  readCapabilities,
  readSteps,
  matchStep,
  readCases,
} from './lib/specs.mjs';

const args = process.argv.slice(2);
const specsDir = args.includes('--specs') ? args[args.indexOf('--specs') + 1] : join(ROOT, 'openspec/specs');

const problems = [];
const { rules } = readSpecRules();
const caps = readCapabilities(specsDir);
const { steps, errors: stepErrors } = readSteps();
problems.push(...stepErrors);

const covered = new Map();
const reqNames = new Map();
const caseRefs = new Map();
let scenarioCount = 0;
let manualCount = 0;

for (const cap of caps) {
  problems.push(...cap.errors);
  const scenarioNames = new Set();
  for (const req of cap.requirements) {
    if (!req.id || !rules.has(req.id)) {
      problems.push(`${req.where}: requirement "${req.title}" does not start with a rule id of sections 1–8 or Appendix A`);
    } else {
      covered.set(req.id, (covered.get(req.id) || 0) + 1);
    }
    if (reqNames.has(req.title)) problems.push(`${req.where}: duplicate requirement name "${req.title}"`);
    reqNames.set(req.title, req.where);
    if (req.scenarios.length === 0) problems.push(`${req.where}: requirement "${req.title}" has no scenario`);
    for (const sc of req.scenarios) {
      scenarioCount++;
      if (scenarioNames.has(sc.name)) problems.push(`${sc.where}: duplicate scenario name "${sc.name}" in ${cap.name}`);
      scenarioNames.add(sc.name);
      if (!sc.platforms || sc.platforms.length === 0) problems.push(`${sc.where}: scenario "${sc.name}" has no platforms`);
      if (sc.manual) {
        manualCount++;
        if (sc.steps.length === 0) problems.push(`${sc.where}: manual check without steps`);
        continue;
      }
      if (sc.steps.length === 0) problems.push(`${sc.where}: scenario "${sc.name}" has no steps`);
      for (const st of sc.steps) {
        const m = matchStep(steps, st.text);
        if (m.length === 0) problems.push(`${st.where}: step matches no expression of openspec/STEPS.md: ${st.text}`);
        else if (m.length > 1) problems.push(`${st.where}: step matches ${m.length} expressions (${m.map((s) => s.source).join(' | ')}): ${st.text}`);
        const cm = /^the case `([^`]+)`$/.exec(st.text);
        if (cm) {
          if (!caseRefs.has(cm[1])) caseRefs.set(cm[1], []);
          caseRefs.get(cm[1]).push(st.where);
        }
      }
    }
  }
}

for (const [id, title] of rules) {
  if (!covered.has(id)) problems.push(`rule ${id} (${title}) has no requirement`);
}

const cases = readCases();
const caseNames = new Set(cases.map((c) => c.name));
for (const c of cases) {
  if (!caseRefs.has(c.name)) problems.push(`case ${c.name} appears in no case scenario`);
}
for (const [name, wheres] of caseRefs) {
  if (!caseNames.has(name)) problems.push(`${wheres[0]}: case ${name} does not exist`);
}

const reqCount = [...covered.values()].reduce((a, b) => a + b, 0);
if (problems.length) {
  console.error(problems.join('\n'));
  console.error(`[FAIL] rule check: ${problems.length} problems`);
  process.exit(1);
}
console.log(
  `[PASS] rule check: ${rules.size} rules, ${reqCount} requirements, ${scenarioCount} scenarios ` +
    `(${manualCount} manual checks), ${steps.length} steps, ${cases.length} cases`,
);
