// A small Gherkin reader for the scenario check (TEST-1). Trust-critical (PROJ-3).
//
// It reads the feature files that a platform runs as a Gherkin runner reads them, without any code
// of the generator, so that the scenario check compares what runs with the specs. It knows the
// parts of Gherkin that the runnable copies can hold (STEPS.md 2.7): comments, tags, `Feature:`,
// `Rule:`, `Scenario:` (or `Example:`), steps and data tables. Tags of a feature or a rule apply to
// each of its scenarios, as in Gherkin. Every other line, such as `Background:` (which would add
// steps to each scenario), `Scenario Outline:`, `Examples:`, a doc string, a description text or a
// language other than English, is reported as a problem rather than read in some way of its own.

const STEP = /^(Given|When|Then|And|But|\*) (.*)$/;

/**
 * Parses one feature file. Returns { file, feature, scenarios, problems }:
 *   feature:  the name after `Feature:`, or null
 *   scenario: { name, line, tags (with those of its feature and rule), steps }
 *   step:     { keyword, text, line, table: [[cell]] | null }
 */
export function parseFeature(text, file) {
  const lines = text
    .replace(/^﻿/, '')
    .split('\n')
    .map((l) => l.replace(/\r$/, ''));
  const problems = [];
  const problem = (line, message) => problems.push({ file, line, message });
  const scenarios = [];
  let feature = null;
  let featureTags = [];
  let ruleTags = [];
  let pendingTags = [];
  let scenario = null;
  let lastStep = null; // the step that a table row belongs to

  lines.forEach((raw, i) => {
    const n = i + 1;
    const line = raw.trim();
    if (line === '') return;
    if (line.startsWith('#')) {
      const language = /^#\s*language\s*:\s*(\S+)/.exec(line);
      if (language && language[1] !== 'en') problem(n, `the language ${language[1]}: the copies are in English`);
      return;
    }
    if (line.startsWith('@')) {
      // Tags, possibly followed by a comment.
      const words = line.replace(/\s+#.*$/, '').split(/\s+/);
      if (words.some((w) => !/^@\S+$/.test(w))) problem(n, `a tag line with a word that is no tag: ${line}`);
      pendingTags.push(...words);
      lastStep = null;
      return;
    }
    const keyword = /^([A-Za-z ]+):\s*(.*)$/.exec(line);
    if (keyword && !STEP.test(line)) {
      const [, word, name] = keyword;
      lastStep = null;
      if (word === 'Feature') {
        if (feature !== null) problem(n, 'a second Feature in one file');
        feature = name.trim();
        featureTags = pendingTags;
      } else if (word === 'Rule') {
        if (feature === null) problem(n, 'a Rule before the Feature');
        ruleTags = pendingTags;
        scenario = null;
      } else if (word === 'Scenario' || word === 'Example') {
        if (feature === null) problem(n, 'a Scenario before the Feature');
        scenario = { name: name.trim(), line: n, tags: [...featureTags, ...ruleTags, ...pendingTags], steps: [] };
        scenarios.push(scenario);
      } else {
        problem(n, `"${word}:" is not used by the runnable copies (STEPS.md 2.7)`);
        scenario = null;
      }
      pendingTags = [];
      return;
    }
    if (pendingTags.length > 0) problem(n, 'tags that are not followed by a Feature, Rule or Scenario');
    pendingTags = [];
    const step = STEP.exec(line);
    if (step) {
      if (!scenario) {
        problem(n, 'a step outside a scenario');
        lastStep = null;
        return;
      }
      lastStep = { keyword: step[1], text: step[2].trim(), line: n, table: null };
      scenario.steps.push(lastStep);
      return;
    }
    if (line.startsWith('|')) {
      if (!lastStep) problem(n, 'a table row that does not follow a step');
      else if (!/(?<!\\)\|$/.test(line)) problem(n, 'a table row that does not end with |');
      else (lastStep.table ??= []).push(gherkinCells(line));
      return;
    }
    lastStep = null;
    if (line.startsWith('"""') || line.startsWith('```'))
      problem(n, 'a doc string: the copies have none (STEPS.md 2.7)');
    else problem(n, `a line that is not part of a runnable copy: ${line}`);
  });

  if (feature === null) problems.push({ file, line: 1, message: 'no Feature' });
  if (pendingTags.length > 0) problems.push({ file, line: lines.length, message: 'tags at the end of the file' });
  for (const s of scenarios) {
    for (const step of s.steps) {
      if (step.table && step.table.some((row) => row.length !== step.table[0].length)) {
        problem(step.line, 'a table whose rows have different numbers of cells');
      }
    }
  }
  return { file, feature, scenarios, problems };
}

/**
 * The cells of a Gherkin table row, as a Gherkin runner reads them: split at each `|` that is not
 * escaped, each cell trimmed, `\|` read as `|`, `\\` as `\` and `\n` as a line break.
 */
export function gherkinCells(row) {
  const cells = [];
  let cell = '';
  const body = row.trim().slice(1); // after the first |
  for (let i = 0; i < body.length; i += 1) {
    const c = body[i];
    if (c === '\\' && i + 1 < body.length) {
      const next = body[i + 1];
      cell += next === 'n' ? '\n' : next === '|' || next === '\\' ? next : `\\${next}`;
      i += 1;
    } else if (c === '|') {
      cells.push(cell.trim());
      cell = '';
    } else cell += c;
  }
  return cells; // what follows the last | is not a cell
}
