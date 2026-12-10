#!/usr/bin/env node
// Merges the parts of the scenario report (TEST-7, tools/report-format.md) into
// web/test-results/scenarios-report.json. Trust-critical (PROJ-3).
//
// Each Playwright run (a project, a shard) writes one part to web/test-results/scenarios/ with the
// run id it belongs to (SUNSHINE_RUN_ID, or a fresh id per run when that is unset). The report holds
// the entries of every part of one run id, part by part in the order the parts were written; parts
// of other runs are never mixed in, so a stale part cannot pass a scenario that this run did not run.
// Nothing is dropped or deduplicated: an entry twice stays twice, and the report check fails on it.
//
// Usage: node test/bdd/support/merge-reports.mjs [--run-id <id>] [<parts dir>] [<report file>]
//        (defaults: the run id of the newest part; test-results/scenarios; test-results/scenarios-report.json)
// Exit status: 0 written, 2 could not run.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const WEB = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
export const PARTS_DIR = join(WEB, 'test-results/scenarios');
export const REPORT_FILE = join(WEB, 'test-results/scenarios-report.json');

/** Reads every part in `dir`: { runId, projects, shard, writtenAt, entries }. */
export function readParts(dir = PARTS_DIR) {
  let names = [];
  try {
    names = readdirSync(dir).filter((n) => n.endsWith('.json'));
  } catch {
    return [];
  }
  return names.map((n) => ({ file: join(dir, n), ...JSON.parse(readFileSync(join(dir, n), 'utf8')) }));
}

/** Writes the report of the run `runId` (default: the newest part's) and returns what it merged. */
export function mergeParts({ dir = PARTS_DIR, out = REPORT_FILE, runId } = {}) {
  const parts = readParts(dir).sort((a, b) => (a.writtenAt < b.writtenAt ? -1 : a.writtenAt > b.writtenAt ? 1 : 0));
  if (parts.length === 0) throw new Error(`no report parts in ${dir}`);
  const id = runId ?? parts[parts.length - 1].runId;
  const mine = parts.filter((p) => p.runId === id);
  if (mine.length === 0) throw new Error(`no report part of the run ${id} in ${dir}`);
  const report = { platform: 'web', suite: 'scenarios', entries: mine.flatMap((p) => p.entries) };
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, `${JSON.stringify(report, null, 2)}\n`);
  return { runId: id, parts: mine.map((p) => `${p.projects.join('+')} ${p.shard} (${p.entries.length} entries)`), out };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const args = process.argv.slice(2);
  let runId;
  const i = args.indexOf('--run-id');
  if (i >= 0) {
    runId = args[i + 1];
    args.splice(i, 2);
  }
  try {
    const r = mergeParts({
      dir: args[0] ? resolve(args[0]) : PARTS_DIR,
      out: args[1] ? resolve(args[1]) : REPORT_FILE,
      runId,
    });
    console.log(`merge-reports: run ${r.runId}: ${r.parts.join('; ')} -> ${r.out}`);
  } catch (e) {
    console.error(`merge-reports: ${e.message}`);
    process.exit(2);
  }
}
