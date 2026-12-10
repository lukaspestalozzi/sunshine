// Reading the rules of `spec/SPEC.md` and the capability specs `openspec/specs/<capability>/spec.md`
// with their requirements and scenarios, in the format of `openspec/STEPS.md` 2.1–2.6.
// Trust-critical (PROJ-3): every check and the generator read the specs through this file.
//
// The reader is strict: every line inside `## Requirements` must be a requirement heading, a
// requirement's text, a scenario heading, a tag line, a step or a data table row. Anything else
// is recorded as a problem with its line, and the scenario check reports every problem (TEST-1).

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export const PLATFORM_TAGS = ['@android', '@ios', '@web'];
const ID = /^[A-Z]+-\d+$/;

// --- spec/SPEC.md ---------------------------------------------------------------------------------

/**
 * The rules of the spec: { rules: [{ id, title, section, scope, line }], knownIds: Set }.
 * A rule is a paragraph that starts with a bold id and title, `**HOR-6 Title.**` (0.2), in sections
 * 1–8 or Appendix A (TEST-2). `knownIds` holds every id the spec defines anywhere: the bold ids of
 * all sections and appendices, and the ids in the first column of a table, such as REF-1.
 * `scope` is the rule's platform tags (STEPS.md 2.4): section 6 Android, 7 iOS, 8 the website; a
 * rule or a subsection marked "(apps only)" the apps; a rule whose text starts with `Web:`,
 * `Android:` or `iOS:` (0.2: such a sentence states what that platform does, and here it is the
 * whole rule, as in STORE-6) that platform; a rule of SCOPE_BY_CONTENT the platforms named there;
 * every other rule all three.
 */
// Rules whose text concerns one platform only but carries no mark of 0.2. Each entry is reported
// to the product owner as a finding (docs/generation/web-findings.md), so that the spec can add the
// mark; the entry is removed when it does.
//   NET-2 "Website identification": every sentence is about the website ("the website MUST ...").
const SCOPE_BY_CONTENT = { 'NET-2': ['@web'] };
const LEADING_PLATFORM = { 'Web:': ['@web'], 'Android:': ['@android'], 'iOS:': ['@ios'] };

export function readSpecRules(specText) {
  const rules = [];
  const knownIds = new Set();
  let section = '';
  let subsection = '';
  specText.split('\n').forEach((line, i) => {
    const h2 = /^## (\d+|Appendix [A-Z])\b/.exec(line);
    if (h2) {
      section = h2[1].replace('Appendix ', '');
      subsection = '';
      return;
    }
    if (line.startsWith('## ')) section = ''; // a level-2 heading of no numbered section
    if (line.startsWith('### ')) subsection = line;
    const tableId = /^\| ([A-Z]+-\d+) \|/.exec(line);
    if (tableId) knownIds.add(tableId[1]);
    const bold = /^\*\*([A-Z]+-\d+) /.exec(line);
    if (!bold) return;
    knownIds.add(bold[1]);
    if (!/^[1-8A]$/.test(section)) return;
    const title = /^\*\*[A-Z]+-\d+ (.+?)\.\*\*/.exec(line)?.[1] ?? '';
    const appsOnly = title.includes('(apps only)') || subsection.includes('(apps only)');
    const lead = /^\*\*[A-Z]+-\d+ .+?\.\*\* (Web:|Android:|iOS:)/.exec(line)?.[1];
    const scope = SCOPE_BY_CONTENT[bold[1]]
      ? [...SCOPE_BY_CONTENT[bold[1]]]
      : lead
        ? [...LEADING_PLATFORM[lead]]
        : section === '6'
          ? ['@android']
          : section === '7'
            ? ['@ios']
            : section === '8'
              ? ['@web']
              : appsOnly
                ? ['@android', '@ios']
                : [...PLATFORM_TAGS];
    rules.push({ id: bold[1], title, section, scope, line: i + 1 });
  });
  return { rules, knownIds };
}

// --- openspec/specs/<capability>/spec.md ------------------------------------------------------------

/**
 * Parses one capability file. Returns { capability, file, requirements, problems }:
 *   requirement: { name, id, line, text: [lines], scenarios }
 *   scenario:    { name, line, requirement, tagLine, tags, steps, manual }
 *   step:        { keyword: 'GIVEN'|'WHEN'|'THEN'|'AND', text, line, rows: [raw table rows] | null }
 *   problem:     { file, line, message }
 * `id` is the first word of the requirement's name when it has the form of an id, else ''.
 * `tagLine` is the first line under the scenario heading when it starts with `@`, else null;
 * `tags` its words. Table rows are the lines below a step without their two-space indentation.
 */
