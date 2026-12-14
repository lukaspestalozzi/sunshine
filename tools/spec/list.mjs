#!/usr/bin/env node
// Lists every scenario of openspec/specs/ as JSON, for the report check and the platforms' runners
// (DX-2: one scenario, all scenarios of one rule id). Trust-critical (QA-8).
//
//   node tools/spec/list.mjs [--platform <android|ios|web>] [--rule <ID>] [--kind <behaviour|case|manual>]
//                            [--capability <name>] [--name <scenario name>] [--root <repository>]
//
// Prints a JSON array. Exit codes: 0 listed, 1 the specs have lint findings (nothing is listed),
// 2 the command could not run.

import { parseArgs, run, UsageError } from './lib/cli.mjs';
import { listing } from './lib/generate-core.mjs';
import { formatFinding } from './lib/lint-core.mjs';
import { PLATFORMS } from './lib/steps-doc.mjs';
import { lintRepository } from './lint.mjs';

const KINDS = ['behaviour', 'case', 'manual'];

/** The listing, filtered. filter: { platform, rule, kind, capability, name }. */
export function list(root, filter = {}) {
  if (filter.platform && !PLATFORMS.includes(filter.platform)) throw new UsageError(`--platform must be one of ${PLATFORMS.join(', ')}`);
  if (filter.kind && !KINDS.includes(filter.kind)) throw new UsageError(`--kind must be one of ${KINDS.join(', ')}`);
  if (filter.rule && !/^[A-Z]+-[0-9]+$/.test(filter.rule)) throw new UsageError('--rule takes a rule id such as TERR-5');
  const { specs, findings } = lintRepository(root);
  if (findings.length) return { findings, scenarios: [] };
  const scenarios = listing(specs).filter((s) =>
    (!filter.platform || s.platforms.includes(filter.platform)) &&
    (!filter.rule || s.ruleId === filter.rule) &&
    (!filter.kind || s.kind === filter.kind) &&
    (!filter.capability || s.capability === filter.capability) &&
    (!filter.name || s.name === filter.name));
  return { findings, scenarios };
}

async function main(argv) {
  const args = parseArgs(argv, { values: ['platform', 'rule', 'kind', 'capability', 'name'] });
  const { findings, scenarios } = list(args.root, args);
  if (findings.length) {
    for (const f of findings) console.error(formatFinding(f));
    console.error(`list: nothing listed: the specs have ${findings.length} lint finding${findings.length === 1 ? '' : 's'}`);
    return 1;
  }
  process.stdout.write(`${JSON.stringify(scenarios, null, 2)}\n`);
  return 0;
}

run(main, import.meta.url);
