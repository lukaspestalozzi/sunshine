// Markdown that the checks write for a pull request or a CI job summary. Trust-critical (QA-8).
//
// Everything that comes from the repository (paths, scenario names, tags) is written as code:
// GitHub notifies the account of a bare `@name` (STEPS.md 2.7), and a name may hold characters
// that Markdown reads.

/** A text as an inline code span, whatever backticks it holds; `|` escaped for a table cell. */
export function code(text) {
  const s = String(text).replace(/[\r\n]+/g, ' ');
  let fence = '`';
  while (s.includes(fence)) fence += '`';
  const pad = s.startsWith('`') || s.endsWith('`') || s.trim() === '' ? ' ' : '';
  return `${fence}${pad}${s.replace(/\|/g, '\\|')}${pad}${fence}`;
}

/** A table: header cells, then rows of cells that are already Markdown. */
export function table(header, rows) {
  return [`| ${header.join(' | ')} |`, `| ${header.map(() => '---').join(' | ')} |`, ...rows.map((r) => `| ${r.join(' | ')} |`)];
}
