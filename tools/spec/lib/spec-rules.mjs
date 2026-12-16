// Reads the rules of spec/SPEC.md (`**ID Title.**`) with their sections, and the `rules` field of
// the cases. Trust-critical (QA-8).

import { readFileSync } from 'node:fs';

/**
 * The rules of the spec: [{ id, title, section, subsection, line, needsRequirement }].
 * QA-1: every rule of sections 1 to 6, apart from those of 4.2, needs a requirement; the rules of
 * section 0, of 4.2 and of section 7 get none (STEPS.md 7.1).
 * Throws when a line that starts in bold cannot be read as a rule.
 */
export function parseRules(text, where = 'spec/SPEC.md') {
  const rules = [];
  const problems = [];
  let section = null;
  let subsection = null;
  let fenced = false;
  text.split('\n').forEach((line, k) => {
    if (line.startsWith('```')) fenced = !fenced;
    if (fenced) return;
    let m = /^## (\d+) /.exec(line);
    if (m) {
      section = m[1];
      subsection = null;
      return;
    }
    m = /^### (\d+\.\d+) /.exec(line);
    if (m) {
      subsection = m[1];
      return;
    }
    if (!line.startsWith('**')) return;
    m = /^\*\*([A-Z]+-[0-9]+) (\S(?:.*?\S)?)\.\*\*(?: |$)/.exec(line);
    if (!m) {
      problems.push(`${where}:${k + 1}: a line starts in bold but is not a rule \`**ID Title.**\`: ${line.slice(0, 60)}`);
      return;
    }
    if (section === null) problems.push(`${where}:${k + 1}: the rule ${m[1]} stands before the first section`);
    if (rules.some((r) => r.id === m[1])) problems.push(`${where}:${k + 1}: the rule id ${m[1]} is used twice`);
    const needsRequirement = section !== null && +section >= 1 && +section <= 6 && subsection !== '4.2';
    rules.push({ id: m[1], title: m[2], section, subsection, line: k + 1, needsRequirement });
  });
  if (rules.length === 0) problems.push(`${where}: no rule found`);
  if (problems.length) throw new Error(problems.join('\n'));
  return rules;
}

/** The `rules` field of a case.toml: an array of strings. Throws when it cannot be read. */
export function caseRules(file) {
  const text = readFileSync(file, 'utf8');
  const m = /^rules\s*=\s*\[([^\]]*)\]\s*(?:#.*)?$/m.exec(text);
  if (!m) throw new Error(`${file}: no field \`rules = [ … ]\``);
  const inner = m[1].trim();
  if (inner === '') return [];
  const items = inner.replace(/,\s*$/, '').split(',').map((s) => s.trim());
  const out = [];
  for (const item of items) {
    const s = /^"([A-Z]+-[0-9]+)"$/.exec(item);
    if (!s) throw new Error(`${file}: cannot read the entry ${item} of \`rules\``);
    out.push(s[1]);
  }
  return out;
}
