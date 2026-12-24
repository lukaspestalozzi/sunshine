// The lint of the capability specs: the format of STEPS.md section 2 (lib/spec-file.mjs) and the
// content of every scenario against the vocabulary. Trust-critical (QA-8).

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { countedText, parseSpec } from './spec-file.mjs';
import { candidates, matchStep, PLATFORMS, STEP_CONSTRAINTS, TOLERANCE_KINDS } from './steps-doc.mjs';
import { toleranceKind } from './types.mjs';

const TAGS = PLATFORMS.map((p) => `@${p}`);
const CASE_STEPS = [199, 200, 201];
const LAUNCH_STEPS = [51, 52];
const ID_SCOPE = { REG: ['android', 'ios'], SITE: ['web'], ANDROID: ['android'], APPLE: ['ios'] };
const TEXT_SCOPE = { 'Apps:': ['android', 'ios'], 'Web:': ['web'], 'Android:': ['android'], 'iOS:': ['ios'] };
const PLATFORM_NAMES = { android: 'Android', ios: 'iOS', web: 'the web' };

/** The cases of a repository: the folders of spec/cases and spec/extra-cases, by name. */
export function caseNames(root) {
  const out = new Map();
  for (const dir of ['spec/cases', 'spec/extra-cases']) {
    const abs = path.join(root, dir);
    if (!existsSync(abs)) continue;
    for (const name of readdirSync(abs).sort()) {
      const sub = path.join(abs, name);
      if (!statSync(sub).isDirectory()) continue;
      // a folder without a case.toml is no case: the lint refuses its name, the rule check reports it
      out.set(name, { name, dir, file: path.join(sub, 'case.toml'), valid: existsSync(path.join(sub, 'case.toml')) });
    }
  }
  return out;
}

/**
 * The platform scope of a requirement as far as it follows mechanically (2.2, 2.4): from the id
 * (REG, SITE, ANDROID, APPLE) and from a text that starts with `Apps:`, `Web:`, `Android:` or
 * `iOS:`. Returns { platforms: [...] | null, sources: [...] }; null means "not derivable".
 */
export function derivedScope(requirement) {
  const sources = [];
  let platforms = null;
  const narrow = (list, source) => {
    sources.push(source);
    platforms = platforms === null ? [...list] : platforms.filter((p) => list.includes(p));
  };
  if (requirement.id) {
    const prefix = requirement.id.split('-')[0];
    if (ID_SCOPE[prefix]) narrow(ID_SCOPE[prefix], `a rule of ${prefix}`);
  }
  const first = (requirement.textLines.find((l) => l.trim() !== '') ?? '').trim();
  for (const [start, list] of Object.entries(TEXT_SCOPE)) {
    if (first.startsWith(start)) narrow(list, `its text starts with \`${start}\``);
  }
  return { platforms, sources };
}

function readTagLine(line) {
  const problems = [];
  if (line === null) return { platforms: [], problems };
  const tokens = line.split(' ');
  if (line !== line.trim() || tokens.includes('')) problems.push('the tags are separated by one space, with nothing before or after');
  const tags = line.trim().split(/\s+/);
  const unknown = tags.filter((t) => !TAGS.includes(t));
  if (unknown.length) problems.push(`${unknown.map((t) => `\`${t}\``).join(', ')}: only the platform tags \`@android\`, \`@ios\` and \`@web\` are written (2.3)`);
  const known = tags.filter((t) => TAGS.includes(t));
  if (new Set(known).size !== known.length) problems.push('a platform tag is written twice');
  const ordered = TAGS.filter((t) => known.includes(t));
  if (new Set(known).size === known.length && known.join(' ') !== ordered.join(' ')) problems.push('the tags stand in the order `@android @ios @web` (2.3)');
  return { platforms: ordered.map((t) => t.slice(1)), problems };
}

/**
 * Lints one parsed spec against the vocabulary. Adds to spec.findings, and to each scenario:
 * kind ('behaviour' | 'case' | 'manual'), journey, platforms, caseName, steps[].match (the step of
 * section 6, or null) and steps[].captures.
 */
