#!/usr/bin/env node
// The report check of TEST-7: compares a platform's test report with the platform's scenarios in
// the feature files (openspec/features/, generated from openspec/specs/) and its cases in
// spec/cases/ and spec/extra-cases/. It fails on any entry that is missing, extra, duplicated,
// skipped, pending or marked as expected to fail. A failed entry is a test failure, which the
// test run itself reports red; this check lists failed entries without failing on them, so that a
// conflict with the spec (PROJ-2) leaves only the tests red.
//
//   node scripts/check-report.mjs <platform> <report.json>
//
// The report is JSON: { "platform": "web", "entries": [ { "kind": "scenario" | "case",
//   "id": "<capability>: <scenario name>" | "<case name>", "status": "passed" | "failed" |
//   "skipped" | "pending" | "expected-to-fail", "message"?: "..." } ] }
// Trust-critical (PROJ-3).

import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, readCases, casePlatforms, PLATFORMS } from './lib/specs.mjs';
import { AstBuilder, GherkinClassicTokenMatcher, Parser } from '@cucumber/gherkin';
import { IdGenerator } from '@cucumber/messages';

const [platform, reportPath] = process.argv.slice(2);
if (!PLATFORMS.includes(platform) || !reportPath) {
  console.error('usage: node scripts/check-report.mjs <android|ios|web> <report.json>');
  process.exit(2);
}

/** The platform's scenarios, read from the feature files themselves. */
function featureScenarios() {
  const dir = join(ROOT, 'openspec/features');
  const out = new Set();
  if (!existsSync(dir)) return out;
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.feature')).sort()) {
    const parser = new Parser(new AstBuilder(IdGenerator.uuid()), new GherkinClassicTokenMatcher());
    const doc = parser.parse(readFileSync(join(dir, file), 'utf8'));
    const feature = doc.feature;
    for (const child of feature.children) {
      const sc = child.scenario;
      if (!sc) continue;
      if (sc.tags.some((t) => t.name === '@' + platform)) out.add(`${feature.name}: ${sc.name}`);
    }
  }
  return out;
}

const expected = new Map();
for (const id of featureScenarios()) expected.set(`scenario\t${id}`, id);
for (const c of readCases()) if (casePlatforms(c).includes(platform)) expected.set(`case\t${c.name}`, c.name);

const report = JSON.parse(readFileSync(reportPath, 'utf8'));
const problems = [];
if (report.platform !== platform) problems.push(`report is for platform "${report.platform}", not "${platform}"`);
const seen = new Map();
const failed = [];
const counts = {};
for (const e of report.entries || []) {
  const key = `${e.kind}\t${e.id}`;
  counts[e.status] = (counts[e.status] || 0) + 1;
  if (seen.has(key)) problems.push(`duplicate: ${e.kind} ${e.id}`);
  seen.set(key, e);
  if (!expected.has(key)) problems.push(`extra: ${e.kind} ${e.id}`);
  else if (e.status === 'failed') failed.push(`failed: ${e.kind} ${e.id}`);
  else if (e.status !== 'passed') problems.push(`${e.status}: ${e.kind} ${e.id}`);
}
for (const [key] of expected) {
  if (!seen.has(key)) problems.push(`missing: ${key.replace('\t', ' ')}`);
}

if (failed.length) console.log(failed.join('\n'));
const summary = Object.entries(counts).map(([s, n]) => `${n} ${s}`).join(', ');
if (problems.length) {
  console.error(problems.join('\n'));
  console.error(`[FAIL] report check (${platform}): ${problems.length} problems; expected ${expected.size} entries; report: ${summary || 'empty'}`);
  process.exit(1);
}
console.log(`[PASS] report check (${platform}): all ${expected.size} scenarios and cases ran (${summary})`);
