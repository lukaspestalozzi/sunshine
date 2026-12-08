// Readers for spec/SPEC.md, openspec/specs/*/spec.md, openspec/STEPS.md and the case folders.
// The form they read is the one of openspec/STEPS.md, first section (docs/generation/scenario-form.md).
// Trust-critical (PROJ-3): the rule check, the feature generator and the report check rely on it.

import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { parse as parseToml } from 'smol-toml';
import {
  CucumberExpression,
  ParameterTypeRegistry,
} from '@cucumber/cucumber-expressions';

export const ROOT = new URL('../..', import.meta.url).pathname.replace(/\/$/, '');

export const PLATFORMS = ['android', 'ios', 'web'];

/** Rule ids of spec/SPEC.md sections 1–8 and Appendix A, in order, with their titles. */
export function readSpecRules(root = ROOT) {
  const text = readFileSync(join(root, 'spec/SPEC.md'), 'utf8');
  const lines = text.split('\n');
  const start = lines.findIndex((l) => /^## 1 Product\b/.test(l));
  const nine = lines.findIndex((l) => /^## 9 /.test(l));
  const appA = lines.findIndex((l) => /^## Appendix A\b/.test(l));
  const appB = lines.findIndex((l) => /^## Appendix B\b/.test(l));
  if (start < 0 || nine < 0 || appA < 0 || appB < 0) {
    throw new Error('spec/SPEC.md: section headings 1, 9, Appendix A or Appendix B not found');
  }
  const inScope = (i) => (i > start && i < nine) || (i > appA && i < appB);
  const rules = new Map();
  const allIds = new Set();
  lines.forEach((line, i) => {
    const m = /^\*\*([A-Z]+-\d+) ([^*]+?)\.\*\*/.exec(line);
    if (!m) return;
    allIds.add(m[1]);
    if (inScope(i)) rules.set(m[1], m[2].replace(/ \((apps only)\)$/, ''));
  });
  return { rules, allIds };
}

/** Reads every capability spec: openspec/specs/<cap>/spec.md (or a change's delta specs). */
export function readCapabilities(specsDir = join(ROOT, 'openspec/specs')) {
  if (!existsSync(specsDir)) return [];
  const caps = [];
  for (const name of readdirSync(specsDir).sort()) {
    const file = join(specsDir, name, 'spec.md');
    if (!existsSync(file) || !statSync(file).isFile()) continue;
    caps.push(parseCapability(name, readFileSync(file, 'utf8'), file));
  }
  return caps;
}

const KEYWORDS = { GIVEN: 'Given', WHEN: 'When', THEN: 'Then', AND: 'And', BUT: 'But' };

export function parseCapability(name, text, file) {
  const cap = { name, file, requirements: [], errors: [] };
  let req = null;
  let sc = null;
  text.split('\n').forEach((raw, i) => {
    const line = raw.replace(/\s+$/, '');
    const where = `${file}:${i + 1}`;
    let m;
    if ((m = /^### Requirement: (.+)$/.exec(line))) {
      const title = m[1].trim();
      const idm = /^([A-Z]+-\d+)\b/.exec(title);
      req = { title, id: idm ? idm[1] : null, scenarios: [], where };
      cap.requirements.push(req);
      sc = null;
      return;
    }
    if (/^#{1,3} /.test(line)) {
      req = null;
      sc = null;
      return;
    }
    if ((m = /^#### Scenario: (.+)$/.exec(line))) {
      if (!req) {
        cap.errors.push(`${where}: scenario outside a requirement`);
        return;
      }
      const sname = m[1].trim();
      sc = {
        name: sname,
        manual: /^Manual check:/.test(sname),
        platforms: null,
        steps: [],
        where,
        requirement: req.title,
        requirementId: req.id,
        capability: name,
      };
      req.scenarios.push(sc);
      return;
    }
    if (!sc) return;
    if ((m = /^- \*\*PLATFORMS\*\*(.*)$/.exec(line))) {
      if (sc.platforms !== null || sc.steps.length) {
        cap.errors.push(`${where}: PLATFORMS must be the first bullet, once`);
      }
      const tags = m[1].trim().split(/\s+/).filter(Boolean);
      const ok = tags.length > 0 && tags.every((t) => /^@(android|ios|web)$/.test(t));
      const order = tags.map((t) => t.slice(1));
      const sorted = PLATFORMS.filter((p) => order.includes(p));
      if (!ok || order.join() !== sorted.join()) {
        cap.errors.push(`${where}: platforms must be some of @android @ios @web, in this order`);
      }
      sc.platforms = order;
      return;
    }
    if ((m = /^- \*\*(GIVEN|WHEN|THEN|AND|BUT)\*\* (.+)$/.exec(line))) {
      if (sc.steps.length === 0 && (m[1] === 'AND' || m[1] === 'BUT')) {
        cap.errors.push(`${where}: a scenario cannot start with ${m[1]}`);
      }
      sc.steps.push({ keyword: KEYWORDS[m[1]], text: m[2].trim(), where });
      return;
    }
    if (line.trim() === '') return;
    if (/^- /.test(line) && sc.manual) {
      // A manual check may hold further free-text bullets.
      sc.steps.push({ keyword: '*', text: line.slice(2).trim(), where });
      return;
    }
    if (/^\s+/.test(raw) && sc.steps.length) return; // continuation of a bullet
    cap.errors.push(`${where}: unexpected line in a scenario: ${line.slice(0, 60)}`);
  });
  return cap;
}

/** The step expressions of openspec/STEPS.md. */
export function readSteps(root = ROOT) {
  const file = join(root, 'openspec/STEPS.md');
  if (!existsSync(file)) return { file, steps: [], errors: [`${file} does not exist`] };
  const registry = new ParameterTypeRegistry();
  const steps = [];
  const errors = [];
  let inSteps = false;
  readFileSync(file, 'utf8')
    .split('\n')
    .forEach((line, i) => {
      if (/^## /.test(line)) inSteps = /^## Steps\b/.test(line);
      if (!inSteps) return;
      const m = /^- `([^`]+)`/.exec(line);
      // Expressions that themselves contain backticks are written with double backticks.
      const m2 = /^- ``(.+?)``/.exec(line);
      const source = m2 ? m2[1].trim() : m ? m[1] : null;
      if (!source) return;
      try {
        if (/\{(?!string\}|int\}|float\}|word\})[^}]*\}/.test(source)) {
          throw new Error('only {string} {int} {float} {word} are allowed');
        }
        const expr = new CucumberExpression(source, registry);
        steps.push({ source, expr, where: `${file}:${i + 1}` });
      } catch (e) {
        errors.push(`${file}:${i + 1}: ${source}: ${e.message}`);
      }
    });
  return { file, steps, errors };
}

/** The expressions that match a step text. */
export function matchStep(steps, text) {
  return steps.filter((s) => s.expr.match(text) !== null);
}

/** Every case of spec/cases and spec/extra-cases: { name, dir, data }. */
export function readCases(root = ROOT) {
  const out = [];
  for (const sub of ['spec/cases', 'spec/extra-cases']) {
    const dir = join(root, sub);
    if (!existsSync(dir)) continue;
    for (const name of readdirSync(dir).sort()) {
      const file = join(dir, name, 'case.toml');
      if (!existsSync(file)) continue;
      out.push({ name, dir: join(dir, name), data: parseToml(readFileSync(file, 'utf8')) });
    }
  }
  return out;
}

export function casePlatforms(c) {
  return Array.isArray(c.data.platforms) ? c.data.platforms : PLATFORMS;
}

/** The automated scenarios of a platform, keyed "<capability>: <scenario name>". */
export function automatedScenarios(caps, platform) {
  const out = [];
  for (const cap of caps) {
    for (const req of cap.requirements) {
      for (const sc of req.scenarios) {
        if (sc.manual) continue;
        if (platform && !(sc.platforms || []).includes(platform)) continue;
        out.push(sc);
      }
    }
  }
  return out;
}

export function scenarioKey(sc) {
  return `${sc.capability}: ${sc.name}`;
}
