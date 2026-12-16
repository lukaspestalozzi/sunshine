#!/usr/bin/env node
// A fake `adb` for the tests of emulator-run.mjs and emulator.sh: it plays recorded outputs. With
// FAKE_TOOL set it stands for another tool of the SDK (sdkmanager, avdmanager, emulator), whose
// name then comes first in what the rules match and in the log.
// FAKE_ADB_PLAN names a JSON file of rules, tried in order against the arguments joined by spaces:
//   { "match": "<regular expression>", "stdout": "...", "stdoutFile": "<file>", "stderr": "...",
//     "code": 0, "sleepMs": 0, "pullFiles": { "<name>": "<content>" }, "once": false,
//     "writeFiles": { "<absolute path>": "<content>" }, "killPidFile": "<file>" }
// The first rule that matches answers (a `once` rule only the first time); none answers with
// nothing and exit code 0. `pull <remote> <local>` with pullFiles writes them to
// <local>/<basename of remote>/; writeFiles writes files anywhere; killPidFile ends the process
// whose id the file holds. Every call is appended to FAKE_ADB_LOG as a JSON line.

import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const args = process.env.FAKE_TOOL ? [process.env.FAKE_TOOL, ...process.argv.slice(2)] : process.argv.slice(2);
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
  for (const [file, content] of Object.entries(rule.writeFiles ?? {})) {
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, content);
  }
  if (rule.killPidFile && existsSync(rule.killPidFile)) {
    try {
      process.kill(Number(readFileSync(rule.killPidFile, 'utf8').trim()), 'SIGTERM');
    } catch {
      // Ended already.
    }
  }
  if (rule.stdoutFile) process.stdout.write(readFileSync(rule.stdoutFile));
  if (rule.stdout) process.stdout.write(rule.stdout);
  if (rule.stderr) process.stderr.write(rule.stderr);
  return rule.code ?? 0;
};

// The answer comes at once; a rule with sleepMs then keeps the process running (a slow
// instrumentation, an emulator) until it ends by itself or is killed.
const code = finish();
if (rule?.sleepMs) setTimeout(() => process.exit(code), rule.sleepMs);
else process.exitCode = code;
