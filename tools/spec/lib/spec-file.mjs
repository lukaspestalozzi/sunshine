// Reads one capability spec, `openspec/specs/<capability>/spec.md`, in the format of STEPS.md 2.1
// to 2.6, and reports everything in it that the format forbids. Trust-critical (QA-8).
//
// The parser goes on after a finding, so that one run names every problem of a file. It reads
// structure only: which pattern a step matches is the lint's work (lib/lint-core.mjs).

import { splitTableRow, isSeparatorRow } from './markdown.mjs';

const DELTA_HEADING = /^## (ADDED|MODIFIED|REMOVED|RENAMED) Requirements$/;
const KEYWORDS = ['GIVEN', 'WHEN', 'THEN', 'AND'];

/** The text of a requirement as OpenSpec counts it (2.2): trimmed lines, blank ones left out. */
export function countedText(textLines) {
  return textLines.map((l) => l.trim()).filter((l) => l !== '').join('\n');
}

/** True when a text holds what looks like an HTML tag outside backticks (autolinks aside). */
function hasHtml(line) {
  const outside = line.replace(/`[^`]*`/g, '');
  return /<(?!https?:\/\/|mailto:)[A-Za-z/!][^>]*>/.test(outside);
}

/**
 * Parses a capability spec.
 * Returns { file, capability, delta, purpose, requirements, scenarios, findings }.
 * A finding is { file, line, code, message, requirement?, scenario? }.
 */
export function parseSpec(text, { file, capability = null } = {}) {
  const findings = [];
  const add = (line, code, message, ctx = {}) => findings.push({ file, line, code, message, ...ctx });
  if (text.charCodeAt(0) === 0xfeff) add(1, 'file-shape', 'the file starts with a byte order mark');
  if (text.includes('\r')) add(1, 'file-shape', 'the file has carriage returns; lines end with a line feed only');
  const lines = text.replace(/\r/g, '').split('\n');
  if (lines[lines.length - 1] === '') lines.pop();
  else add(lines.length, 'file-shape', 'the file does not end with a line break');
  {
    let trailing = 0;
    while (lines.length && lines[lines.length - 1].trim() === '') {
      lines.pop();
      trailing++;
    }
    if (trailing > 1) add(lines.length + 2, 'blank-lines', `${trailing} blank lines at the end of the file; at most one`);
  }
  lines.forEach((l, k) => {
    if (l.includes('\t')) add(k + 1, 'whitespace', 'the line holds a tab');
    if (l !== '' && /\s$/.test(l)) add(k + 1, 'whitespace', 'the line ends with white space');
    else if (l === '' ? false : l.trim() === '') add(k + 1, 'whitespace', 'the line holds only white space');
  });
  const n = lines.length;
  const isBlank = (k) => k < n && lines[k].trim() === '';
  const isHeading = (k) => k < n && /^#{1,6}(\s|$)/.test(lines[k]);

  const result = { file, capability, delta: false, purpose: null, requirements: [], scenarios: [], findings };
  let i = 0;

  // --- the head of the file ---------------------------------------------------------------
  const firstH2 = lines.findIndex((l) => l.startsWith('## '));
  result.delta = firstH2 >= 0 && DELTA_HEADING.test(lines[firstH2]);
  if (result.delta) {
    // a delta spec of an OpenSpec change (2.1): an optional title, then the delta sections
    if (firstH2 > 0) {
      const head = lines.slice(0, firstH2);
      const ok = (head.length === 2 && /^# \S/.test(head[0]) && head[1] === '');
      if (!ok) add(1, 'file-shape', 'a delta spec starts with its `## ADDED Requirements` or `## MODIFIED Requirements` heading, or with one `# ` title and a blank line before it');
    }
    i = firstH2;
  } else {
    const idx = lines.indexOf('## Requirements');
    const m = n > 0 ? /^# (.+) Specification$/.exec(lines[0]) : null;
    if (!m) add(1, 'file-shape', 'the first line must be `# <capability> Specification`');
    else {
      if (capability !== null && m[1] !== capability) add(1, 'file-shape', `the title names the capability "${m[1]}", the file's folder is "${capability}"`);
      if (result.capability === null) result.capability = m[1];
    }
    if (idx < 0) {
      add(1, 'file-shape', 'the heading `## Requirements` is missing');
      const firstReq = lines.findIndex((l) => l.startsWith('### Requirement:'));
      i = firstReq < 0 ? n : firstReq;
    } else {
      const head = lines.slice(0, idx);
      const shapeOk = head.length >= 6 && head[1] === '' && head[2] === '## Purpose' && head[3] === '' && head[4].trim() !== '' && head[head.length - 1] === '' && head[head.length - 2].trim() !== '';
      if (!shapeOk) add(Math.min(3, n), 'file-shape', 'before `## Requirements` the file must hold exactly: the title, a blank line, `## Purpose`, a blank line, the purpose, a blank line');
      else {
        const purposeLines = head.slice(4, head.length - 1);
        purposeLines.forEach((l, k) => {
          if (/^#{1,6}(\s|$)/.test(l)) add(5 + k, 'file-shape', 'a heading inside the purpose');
          if (l.startsWith('```') || l.startsWith('~~~')) add(5 + k, 'code-block', 'a code block inside the purpose');
          if (l === '' && purposeLines[k - 1] === '') add(5 + k, 'blank-lines', 'two blank lines in a row');
        });
        result.purpose = countedText(purposeLines);
        if (result.purpose.length < 50) add(5, 'purpose', `the purpose has ${result.purpose.length} characters; at least 50 (2.1)`);
      }
      i = idx + 1;
      if (!isBlank(i) || !(lines[i + 1] ?? '').startsWith('### Requirement:')) add(idx + 1, 'file-shape', '`## Requirements` must be followed by one blank line and the first `### Requirement:` heading');
    }
  }

  // --- the body -----------------------------------------------------------------------------
  let requirement = null;
  let inRequirementsSection = !result.delta;
  let blanks = 0; // blank lines directly before line i
  let previous = 'start'; // what stands before the blank lines: start, section, text, scenario, other

  const expectOneBlank = (line, what) => {
    if (previous === 'section' || previous === 'start') return; // checked with the section heading
    if (blanks !== 1) add(line, 'blank-lines', `${blanks} blank lines before ${what}; exactly one (2.1, 2.3)`);
  };

  function parseRequirement() {
    const line = i + 1;
    const head = lines[i];
    expectOneBlank(line, 'the requirement heading');
    const m = /^### Requirement: ([A-Z]+-[0-9]+) (\S(?:.*\S)?)$/.exec(head);
    const name = head.slice('### Requirement:'.length).trim();
    requirement = { name, id: m ? m[1] : null, title: m ? m[2] : null, line, textLines: [], textLine: line + 1, scenarios: [] };
    const ctx = { requirement: name };
    if (!m) add(line, 'requirement-heading', 'the heading must be `### Requirement: <ID> <Title>`, the id as `[A-Z]+-[0-9]+`, with single spaces (2.2)', ctx);
    else if (m[2].endsWith('.')) add(line, 'requirement-heading', 'the title ends with a period; it is written without its final period (2.2)', ctx);
    if (!inRequirementsSection) add(line, 'file-shape', 'a requirement outside `## Requirements` (or, in a delta spec, outside `## ADDED Requirements` or `## MODIFIED Requirements`)', ctx);
    result.requirements.push(requirement);
    i++;
    if (isBlank(i)) add(i + 1, 'requirement-text', 'a blank line between the heading and the text; the text stands directly below the heading (2.2)', ctx);
    // the text: every line up to the next heading
    const start = i;
    let fence = null;
    while (i < n && (fence !== null || !isHeading(i))) {
      const l = lines[i];
      const f = /^(```|~~~)/.exec(l);
      if (f) {
        if (fence === null) {
          fence = f[1];
          add(i + 1, 'code-block', 'a code block inside `## Requirements` (2.1)', ctx);
        } else if (f[1] === fence) fence = null;
      }
      i++;
    }
    let textLines = lines.slice(start, i);
    let trailing = 0;
    while (textLines.length && textLines[textLines.length - 1].trim() === '') {
      textLines.pop();
      trailing++;
    }
    blanks = trailing;
    previous = 'text';
    requirement.textLine = start + 1;
    requirement.textLines = textLines;
    if (textLines.every((l) => l.trim() === '')) add(line, 'requirement-text', 'the requirement has no text (2.2)', ctx);
    textLines.forEach((l, k) => {
      const at = start + k + 1;
      if (l.trim() === '') {
        if (k > 0 && textLines[k - 1].trim() === '') add(at, 'blank-lines', 'two blank lines in a row', ctx);
        return;
      }
      if (/^\s*(?:[-*+]|\d+[.)])\s/.test(l)) {
        if (/^- (GIVEN|WHEN|THEN|AND)\b/i.test(l)) add(at, 'requirement-text', 'a step without a `#### Scenario:` heading above it', ctx);
        else add(at, 'requirement-text', 'a list in the requirement text; the text is plain lines (2.2)', ctx);
      } else if (/^\s*\*\*/.test(l) || /^\s*__/.test(l)) add(at, 'requirement-text', 'a bold label in the requirement text; the text is plain lines (2.2)', ctx);
      else if (/^@(android|ios|web)\b/.test(l)) add(at, 'requirement-text', 'a tag line without a `#### Scenario:` heading above it', ctx);
      else if (/^\s*\|/.test(l)) add(at, 'requirement-text', 'a table in the requirement text; the text is plain lines (2.2)', ctx);
      else if (/^\s*>/.test(l)) add(at, 'requirement-text', 'a quotation in the requirement text; the text is plain lines (2.2)', ctx);
      else if (/^(Background|Scenario Outline|Scenario|Examples|Feature|Rule):/.test(l.trim())) add(at, 'requirement-text', `\`${l.trim().split(':')[0]}:\` is not part of the format (2.1)`, ctx);
      if (hasHtml(l)) add(at, 'html', 'HTML inside `## Requirements` (2.1); write `<placeholders>` in backticks', ctx);
    });
  }

  function parseScenario() {
    const line = i + 1;
    const head = lines[i];
    expectOneBlank(line, 'the scenario heading');
    const m = /^#### Scenario: (\S(?:.*\S)?)$/.exec(head);
    const name = m ? m[1] : head.slice('#### Scenario:'.length).trim();
    const scenario = { name, line, requirement, tagLine: null, tagLineNumber: null, steps: [] };
    const ctx = { requirement: requirement ? requirement.name : undefined, scenario: name };
    if (!m) add(line, 'scenario-heading', 'the heading must be `#### Scenario: <Name>`, with one space after the colon and a name (2.3)', ctx);
    if (!requirement) add(line, 'file-shape', 'a scenario before the first requirement', ctx);
    else requirement.scenarios.push(scenario);
    result.scenarios.push(scenario);
    i++;
    if (i < n && lines[i].startsWith('@')) {
      scenario.tagLine = lines[i];
      scenario.tagLineNumber = i + 1;
      i++;
    } else {
      add(Math.min(i + 1, n), 'tag-line', 'the first line under the scenario heading must be the tag line (2.3)', ctx);
    }
    let step = null;
    for (;;) {
      while (i < n && lines[i].trim() !== '' && !isHeading(i)) {
        const l = lines[i];
        const at = i + 1;
        const sm = /^- (GIVEN|WHEN|THEN|AND) (.*)$/.exec(l);
        if (sm) {
          step = { keyword: sm[1], text: sm[2], line: at, table: [] };
          if (sm[2] !== sm[2].trim() || sm[2] === '') add(at, 'step-line', 'a step is `- `, the keyword, one space and the step text, without further white space (2.3)', ctx);
          scenario.steps.push(step);
        } else if (/^ {2}\|/.test(l) && step && scenario.steps[scenario.steps.length - 1] === step && !step.tableBroken) {
          const cells = splitTableRow(l.slice(2));
          if (!cells) add(at, 'data-table', 'a data table line starts and ends with `|` (2.3)', ctx);
          else if (isSeparatorRow(cells)) add(at, 'data-table', 'a data table has no separator row (2.3)', ctx);
          else {
            for (const c of cells) {
              if (/\\(?!\|)/.test(c)) add(at, 'data-table', 'a backslash in a cell that does not write `\\|`: the Gherkin copies would read it as an escape', ctx);
            }
            step.table.push({ line: at, raw: l.slice(2), cells: cells.map((c) => c.replace(/\\\|/g, '|')) });
          }
        } else {
          step = null;
          if (/^\s*\|/.test(l)) add(at, 'data-table', 'a data table line is indented by exactly two spaces and stands right below its step (2.3)', ctx);
          else if (/^\s*[-*+]\s*(given|when|then|and|but)\b/i.test(l)) add(at, 'step-keyword', 'a step is written `- GIVEN`, `- WHEN`, `- THEN` or `- AND`: the keyword in capitals, after `- ` at the start of the line (2.3)', ctx);
          else if (l.startsWith('@')) add(at, 'tag-line', 'a second tag line; a scenario has one, directly under its heading (2.3)', ctx);
          else if (l.startsWith('```') || l.startsWith('~~~')) add(at, 'code-block', 'a code block inside `## Requirements` (2.1)', ctx);
          else if (/^(Background|Scenario Outline|Scenario|Examples|Feature|Rule):/.test(l.trim())) add(at, 'step-line', `\`${l.trim().split(':')[0]}:\` is not part of the format (2.1)`, ctx);
          else add(at, 'step-line', 'not a step: a scenario holds its tag line, its steps and their data tables, and nothing else (2.3)', ctx);
        }
        i++;
      }
      // a blank line: the scenario ends here, unless more of it follows
      let j = i;
      while (j < n && lines[j].trim() === '') j++;
      if (j < n && j > i && !isHeading(j)) {
        add(i + 1, 'blank-lines', 'a blank line inside a scenario (2.3)', ctx);
        i = j;
        step = null;
        continue;
      }
      blanks = j - i;
      i = j;
      break;
    }
    previous = 'scenario';
    for (const s of scenario.steps) {
      if (hasHtml(s.text)) add(s.line, 'html', 'HTML inside `## Requirements` (2.1); write `<placeholders>` in backticks', ctx);
    }
  }

  while (i < n) {
    const l = lines[i];
    if (l.trim() === '') {
      blanks++;
      i++;
      continue;
    }
    if (l.startsWith('### Requirement:')) {
      parseRequirement();
      continue;
    }
    if (l.startsWith('#### Scenario:')) {
      parseScenario();
      continue;
    }
    if (result.delta && DELTA_HEADING.test(l)) {
      const kind = DELTA_HEADING.exec(l)[1];
      if (previous !== 'start' && blanks !== 1) add(i + 1, 'blank-lines', `${blanks} blank lines before the section heading; exactly one`);
      requirement = null;
      if (kind === 'ADDED' || kind === 'MODIFIED') {
        inRequirementsSection = true;
        if (!isBlank(i + 1) || !(lines[i + 2] ?? '').startsWith('### Requirement:')) add(i + 1, 'file-shape', `\`${l}\` must be followed by one blank line and a \`### Requirement:\` heading`);
        i++;
        previous = 'section';
        blanks = 0;
      } else {
        // REMOVED and RENAMED sections are OpenSpec's own; STEPS.md does not describe them: not read
        inRequirementsSection = false;
        i++;
        while (i < n && !lines[i].startsWith('## ')) i++;
        previous = 'other';
        blanks = 1;
      }
      continue;
    }
    if (isHeading(i)) {
      add(i + 1, 'heading', 'inside `## Requirements` the only headings are `### Requirement: …` and `#### Scenario: …` (2.1)');
      // what stands under such a heading is not read
      while (i + 1 < n && lines[i + 1].trim() !== '' && !isHeading(i + 1)) i++;
    } else if (l.startsWith('```') || l.startsWith('~~~')) {
      add(i + 1, 'code-block', 'a code block inside `## Requirements` (2.1)');
      const fence = l.slice(0, 3);
      i++;
      while (i < n && !lines[i].startsWith(fence)) i++;
    } else {
      add(i + 1, 'file-shape', 'text outside a requirement and a scenario');
    }
    previous = 'other';
    blanks = 0;
    i++;
  }
  if (result.requirements.length === 0 && (inRequirementsSection || !result.delta)) add(Math.max(1, n), 'file-shape', 'the file has no requirement');
  return result;
}

export { KEYWORDS };