export function lintParsed(spec, vocabulary, { cases }) {
  const add = (line, code, message, ctx) => spec.findings.push({ file: spec.file, line, code, message, ...ctx });

  // requirements
  const reqNames = new Map();
  for (const r of spec.requirements) {
    const ctx = { requirement: r.name };
    if (reqNames.has(r.name)) add(r.line, 'duplicate-requirement', `the requirement name is used twice in the file (also line ${reqNames.get(r.name)}) (2.2)`, ctx);
    else reqNames.set(r.name, r.line);
    const text = countedText(r.textLines);
    r.text = text;
    if (text !== '') {
      if (!/\b(?:SHALL|MUST)\b/.test(text)) add(r.textLine, 'requirement-modal', 'the text holds neither `SHALL` nor `MUST` in capitals (2.2)', ctx);
      if (text.length > 500) add(r.textLine, 'requirement-length', `the text has ${text.length} characters, counted as 2.2 says; at most 500`, ctx);
    }
    r.scope = derivedScope(r);
    if (r.scope.platforms && r.scope.platforms.length === 0) add(r.line, 'scope', `the requirement's scope is empty: ${r.scope.sources.join(', and ')} (2.4)`, ctx);
  }

  // scenarios
  const scenarioNames = new Map();
  for (const sc of spec.scenarios) {
    const r = sc.requirement;
    const ctx = { requirement: r ? r.name : undefined, scenario: sc.name };
    if (scenarioNames.has(sc.name)) add(sc.line, 'duplicate-scenario', `the scenario name is used twice in the file (also line ${scenarioNames.get(sc.name)}) (2.3)`, ctx);
    else scenarioNames.set(sc.name, sc.line);
    if (sc.name.endsWith('.')) add(sc.line, 'scenario-heading', 'the name ends with a period (2.3)', ctx);
    const manual = sc.name.startsWith('Manual check: ');
    if (!manual && /^manual\s*check/i.test(sc.name)) add(sc.line, 'scenario-heading', 'a manual check is named `Manual check: <name>`, written exactly so (2.6)', ctx);
    sc.journey = sc.name.startsWith('Journey: ');
    if (!sc.journey && /^journey\s*:/i.test(sc.name)) add(sc.line, 'scenario-heading', 'a journey is named `Journey: <name>`, written exactly so (2.3)', ctx);

    const tags = readTagLine(sc.tagLine);
    sc.platforms = tags.platforms;
    for (const p of tags.problems) add(sc.tagLineNumber, 'tag-line', p, ctx);
    if (sc.tagLine !== null && tags.platforms.length === 0 && tags.problems.length === 0) add(sc.tagLineNumber, 'tag-line', 'the scenario names no platform', ctx);
    if (r && r.scope.platforms && r.scope.platforms.length) {
      const outside = sc.platforms.filter((p) => !r.scope.platforms.includes(p));
      if (outside.length) add(sc.tagLineNumber ?? sc.line, 'tag-scope', `${outside.map((p) => `\`@${p}\``).join(', ')} outside the requirement's scope (${r.scope.sources.join(', and ')}): a scenario never carries a tag outside its requirement's scope (2.4)`, ctx);
    }

    // keywords
    if (sc.steps.length === 0) add(sc.line, 'steps', 'the scenario has no step (2.3)', ctx);
    let kind = null;
    let seenLater = false;
    sc.steps.forEach((s, k) => {
      if (k === 0 && s.keyword !== 'GIVEN' && s.keyword !== 'WHEN') add(s.line, 'keyword-order', 'the first step is a `GIVEN` or a `WHEN` (2.3)', ctx);
      if (s.keyword !== 'AND') {
        if (s.keyword === 'GIVEN' && seenLater) add(s.line, 'keyword-order', 'a `GIVEN` after a `WHEN` or a `THEN`: the `GIVEN` steps come first (2.3)', ctx);
        kind = s.keyword;
        if (kind !== 'GIVEN') seenLater = true;
      }
      s.kind = kind;
    });
    if (sc.steps.length && !sc.steps.some((s) => s.keyword === 'THEN')) add(sc.line, 'keyword-order', 'the scenario has no `THEN` (2.3)', ctx);

    // steps
    for (const s of sc.steps) {
      s.match = null;
      s.captures = [];
      const hits = s.text === '' ? [] : matchStep(vocabulary, s.text);
      if (hits.length === 1 && hits[0].readings.length === 1) {
        s.match = hits[0].step;
        s.captures = hits[0].readings[0];
      }
      if (manual) {
        // 2.6: plain English where no pattern fits; only the format is checked
        if (s.table.length && !s.text.endsWith(':')) add(s.table[0].line, 'data-table', 'a data table below a step whose text does not end with `:` (2.3)', ctx);
        checkTableShape(s, null, add, ctx);
        continue;
      }
      if (hits.length > 1) {
        add(s.line, 'step-ambiguous', `the step matches ${hits.length} patterns of section 6 (steps ${hits.map((h) => h.step.number).join(', ')})`, ctx);
        continue;
      }
      if (hits.length === 1 && hits[0].readings.length > 1) {
        add(s.line, 'step-ambiguous', `the step can be read as step ${hits[0].step.number} in ${hits[0].readings.length} ways`, ctx);
        continue;
      }
      if (hits.length === 0) {
        explainNoMatch(s, vocabulary, add, ctx);
        if (s.table.length) checkTableShape(s, null, add, ctx);
        continue;
      }
      const st = s.match;
      // the step's own constraints
      for (const problem of constraintProblems(st, s.captures)) add(s.line, 'step-parameter', problem, ctx);
      // data table
      if (st.dataTable) {
        if (s.table.length === 0) add(s.line, 'data-table', `step ${st.number} takes a data table: its header row is missing (2.3)`, ctx);
        else checkTableShape(s, st.dataTable, add, ctx);
      } else if (s.table.length) {
        add(s.table[0].line, 'data-table', `step ${st.number} takes no data table (its pattern does not end with \`:\`) (2.3)`, ctx);
      }
      // platforms
      const missing = sc.platforms.filter((p) => !st.on.includes(p));
      if (missing.length) add(s.line, 'step-platform', `step ${st.number} (\`${st.pattern}\`) is not available on ${missing.map((p) => PLATFORM_NAMES[p]).join(' and ')}, which the scenario's tags name (2.4)`, ctx);
      for (const cap of s.captures) {
        if (!cap.type) continue;
        const en = vocabulary.enums.find((e) => e.name === cap.type);
        const value = en && en.values.find((v) => v.value === cap.text);
        if (value && value.only) {
          const bad = sc.platforms.filter((p) => !value.only.includes(p));
          if (bad.length) add(s.line, 'step-platform', `the value \`${cap.text}\` of {${cap.type}} is not available on ${bad.map((p) => PLATFORM_NAMES[p]).join(' and ')}, which the scenario's tags name (3.3)`, ctx);
        }
      }
      const c = STEP_CONSTRAINTS[st.number];
      if (c && c.insetsOnly && s.captures.some((x) => x.type === 'insets')) {
        const bad = sc.platforms.filter((p) => !c.insetsOnly.includes(p));
        if (bad.length) add(s.line, 'step-platform', `step ${st.number} takes insets only on the web; the scenario's tags name ${bad.map((p) => PLATFORM_NAMES[p]).join(' and ')}`, ctx);
      }
    }

    // kind
    sc.manual = manual;
    sc.caseName = null;
    const numbers = sc.steps.map((s) => (s.match ? s.match.number : null));
    const usesCaseStep = !manual && numbers.some((x) => CASE_STEPS.includes(x));
    sc.kind = manual ? 'manual' : usesCaseStep ? 'case' : 'behaviour';
    if (usesCaseStep) {
      const exact = sc.steps.length === 3 && numbers.join() === CASE_STEPS.join() && sc.steps.map((s) => s.keyword).join() === 'GIVEN,WHEN,THEN';
      if (!exact) add(sc.line, 'case-scenario', 'a scenario that uses a step of a case has exactly the three steps of 2.5: `GIVEN the case …`, `WHEN the case runs`, `THEN the result of the case is as expected`', ctx);
      const given = sc.steps.find((s) => s.match && s.match.number === 199);
      if (given) {
        const name = given.captures.find((x) => x.type === 'text').text.slice(1, -1);
        sc.caseName = name;
        if (!cases.has(name) || !cases.get(name).valid) add(given.line, 'case-unknown', `no case \`${name}\`: neither spec/cases/${name}/case.toml nor spec/extra-cases/${name}/case.toml exists (2.5)`, ctx);
      }
    }

    // the tags that the generator adds (2.7), and what they need
    const gen = generatedTags(sc);
    sc.generatedTags = gen.tags;

    // journeys (2.3), and which run holds a step that needs the emulator (4.8)
    if (sc.journey) {
      if (sc.platforms.includes('web')) add(sc.tagLineNumber ?? sc.line, 'journey', 'a journey is never tagged `@web`: the browser runs every scenario of the website (2.3)', ctx);
      if (r && (!r.scope.platforms || r.scope.platforms.includes('web'))) add(sc.line, 'journey', "a journey stands in a requirement without the website in its scope: a rule of the apps, or a text that starts with `Apps:`, `Android:` or `iOS:` (2.3)", ctx);
      if (sc.kind === 'case' || gen.tags.includes('@timing')) add(sc.line, 'journey', 'a journey is no case scenario and uses no step of 6.16 (2.3)', ctx);
    } else if (!manual && sc.platforms.includes('android') && gen.tags.includes('@emulator') && !gen.tags.includes('@timing')) {
      const s = sc.steps.find((x) => x.match && x.match.needsEmulator);
      add(s.line, 'journey', `step ${s.match.number} needs the emulator, which runs only journeys and timing scenarios (4.8): no run would hold this scenario`, ctx);
    }
    if (!manual) for (const p of gen.problems) add(p.line, 'device-tag', p.message, ctx);
  }
  spec.findings.sort((a, b) => a.line - b.line);
  return spec;
}

