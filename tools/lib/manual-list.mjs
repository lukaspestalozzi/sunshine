// The list of manual checks in `docs/manual-checks.md` (TEST-8): how the list is written from the
// specs and how it is found in the document. Trust-critical (PROJ-3): the writer
// (tools/write-manual-checks.mjs) and the check (tools/manual-checks-check.mjs) share it.
//
// The list is the part of the document between the two marker lines below; the text around it is
// written by hand. It is one table, a row per manual check in the order of the capability files
// and of each file: the capability, the requirement it covers, its name, its platforms and its
// steps.

import { allScenarios } from './specs.mjs';

export const DOC = 'docs/manual-checks.md';
export const BEGIN =
  '<!-- BEGIN manual checks: written by `node tools/write-manual-checks.mjs --write`; do not edit by hand -->';
export const END = '<!-- END manual checks -->';
export const HEADER = ['Capability', 'Requirement', 'Manual check', 'Platforms', 'Steps'];

/**
 * Text for a table cell: `|` escaped, and `<` and `>` outside code spans written as HTML entities
 * so that a placeholder such as <version> stays visible on GitHub.
 */
export function cellText(text) {
  return text
    .split('`')
    .map((part, i) => (i % 2 === 0 ? part.replace(/</g, '&lt;').replace(/>/g, '&gt;') : part))
    .join('`')
    .replace(/\|/g, '\\|');
}

/** The rows of the list, as arrays of cell texts. */
export function manualCheckRows(capabilities) {
  return allScenarios(capabilities)
    .filter((s) => s.manual)
    .map((s) => [
      cellText(s.capability),
      cellText(s.requirement),
      cellText(s.name),
      cellText(s.tags.map((t) => `\`${t}\``).join(' ')),
      s.steps.map((step) => cellText(`${step.keyword} ${step.text}`)).join('<br>'),
    ]);
}

/** The lines of the list between the markers. */
export function renderList(capabilities) {
  const rows = manualCheckRows(capabilities);
  if (rows.length === 0) return ['', 'No manual checks: the specs in `openspec/specs/` hold none yet.', ''];
  const line = (cells) => `| ${cells.join(' | ')} |`;
  return ['', line(HEADER), line(HEADER.map(() => '---')), ...rows.map(line), ''];
}

/** The cells of a row of the list, as written (escapes kept). */
export function rowCells(line) {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split(/(?<!\\)\|/)
    .map((c) => c.trim());
}

/** Finds the list in the document: { before, list, after } as arrays of lines; throws without markers. */
export function splitDocument(text) {
  const lines = text.split('\n');
  const begin = lines.filter((l) => l.trim() === BEGIN).length;
  const end = lines.filter((l) => l.trim() === END).length;
  const b = lines.findIndex((l) => l.trim() === BEGIN);
  const e = lines.findIndex((l) => l.trim() === END);
  if (begin !== 1 || end !== 1 || e < b) {
    throw new Error(`${DOC} needs the marker lines, once each and in this order:\n  ${BEGIN}\n  ${END}`);
  }
  return { before: lines.slice(0, b + 1), list: lines.slice(b + 1, e), after: lines.slice(e) };
}