export function parseCapability(text, capability, file) {
  const lines = text
    .replace(/^﻿/, '')
    .split('\n')
    .map((l) => l.replace(/\r$/, ''));
  const requirements = [];
  const problems = [];
  const problem = (line, message) => problems.push({ file, line, message });
  let seenRequirements = false; // after the `## Requirements` heading
  let requirement = null;
  let scenario = null; // the scenario whose body is being read, until its blank line
  let afterScenario = false; // a scenario has ended since the last heading

  lines.forEach((line, i) => {
    const n = i + 1;
    if (/^\s*(```|~~~)/.test(line) && seenRequirements)
      problem(n, 'a code block inside ## Requirements (STEPS.md 2.1)');
    const heading = /^(#{1,6}) /.exec(line);
    if (heading) {
      scenario = null;
      afterScenario = false;
      const req = /^### Requirement: (\S.*)$/.exec(line);
      const scen = /^#### Scenario: (\S.*)$/.exec(line);
      if (!seenRequirements) {
        if (line === '## Requirements') seenRequirements = true;
        else if (req || scen) problem(n, 'a requirement or scenario before ## Requirements (STEPS.md 2.1)');
      } else if (req) {
        const name = req[1].trim();
        const first = name.split(' ')[0];
        requirement = { name, id: ID.test(first) ? first : '', line: n, text: [], scenarios: [] };
        requirements.push(requirement);
      } else if (scen) {
        if (!requirement) problem(n, 'a scenario outside a requirement (STEPS.md 2.1)');
        const name = scen[1].trim();
        scenario = {
          name,
          line: n,
          requirement: requirement?.name ?? '',
          tagLine: null,
          tags: [],
          steps: [],
          manual: name.startsWith('Manual check:'),
          bodyLines: 0,
        };
        requirement?.scenarios.push(scenario);
      } else {
        problem(n, 'inside ## Requirements only "### Requirement: " and "#### Scenario: " headings (STEPS.md 2.1)');
      }
      return;
    }
    if (!seenRequirements) return; // the title and the purpose
    if (line.trim() === '') {
      if (scenario) {
        scenario = null;
        afterScenario = true;
      }
      return;
    }
    if (!scenario) {
      if (afterScenario) problem(n, 'text after the blank line that ends a scenario (STEPS.md 2.3)');
      else if (!requirement) problem(n, 'text inside ## Requirements outside a requirement (STEPS.md 2.1)');
      else if (/^\s*([-*+] |@|\|)/.test(line)) {
        // Probably a scenario that lost its heading: its steps would otherwise vanish into the text.
        problem(
          n,
          'a list, tag line or table in a requirement\'s text (STEPS.md 2.2); a step needs its "#### Scenario:"',
        );
      } else requirement.text.push(line);
      return;
    }
    readScenarioLine(scenario, line, n, problem);
  });

  if (!seenRequirements) problem(1, 'no "## Requirements" heading (STEPS.md 2.1)');
  checkScenarios(requirements, problem);
  for (const r of requirements) for (const s of r.scenarios) delete s.bodyLines;
  return { capability, file, requirements, problems };
}

/** One line of a scenario's body: the tag line, a step or a data table row. */
function readScenarioLine(scenario, line, n, problem) {
  const first = scenario.bodyLines === 0;
  scenario.bodyLines += 1;
  if (first && line.startsWith('@')) {
    scenario.tagLine = line;
    scenario.tags = line.trim().split(/\s+/);
    return;
  }
  if (first) problem(n, 'the first line under a scenario heading must be its tag line (STEPS.md 2.3)');
  const step = /^- (GIVEN|WHEN|THEN|AND) (\S.*)$/.exec(line);
  if (step) {
    scenario.steps.push({ keyword: step[1], text: step[2].trimEnd(), line: n, rows: null });
    return;
  }
  if (/^\s*\|/.test(line)) {
    const last = scenario.steps.at(-1);
    if (!last || last.closed) problem(n, 'a data table row that does not follow its step (STEPS.md 2.3)');
    else if (!/^ {2}\|.*\|\s*$/.test(line)) {
      problem(n, 'a data table row is indented by two spaces and starts and ends with | (STEPS.md 2.3)');
    } else (last.rows ??= []).push(line.trim());
    return;
  }
  // Rows belong to the step right above them; any other line closes the step.
  if (scenario.steps.length > 0) scenario.steps.at(-1).closed = true;
  if (/^\s*[-*+] /.test(line) || /^-\S/.test(line)) {
    problem(n, 'a step is "- ", GIVEN, WHEN, THEN or AND in capitals, one space and its text (STEPS.md 2.3)');
  } else {
    problem(n, 'not a tag line, a step or a data table row (STEPS.md 2.3)');
  }
}

/** The rules of STEPS.md 2.3 for each scenario as a whole, and unique names (2.2, 2.3). */
function checkScenarios(requirements, problem) {
  const requirementNames = new Set();
  const scenarioNames = new Set();
  for (const r of requirements) {
    if (requirementNames.has(r.name)) problem(r.line, `a second requirement named "${r.name}" (STEPS.md 2.2)`);
    requirementNames.add(r.name);
    for (const s of r.scenarios) {
      if (scenarioNames.has(s.name)) problem(s.line, `a second scenario named "${s.name}" in this file (STEPS.md 2.3)`);
      scenarioNames.add(s.name);
      for (const step of s.steps) {
        delete step.closed;
        if (step.rows) checkTable(step, problem);
      }
      if (s.steps.length === 0) {
        problem(s.line, 'a scenario without steps (STEPS.md 2.3)');
        continue;
      }
      if (!['GIVEN', 'WHEN'].includes(s.steps[0].keyword))
        problem(s.steps[0].line, 'the first step is a GIVEN or a WHEN (STEPS.md 2.3)');
      if (!s.steps.some((step) => step.keyword === 'THEN'))
        problem(s.line, 'a scenario without a THEN step (STEPS.md 2.3)');
    }
  }
}

/** A data table: a header row, no separator row, the same number of cells in every row. */
function checkTable(step, problem) {
  const cells = step.rows.map(splitCells);
  if (cells.some((row) => row.length > 0 && row.every((c) => /^:?-{3,}:?$/.test(c)))) {
    problem(step.line, 'a data table has no separator row (STEPS.md 2.3)');
  }
  if (cells.some((row) => row.length !== cells[0].length)) {
    problem(step.line, 'a data table has the same number of cells in every row (STEPS.md 2.3)');
  }
}

/** The cells of a table row `| a | b |`, trimmed, with `\|` read as `|` (STEPS.md 2.3). */
export function splitCells(row) {
  const inner = row.trim().replace(/^\|/, '').replace(/\|$/, '');
  return inner.split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, '|'));
}

/**
 * Why a tag line is not as STEPS.md 2.3 says (the platform tags of 2.4, in the order
 * `@android @ios @web`, one space apart, nothing else), or '' when it is.
 */
export function tagLineProblem(scenario) {
  if (scenario.tagLine === null) return 'no tag line with its platforms (TEST-3, STEPS.md 2.3)';
  const words = scenario.tags;
  const order = words.map((t) => PLATFORM_TAGS.indexOf(t));
  if (words.length === 0 || order.includes(-1)) {
    return `the tag line "${scenario.tagLine}" holds only @android, @ios and @web (STEPS.md 2.3)`;
  }
  if (order.some((o, i) => i > 0 && o <= order[i - 1]) || scenario.tagLine !== words.join(' ')) {
    return `the tag line "${scenario.tagLine}" is not in the order "@android @ios @web", one space apart (STEPS.md 2.3)`;
  }
  return '';
}

/** The case that a case scenario names, by its step `the case {text}` (STEPS.md 2.5), or ''. */
export function caseNameOf(scenario) {
  for (const step of scenario.steps) {
    const m = /^the case `([^`]*)`$/.exec(step.text);
    if (m) return m[1];
  }
  return '';
}

/**
 * Every capability file of the repository, in the order of their names:
 * [{ capability, file, requirements, problems }] (see parseCapability).
 */
export function readCapabilities(root) {
  const dir = join(root, 'openspec/specs');
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isDirectory() && existsSync(join(dir, e.name, 'spec.md')))
    .map((e) => e.name)
    .sort(byCodeUnits)
    .map((name) => {
      const file = `openspec/specs/${name}/spec.md`;
      return parseCapability(readFileSync(join(root, file), 'utf8'), name, file);
    });
}

/** Every scenario of the capabilities, in file order, with its capability: [{ capability, ...scenario }]. */
export function allScenarios(capabilities) {
  return capabilities.flatMap((c) =>
    c.requirements.flatMap((r) => r.scenarios.map((s) => ({ capability: c.capability, requirementId: r.id, ...s }))),
  );
}

/** A sort order that is the same on every machine, whatever its locale. */
export const byCodeUnits = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
