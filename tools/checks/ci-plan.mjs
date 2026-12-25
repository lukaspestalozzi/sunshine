#!/usr/bin/env node
// The plan of a CI run (DX-4): which platforms' full jobs the run holds, and whether the
// harness's self-test runs on the emulator and on the simulator. Trust-critical (QA-8): a path that
// this file sorts wrongly is a test that a pull request does not run.
//
//   node tools/checks/ci-plan.mjs --event <name> --ref <ref> [--base <ref>] [--root <repository>]
//
// It prints the outputs of the job `plan` of .github/workflows/ci.yml, one `name=value` a line:
//   web, android, ios          true when the platform's full jobs run
//   android-device-selftest    true when the self-test of the harness runs on the emulator
//   ios-device-selftest        true when it runs on the simulator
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
// The self-test on a device tests the harness there, not the app. In a pull request it runs when a
// changed file touches every platform, or lies in the platform's folder outside the app's own
// sources (docs/trust-critical-files.md):
//
//   android/   core/src/, applib/src/ and app/src/main/, without the parts of the harness among them
//              (the seam, the hook, and :app's Kotlin)
//   ios/       App/, and in Sources/ SunshineCore, SunshineData, SunshineEngine, SunshineState,
//              SunshinePresentation and SunshineApp, with their unit tests. Not ios/Apple/: the
//              simulator's self-test also runs its XCTests.
//
// The self-test without a device (on the JVM, on the model) runs with every run of its platform.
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
const IOS_OWN = ['Core', 'Data', 'Engine', 'State', 'Presentation', 'App'].flatMap((m) => [`ios/Sources/Sunshine${m}/`, `ios/Tests/Sunshine${m}Tests/`]);
const APP_OWN = {
  android: ['android/core/src/', 'android/applib/src/', 'android/app/src/main/'],
  ios: ['ios/App/', ...IOS_OWN],
};
const HARNESS_AMONG_THEM = ['android/applib/src/main/kotlin/sunshine/app/platform/', 'android/applib/src/main/kotlin/sunshine/app/testhook/', 'android/app/src/main/kotlin/'];

const under = (file, folders) => folders.some((folder) => file.startsWith(folder));

/** What a changed file touches: a platform's name, `none` or `all`. */
export function touches(file) {
  for (const platform of PLATFORMS) if (file.startsWith(`${platform}/`)) return platform;
  if (under(file, NOTHING) || ROOT_NOTHING.test(file)) return 'none';
  return 'all';
}

/** True when a changed file asks for the self-test of the harness on the device of `platform`. */
export function asksForDeviceSelftest(file, platform) {
  const touched = touches(file);
  if (touched === 'all') return true;
  if (touched !== platform) return false;
  return !under(file, APP_OWN[platform]) || under(file, HARNESS_AMONG_THEM);
}

/** The outputs of a run. event, ref: as GitHub names them; paths: the files a pull request changes. */
export function planOf({ event, ref, paths = [] }) {
  const out = (on, selftest) => ({
    ...Object.fromEntries(PLATFORMS.map((p) => [p, on.has(p)])),
    ...Object.fromEntries(Object.keys(APP_OWN).map((p) => [`${p}-device-selftest`, selftest(p)])),
  });
  if (event === 'push' && ref === 'refs/heads/main') return out(new Set(PLATFORMS), () => true);
  if (event !== 'pull_request') return out(new Set(), () => false);
  const on = new Set();
  for (const file of paths) {
    const touched = touches(file);
    if (touched === 'all') for (const platform of PLATFORMS) on.add(platform);
    else if (touched !== 'none') on.add(touched);
  }
  return out(on, (platform) => paths.some((file) => asksForDeviceSelftest(file, platform)));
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
  for (const platform of Object.keys(APP_OWN)) {
    const selftest = paths.find((file) => asksForDeviceSelftest(file, platform));
    if (selftest !== undefined) parts.push(`${platform}'s self-test on the device: ${selftest}`);
  }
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