function checkTableShape(step, columns, add, ctx) {
  if (step.table.length === 0) return;
  const header = step.table[0];
  for (const row of step.table.slice(1)) {
    if (row.cells.length !== header.cells.length) add(row.line, 'data-table', `the row has ${row.cells.length} cells, the header row has ${header.cells.length} (2.3)`, ctx);
  }
  if (new Set(header.cells).size !== header.cells.length) add(header.line, 'data-table', 'a column is named twice in the header row', ctx);
  if (header.cells.some((c) => c === '')) add(header.line, 'data-table', 'a column of the header row has no name', ctx);
  if (!columns) return;
  const allowed = [...columns.required, ...columns.optional];
  const unknown = header.cells.filter((c) => c !== '' && !allowed.includes(c));
  if (unknown.length) add(header.line, 'data-table', `the header row names ${unknown.map((c) => `\`${c}\``).join(', ')}; the step names the columns ${allowed.map((c) => `\`${c}\``).join(', ')} (2.3)`, ctx);
  const missing = columns.required.filter((c) => !header.cells.includes(c));
  if (missing.length) add(header.line, 'data-table', `the header row lacks the column${missing.length > 1 ? 's' : ''} ${missing.map((c) => `\`${c}\``).join(', ')}`, ctx);
  if (columns.atLeastOne && header.cells.length === 0) add(header.line, 'data-table', 'the header row names no column', ctx);
}

function constraintProblems(st, captures) {
  const out = [];
  const params = captures.filter((c) => c.type);
  const number = (t) => Number(t.replace('−', '-'));
  const c = STEP_CONSTRAINTS[st.number];
  if (c) {
    if (c.whole) {
      const p = params.filter((x) => x.type === c.whole.of)[c.whole.param];
      if (!/^(?:0|[1-9]\d*)$/.test(p.text) || +p.text < c.whole.min) out.push(`step ${st.number}: \`${p.text}\` must be a whole number, ${c.whole.min} or more`);
    }
    if (c.positive) {
      for (const p of params.filter((x) => x.type === c.positive)) {
        if (!(number(p.text) > 0)) out.push(`step ${st.number}: \`${p.text}\` must be a positive number`);
      }
    }
    if (c.oneOf) {
      const p = params.filter((x) => x.type === c.oneOf.of)[c.oneOf.param];
      const inner = p.text.slice(1, -1);
      if (!c.oneOf.values.includes(inner)) out.push(`step ${st.number}: \`${inner}\` is none of ${c.oneOf.values.map((v) => `\`${v}\``).join(', ')}`);
    }
  }
  const tol = params.find((x) => x.type === 'tolerance');
  if (tol) {
    const kind = toleranceKind(tol.text);
    const allowed = TOLERANCE_KINDS[st.number];
    if (!allowed.includes(kind)) {
      const show = (k) => (k === '' ? '`(±{n})`' : k === '°' ? '`(±{n}°)`' : `\`(±{n} ${k})\``);
      out.push(`step ${st.number}: the tolerance \`${tol.text}\` is not in the unit of the value; this step takes ${allowed.map(show).join(' or ')} (3.2)`);
    }
  }
  return out;
}

