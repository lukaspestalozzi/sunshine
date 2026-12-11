#!/usr/bin/env node
// The check of the list of manual checks (TEST-8). Trust-critical (PROJ-3).
//
// `docs/manual-checks.md` lists every manual check (a scenario whose name starts with
// `Manual check:`) with the requirement it covers, in the table between its marker lines
// (tools/lib/manual-list.mjs). The check fails when a manual check of `openspec/specs/` is missing
// from the list, when the list holds one that the specs do not, when a row names another
// requirement, and when the list differs in any other way from what tools/write-manual-checks.mjs
// writes (platforms, steps, order, layout). The fix is always the same: run
// `node tools/write-manual-checks.mjs --write` and commit the document.
//
// Usage: node tools/manual-checks-check.mjs [--root <repository root>]
// Exit status: 0 pass, 1 fail, 2 could not run.

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { DOC, HEADER, manualCheckRows, renderList, rowCells, splitDocument } from './lib/manual-list.mjs';
import { readCapabilities } from './lib/specs.mjs';

/** Compares the document's list with the specs. Returns [message]; [] when they match. */
export function manualChecksCheck(root) {
  const path = join(root, DOC);
  if (!existsSync(path)) return [`${DOC} does not exist`];
  let list;
  try {
    ({ list } = splitDocument(readFileSync(path, 'utf8')));
  } catch (e) {
    return [e.message];
  }
  const capabilities = readCapabilities(root);
  const key = (cells) => `${cells[0]} / ${cells[2]}`; // capability and name
  const expected = new Map(manualCheckRows(capabilities).map((cells) => [key(cells), cells]));
  const listed = new Map();
  const problems = [];
  for (const line of list.filter((l) => l.trim().startsWith('|'))) {
    const cells = rowCells(line);
    if (cells.join('|') === HEADER.join('|') || cells.every((c) => /^-+$/.test(c))) continue;
    if (cells.length !== HEADER.length) {
      problems.push(`a row without the ${HEADER.length} columns ${HEADER.join(', ')}: ${line}`);
      continue;
    }
    if (listed.has(key(cells))) problems.push(`listed twice: ${key(cells)}`);
    listed.set(key(cells), cells);
  }
  for (const [k, cells] of expected) {
    const row = listed.get(k);
    if (!row) problems.push(`missing: ${k} (requirement ${cells[1]})`);
    else if (row[1] !== cells[1]) problems.push(`wrong requirement: ${k} covers ${cells[1]}, the list says ${row[1]}`);
    else if (row.join('|') !== cells.join('|')) problems.push(`out of date (platforms or steps): ${k}`);
  }
  for (const k of listed.keys())
    if (!expected.has(k)) problems.push(`extra: ${k} is no manual check of openspec/specs/`);
  if (problems.length === 0 && list.join('\n') !== renderList(capabilities).join('\n')) {
    problems.push('the list is not as tools/write-manual-checks.mjs writes it (order or layout)');
  }
  return problems;
}

function main(argv) {
  const args = [...argv];
  let root = '.';
  const r = args.indexOf('--root');
  if (r >= 0) [, root] = args.splice(r, 2);
  if (root === undefined || args.length > 0) {
    console.error('usage: node tools/manual-checks-check.mjs [--root <repository root>]');
    return 2;
  }
  let problems;
  try {
    problems = manualChecksCheck(root);
  } catch (e) {
    console.error(`manual-checks-check: cannot run: ${e.message}`);
    return 2;
  }
  console.log(`manual-checks-check (TEST-8): ${DOC} against the manual checks of openspec/specs/`);
  for (const p of problems) console.log(`  ${p}`);
  if (problems.length === 0) {
    console.log('manual-checks-check: PASS, the list matches the specs');
    return 0;
  }
  console.log(
    `manual-checks-check: FAIL, ${problems.length} problem(s); run: node tools/write-manual-checks.mjs --write`,
  );
  return 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) process.exitCode = main(process.argv.slice(2));
