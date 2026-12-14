// Small helpers for the Markdown that STEPS.md, SPEC.md and the capability specs use.
// Trust-critical (QA-8): every other module of tools/spec reads tables through these.

/**
 * Splits one table line into its trimmed cells. `\|` stays in the cell as written.
 * Returns null when the line does not start and end with an unescaped `|`.
 */
export function splitTableRow(line) {
  const t = line.trim();
  if (t.length < 2 || !t.startsWith('|')) return null;
  const cells = [];
  let cur = '';
  let closed = false;
  for (let i = 1; i < t.length; i++) {
    const c = t[i];
    closed = false;
    if (c === '\\' && t[i + 1] === '|') {
      cur += '\\|';
      i++;
      continue;
    }
    if (c === '|') {
      cells.push(cur.trim());
      cur = '';
      closed = true;
      continue;
    }
    cur += c;
  }
  if (!closed) return null;
  return cells;
}

/** True for a separator row such as `| --- | --- |`. */
export function isSeparatorRow(cells) {
  return cells.length > 0 && cells.every((c) => /^:?-{3,}:?$/.test(c));
}

/** The contents of the single-backtick code spans of a text, in order. */
export function codeSpans(text) {
  return [...text.matchAll(/`([^`]+)`/g)].map((m) => m[1]);
}

/** The content of a cell that is exactly one code span, else null. */
export function soleCodeSpan(cell) {
  const m = /^`([^`]+)`$/.exec(cell);
  return m ? m[1] : null;
}

/**
 * The code spans of a text that stand outside parentheses, each with the parenthesised remark
 * that directly follows it (or null). Parentheses inside code spans do not count.
 */
export function spansWithRemarks(text) {
  const out = [];
  let i = 0;
  let depth = 0;
  while (i < text.length) {
    const c = text[i];
    if (c === '`') {
      const end = text.indexOf('`', i + 1);
      if (end < 0) break;
      if (depth === 0) {
        const value = text.slice(i + 1, end);
        let j = end + 1;
        while (text[j] === ' ') j++;
        let remark = null;
        if (text[j] === '(') {
          const close = matchingParen(text, j);
          if (close > 0) remark = text.slice(j + 1, close);
        }
        out.push({ value, remark });
      }
      i = end + 1;
      continue;
    }
    if (c === '(') depth++;
    else if (c === ')') depth = Math.max(0, depth - 1);
    i++;
  }
  return out;
}

function matchingParen(text, open) {
  let depth = 0;
  for (let i = open; i < text.length; i++) {
    const c = text[i];
    if (c === '`') {
      const end = text.indexOf('`', i + 1);
      if (end < 0) return -1;
      i = end;
      continue;
    }
    if (c === '(') depth++;
    else if (c === ')') {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

/**
 * Reads the Markdown table that starts at lines[start] (its header row).
 * Returns { header, rows: [{ line, cells }], end } where `line` is 1-based and `end` is the index
 * of the first line after the table. Throws on a row whose cell count differs from the header's.
 */
export function readTable(lines, start, where) {
  const header = splitTableRow(lines[start]);
  if (!header) throw new Error(`${where}:${start + 1}: not a table row: ${lines[start]}`);
  const sep = lines[start + 1] === undefined ? null : splitTableRow(lines[start + 1]);
  if (!sep || !isSeparatorRow(sep) || sep.length !== header.length) {
    throw new Error(`${where}:${start + 2}: the table's separator row is missing or has another width`);
  }
  const rows = [];
  let i = start + 2;
  for (; i < lines.length && lines[i].trim().startsWith('|'); i++) {
    const cells = splitTableRow(lines[i]);
    if (!cells) throw new Error(`${where}:${i + 1}: table row does not end with "|"`);
    if (cells.length !== header.length) {
      throw new Error(`${where}:${i + 1}: table row has ${cells.length} cells, its header has ${header.length}`);
    }
    rows.push({ line: i + 1, cells });
  }
  return { header, rows, end: i };
}
