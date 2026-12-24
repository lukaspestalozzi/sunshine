#!/usr/bin/env node
// The plan of a CI run (DX-4): which platforms' full jobs the run holds, which tier the Android
// emulator runs, and whether the emulator's self-test runs. Trust-critical (QA-8): a path that
// this file sorts wrongly is a test that a pull request does not run.
//
//   node tools/checks/ci-plan.mjs --event <name> --ref <ref> [--base <ref>] [--root <repository>]
//
// It prints the outputs of the job `plan` of .github/workflows/ci.yml, one `name=value` a line:
//   web, android, ios          true when the platform's full jobs run
//   tier                       pull-request, main, or none when the run holds no full job
//   android-device-selftest    true when the self-test of the harness runs on the emulator
//
// A push to `main` runs everything, whatever it changes. A pull request (--base is required: the
// base branch as the remote has it) runs the platforms that it touches. It is read as the lock
// reads it: the files that differ between HEAD and its merge base with the base (with each of
// them, if there are several), without rename detection, so a moved file counts in both places.
// Every changed file is sorted by the first row that holds it:
//
//   web/, android/, ios/                                        that platform
//   docs/, openspec/changes/, .claude/, .agents/, and in the
//   root the files *.md, LICENSE and NOTICE                     nothing
//   every other path                                            every platform
//
// So the spec, the test data, the cases, the scenarios, STEPS.md, the shared tools and scripts,
// the workflows and the pinned root tools touch every platform, and so does a path that nobody
// thought of: the table can only err towards more tests. What touches nothing is still checked by
// the fast jobs, which every run holds.
//
// The emulator's self-test tests the harness on the device, not the app. In a pull request it runs
// when a changed file touches every platform, or lies in android/ outside the app's own sources:
// android/core/src/, android/applib/src/ and android/app/src/main/, without the parts of the
// harness among them (the seam, the hook, and :app's Kotlin; docs/trust-critical-files.md). The
// self-test on the JVM runs with every Android run.
//
// Any other run (a push to another branch, a run by hand) holds no full job: every output is
// false, as the full jobs' own condition says.
//
// Exit codes: 0 printed; 2 the command could not run (usage, an unknown base, no merge base).
// Nothing is printed to stdout then, so a job that reads the outputs fails.

import { parseArgs, run, UsageError } from '../spec/lib/cli.mjs';
import { compareTrees, GitError, mergeBases, treeFiles } from './lib/git.mjs';

export const PLATFORMS = ['web', 'android', 'ios'];
const NOTHING = ['docs/', 'openspec/changes/', '.claude/', '.agents/'];
const ROOT_NOTHING = /^(?:[^/]+\.md|LICENSE|NOTICE)$/;
const APP_OWN = ['android/core/src/', 'android/applib/src/', 'android/app/src/main/'];
const HARNESS_AMONG_THEM = ['android/applib/src/main/kotlin/sunshine/app/platform/', 'android/applib/src/main/kotlin/sunshine/app/testhook/', 'android/app/src/main/kotlin/'];

const under = (file, folders) => folders.some((folder) => file.startsWith(folder));

/** What a changed file touches: a platform's name, `none` or `all`. */
export function touches(file) {
  for (const platform of PLATFORMS) if (file.startsWith(`${platform}/`)) return platform;
  if (under(file, NOTHING) || ROOT_NOTHING.test(file)) return 'none';
  return 'all';
}

/** True when a changed file asks for the self-test of the harness on the emulator. */
export function asksForDeviceSelftest(file) {
  const touched = touches(file);
  if (touched === 'all') return true;
  if (touched !== 'android') return false;
  return !under(file, APP_OWN) || under(file, HARNESS_AMONG_THEM);
}

/** The outputs of a run. event, ref: as GitHub names them; paths: the files a pull request changes. */
export function planOf({ event, ref, paths = [] }) {
  const out = (on, tier, selftest) => ({ web: on.has('web'), android: on.has('android'), ios: on.has('ios'), tier, 'android-device-selftest': selftest });
  if (event === 'push' && ref === 'refs/heads/main') return out(new Set(PLATFORMS), 'main', true);
  if (event !== 'pull_request') return out(new Set(), 'none', false);
  const on = new Set();
  for (const file of paths) {
    const touched = touches(file);
    if (touched === 'all') for (const platform of PLATFORMS) on.add(platform);
    else if (touched !== 'none') on.add(touched);
  }
  return out(on, 'pull-request', paths.some(asksForDeviceSelftest));
}

/** The files that HEAD changes against its merge bases with the base, sorted. */
export function changedFiles(root, baseRef) {
  const { head, mergeBases: bases } = mergeBases(root, baseRef);
  const after = treeFiles(root, head);
  const files = new Set();
  for (const base of bases) for (const { file } of compareTrees(treeFiles(root, base), after)) files.add(file);
  return [...files].sort();
}

/** Why the plan is what it is, for the job's log: the first file of each platform, or of all. */
function reason(paths) {
  const first = (touched) => paths.find((file) => touches(file) === touched);
  const parts = [];
  if (first('all') !== undefined) parts.push(`every platform: ${first('all')}`);
  else for (const platform of PLATFORMS) if (first(platform) !== undefined) parts.push(`${platform}: ${first(platform)}`);
  const selftest = paths.find(asksForDeviceSelftest);
  if (selftest !== undefined) parts.push(`the emulator's self-test: ${selftest}`);
  return `ci-plan: ${paths.length} changed file${paths.length === 1 ? '' : 's'}${parts.length ? `; ${parts.join('; ')}` : ''}`;
}

async function main(argv) {
  const args = parseArgs(argv, { values: ['event', 'ref', 'base'] });
  if (!args.event) throw new UsageError('--event <name> is required: the event that started the run');
  if (!args.ref) throw new UsageError('--ref <ref> is required: the ref of the run');
  let paths = [];
  if (args.event === 'pull_request') {
    if (!args.base) throw new UsageError('--base <ref> is required for a pull request');
    try {
      paths = changedFiles(args.root, args.base);
    } catch (e) {
      if (!(e instanceof GitError)) throw e;
      console.error(`ci-plan: ${e.message}`);
      return 2;
    }
    console.error(reason(paths));
  }
  const plan = planOf({ event: args.event, ref: args.ref, paths });
  process.stdout.write(Object.entries(plan).map(([name, value]) => `${name}=${value}\n`).join(''));
  return 0;
}

await run(main, import.meta.url);
