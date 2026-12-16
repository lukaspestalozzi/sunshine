#!/usr/bin/env node
// A fake `adb` for the tests of emulator-run.mjs and emulator.sh: it plays recorded outputs.
// FAKE_ADB_PLAN names a JSON file of rules, tried in order against the arguments joined by spaces:
//   { "match": "<regular expression>", "stdout": "...", "stdoutFile": "<file>", "stderr": "...",
//     "code": 0, "sleepMs": 0, "pullFiles": { "<name>": "<content>" }, "once": false }
// The first rule that matches answers (a `once` rule only the first time); none answers with
// nothing and exit code 0. `pull <remote> <local>` with pullFiles writes them to
// <local>/<basename of remote>/. Every call is appended to FAKE_ADB_LOG as a JSON line.

import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const joined = args.join(' ');
if (process.env.FAKE_ADB_LOG) appendFileSync(process.env.FAKE_ADB_LOG, `${JSON.stringify(args)}\n`);
const planFile = process.env.FAKE_ADB_PLAN;
const rules = planFile && existsSync(planFile) ? JSON.parse(readFileSync(planFile, 'utf8')) : [];
const usedFile = planFile ? `${planFile}.used` : null;
const used = usedFile && existsSync(usedFile) ? JSON.parse(readFileSync(usedFile, 'utf8')) : [];

let rule = null;
for (const [i, r] of rules.entries()) {
  if (r.once && used.includes(i)) continue;
  if (new RegExp(r.match).test(joined)) {
    rule = r;
    if (r.once) writeFileSync(usedFile, JSON.stringify([...used, i]));
    break;
  }
}

const finish = () => {
  if (!rule) return 0;
  if (rule.pullFiles && args[0] === 'pull') {
    const dir = path.join(args[2], path.basename(args[1]));
    for (const [name, content] of Object.entries(rule.pullFiles)) {
      mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
      writeFileSync(path.join(dir, name), content);
    }
  }
  if (rule.stdoutFile) process.stdout.write(readFileSync(rule.stdoutFile));
  if (rule.stdout) process.stdout.write(rule.stdout);
  if (rule.stderr) process.stderr.write(rule.stderr);
  return rule.code ?? 0;
};

if (rule?.sleepMs) setTimeout(() => process.exit(finish()), rule.sleepMs);
else process.exitCode = finish();