function explainNoMatch(step, vocabulary, add, ctx) {
  // would it match if every `#…` target were a listed test id?
  const state = vocabulary.readerState;
  state.laxTargets = true;
  state.unknownIds = [];
  let lax;
  try {
    lax = matchStep(vocabulary, step.text);
  } finally {
    state.laxTargets = false;
  }
  if (lax.length) {
    const ids = new Set();
    for (const cap of lax[0].readings[0]) {
      if (!cap.type) continue;
      for (const m of cap.text.matchAll(/`#([^`]*)`/g)) {
        if (!vocabulary.testIds.some((t) => t.regex.test(m[1])) && state.unknownIds.includes(`#${m[1]}`)) ids.add(`#${m[1]}`);
      }
    }
    state.unknownIds = [];
    add(step.line, 'test-id', `${[...ids].map((x) => `\`${x}\``).join(', ')}: no such test id in STEPS.md section 10 (the step would be step ${lax[0].step.number})`, ctx);
    return;
  }
  state.unknownIds = [];
  const shapes = candidates(vocabulary, step.text);
  if (shapes.length) {
    const shown = shapes.slice(0, 3).map((s) => `step ${s.number} \`${s.pattern}\``).join('; ');
    add(step.line, 'step-parameter', `the step has the shape of ${shown}${shapes.length > 3 ? '; …' : ''}, but its parameters are not written as their types say (section 3)`, ctx);
  } else {
    add(step.line, 'step-unknown', 'the step matches no pattern of section 6 as a whole (2.3)', ctx);
  }
}

/**
 * The tags that the generator adds to a scenario (2.7), after its platform tags:
 * `@<ID>`, `@case`, `@timing`, `@journey`, the device tags, `@emulator`.
 */
export function generatedTags(sc) {
  const tags = [];
  const problems = [];
  if (sc.requirement && sc.requirement.id) tags.push(`@${sc.requirement.id}`);
  if (sc.kind === 'case') tags.push('@case');
  const matched = sc.steps.filter((s) => s.match);
  if (matched.some((s) => s.match.timing)) tags.push('@timing');
  if (sc.journey) tags.push('@journey');
  const firstLaunch = sc.steps.findIndex((s) => s.match && LAUNCH_STEPS.includes(s.match.number));
  const beforeLaunch = (s) => firstLaunch < 0 || sc.steps.indexOf(s) < firstLaunch;
  const one = (family, found) => {
    const distinct = [...new Set(found.map((f) => f.tag))];
    if (distinct.length > 1) problems.push({ line: found[1].line, message: `the scenario names two devices (${distinct.map((t) => `\`${t}\``).join(', ')}): the runner picks one device before the first step (2.7)` });
    if (distinct.length) tags.push(distinct[0]);
  };
  const params = (s, type) => s.captures.filter((c) => c.type === type).map((c) => c.text);
  for (const s of matched) {
    const c = STEP_CONSTRAINTS[s.match.number];
    if (c && c.beforeLaunch && !beforeLaunch(s)) problems.push({ line: s.line, message: `step ${s.match.number} names the device, which the runner picks before the scenario starts: it stands before the first launch (2.7)` });
  }
  one('android', matched.filter((s) => s.match.number === 211).map((s) => ({ tag: `@android-${params(s, 'n')[0]}`, line: s.line })));
  if (matched.some((s) => s.match.number === 212)) tags.push('@no-play-services');
  one('browser', matched.filter((s) => s.match.number === 216).map((s) => ({ tag: `@browser-${params(s, 'text')[0].slice(1, -1).toLowerCase()}`, line: s.line })));
  one('window', matched.filter((s) => s.match.number === 44 && beforeLaunch(s)).map((s) => {
    const [w, h] = params(s, 'n');
    return { tag: `@window-${w}x${h}`, line: s.line };
  }));
  if (matched.some((s) => s.match.needsEmulator)) tags.push('@emulator');
  return { tags, problems };
}

/** Parses and lints the given files. Returns the parsed specs, findings included. */
export function lintFiles(files, vocabulary, { root }) {
  const cases = caseNames(root);
  const out = [];
  for (const f of files) {
    const rel = path.relative(root, f.file).startsWith('..') ? f.file : path.relative(root, f.file);
    if (f.missing || !existsSync(f.file)) {
      out.push({ file: rel, capability: f.capability, requirements: [], scenarios: [], findings: [{ file: rel, line: 1, code: 'file-shape', message: 'the capability folder holds no spec.md' }] });
      continue;
    }
    const spec = parseSpec(readFileSync(f.file, 'utf8'), { file: rel, capability: f.capability });
    lintParsed(spec, vocabulary, { cases });
    out.push(spec);
  }
  return out;
}

/** One line for a finding: file, line, requirement and scenario, reason. */
export function formatFinding(f) {
  const where = [f.requirement ? `requirement "${f.requirement}"` : null, f.scenario ? `scenario "${f.scenario}"` : null].filter(Boolean).join(', ');
  return `${f.file}:${f.line}: [${f.code}] ${where ? `${where}: ` : ''}${f.message}`;
}
