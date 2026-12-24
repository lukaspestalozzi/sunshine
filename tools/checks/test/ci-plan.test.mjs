// The plan of a CI run (ci-plan.mjs): which platforms' full jobs a run holds, and whether the
// emulator's self-test runs. One path or more for each row of the table, and the command against
// real git repositories in temporary folders.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { planOf, touches } from '../ci-plan.mjs';
import { changed, commit, git, put, remove, runTool } from './helpers.mjs';

const PR = { event: 'pull_request', ref: 'refs/pull/7/merge' };
const plan = (paths, run = PR) => planOf({ ...run, paths });
const ALL = { web: true, android: true, ios: true, 'android-device-selftest': true, 'ios-device-selftest': true };
const NONE = { web: false, android: false, ios: false, 'android-device-selftest': false, 'ios-device-selftest': false };

test('a path below a platform folder touches that platform', () => {
  assert.equal(touches('web/src/core/sun.ts'), 'web');
  assert.equal(touches('android/core/src/main/kotlin/sunshine/core/Sun.kt'), 'android');
  assert.equal(touches('ios/Sources/SunshineCore/Sun.swift'), 'ios');
  assert.deepEqual(plan(['web/package.json']), { ...NONE, web: true });
  assert.deepEqual(plan(['ios/Package.swift', 'web/README.md']), { ...NONE, web: true, ios: true, 'ios-device-selftest': true });
});

test('documents, changes in progress, the agents\' files and the root\'s documents touch nothing', () => {
  for (const file of ['docs/roadmap.md', 'docs/generation/progress.md', 'openspec/changes/test-tiers/design.md', 'openspec/changes/archive/2026-12-22-x/tasks.md', '.claude/settings.json', '.agents/skills/openspec/SKILL.md', 'CLAUDE.md', 'README.md', 'LICENSE', 'NOTICE']) {
    assert.equal(touches(file), 'none', file);
  }
  assert.deepEqual(plan(['docs/roadmap.md', 'CLAUDE.md', 'openspec/changes/x/proposal.md']), NONE);
});

test('the shared inputs touch every platform', () => {
  for (const file of ['spec/SPEC.md', 'spec/cases/ref-1/case.toml', 'spec/extra-cases/gen-web-1/case.toml', 'openspec/specs/map-view/spec.md', 'openspec/STEPS.md', 'openspec/config.yaml', 'tools/spec/list.mjs', 'tools/checks/report-check.mjs', 'scripts/verify-local.sh', '.github/workflows/ci.yml', '.github/actions/setup-tools/action.yml', 'package.json', 'pnpm-lock.yaml', '.node-version']) {
    assert.equal(touches(file), 'all', file);
    assert.deepEqual(plan([file]), ALL, file);
  }
});

test('a path that no row names touches every platform', () => {
  for (const file of ['unknown/file.txt', 'Makefile', '.gitignore', 'webby/x', 'web', 'docs.md/x', 'notes.txt', 'sub/README.md', 'openspec/README.md', 'openspec/changes.md', '.claudeignore', 'license']) {
    assert.equal(touches(file), 'all', file);
  }
  assert.deepEqual(plan(['docs/roadmap.md', 'new-folder/x']), ALL);
});

test('a pull request that changes nothing runs no full job', () => {
  assert.deepEqual(plan([]), NONE);
});

test('a push to main runs everything, whatever it changes', () => {
  const main = { event: 'push', ref: 'refs/heads/main' };
  assert.deepEqual(plan(['docs/roadmap.md'], main), ALL);
  assert.deepEqual(plan([], main), ALL);
});

test('another run holds no full job: a push to another branch, a run by hand, a tag named main', () => {
  for (const run of [{ event: 'push', ref: 'refs/heads/claude/work' }, { event: 'workflow_dispatch', ref: 'refs/heads/main' }, { event: 'push', ref: 'refs/tags/main' }, { event: 'push', ref: 'refs/heads/main/x' }]) {
    assert.deepEqual(plan(['web/x', 'spec/SPEC.md'], run), NONE, JSON.stringify(run));
  }
});

test('the emulator\'s self-test: not for the app\'s own sources', () => {
  for (const file of ['android/applib/src/main/kotlin/sunshine/app/ui/MapScreen.kt', 'android/applib/src/main/res/values/strings.xml', 'android/applib/src/test/kotlin/sunshine/app/ui/MapScreenTest.kt', 'android/core/src/main/kotlin/sunshine/core/Sun.kt', 'android/core/src/test/kotlin/sunshine/core/SunTest.kt', 'android/app/src/main/AndroidManifest.xml', 'android/app/src/main/res/xml/backup.xml']) {
    assert.deepEqual(plan([file]), { ...NONE, android: true }, file);
  }
});

test('the emulator\'s self-test: for the harness, the driver, the agent, the hook, the seam, the scripts and the build', () => {
  for (const file of [
    'android/harness/src/main/kotlin/sunshine/harness/steps/MapSteps.kt',
    'android/harness/weights.json',
    'android/driver/src/main/kotlin/sunshine/emulator/EmuDevice.kt',
    'android/agent/src/main/kotlin/sunshine/agent/AgentApplication.kt',
    'android/applib/src/main/kotlin/sunshine/app/testhook/TestIds.kt',
    'android/applib/src/main/kotlin/sunshine/app/platform/Platform.kt',
    'android/app/src/main/kotlin/sunshine/app/Main.kt',
    'android/app/src/agent/AndroidManifest.xml',
    'android/app/src/test/kotlin/sunshine/Scenarios.kt',
    'android/app/build.gradle.kts',
    'android/applib/build.gradle.kts',
    'android/applib/gradle.lockfile',
    'android/scripts/emulator.sh',
    'android/scripts/emulator-images.json',
    'android/gradle/libs.versions.toml',
    'android/build.gradle.kts',
    'android/README.md',
    'android/new-module/src/main/kotlin/X.kt',
  ]) {
    assert.deepEqual(plan([file]), { ...NONE, android: true, 'android-device-selftest': true }, file);
  }
  // one such path among the app's own is enough
  assert.equal(plan(['android/core/src/main/kotlin/A.kt', 'android/harness/x'])['android-device-selftest'], true);
  // another platform's change asks for none
  assert.equal(plan(['web/tests/harness/x.ts', 'ios/Harness/x.swift', 'docs/x.md'])['android-device-selftest'], false);
});

test('the simulator\'s self-test: not for the app\'s own modules and their unit tests', () => {
  for (const file of ['ios/Sources/SunshineCore/Sun.swift', 'ios/Sources/SunshinePresentation/MapScreen.swift', 'ios/Tests/SunshineStateTests/StateTests.swift', 'ios/App/AppDelegate.swift']) {
    assert.deepEqual(plan([file]), { ...NONE, ios: true }, file);
  }
});

test('the simulator\'s self-test: for the harness, the seam, what needs Xcode, the scripts and the build', () => {
  for (const file of ['ios/Sources/SunshineHarness/Steps/Base.swift', 'ios/Sources/SunshineAgent/Link/Socket.swift', 'ios/Sources/SunshinePlatform/Platform.swift', 'ios/Sources/sunshine-test/main.swift', 'ios/Apple/Sources/SunshineUI/MapView.swift', 'ios/Hands/Hands.swift', 'ios/harness/selftest/base.feature', 'ios/scripts/simulator.mjs', 'ios/Package.swift', 'ios/project.yml', 'ios/Sources/SunshineCoreX/A.swift']) {
    assert.deepEqual(plan([file]), { ...NONE, ios: true, 'ios-device-selftest': true }, file);
  }
});

// --- the command -----------------------------------------------------------------------------------

const FILES = { 'spec/SPEC.md': '# Spec\n', 'web/a.ts': 'a\n', 'android/core/src/main/A.kt': 'a\n', 'docs/a.md': 'a\n' };
const run = (root, ...args) => runTool('ci-plan.mjs', ['--root', root, ...args]);
const outputs = (r) => Object.fromEntries(r.stdout.trim().split('\n').map((line) => line.split('=')));

test('the command prints the outputs of a pull request from the files it changes against the merge base', () => {
  const root = changed(FILES, (r) => {
    put(r, 'web/a.ts', 'b\n');
    put(r, 'docs/b.md', 'new\n');
  });
  // the base moves on after the branch was cut: what only the base changed is not the pull request's
  git(root, 'checkout', '-q', 'base');
  put(root, 'android/core/src/main/A.kt', 'base moved\n');
  commit(root, 'base moves');
  git(root, 'checkout', '-q', 'work');
  const r = run(root, '--event', 'pull_request', '--ref', 'refs/pull/7/merge', '--base', 'base');
  assert.equal(r.status, 0, r.out);
  assert.equal(r.stdout, 'web=true\nandroid=false\nios=false\nandroid-device-selftest=false\nios-device-selftest=false\n');
  assert.match(r.stderr, /^ci-plan: 2 changed files; web: web\/a\.ts$/m);
});

test('the command: a removed file and a moved file count where they were and where they are', () => {
  let root = changed(FILES, (r) => remove(r, 'android/core/src/main/A.kt'));
  assert.deepEqual(outputs(run(root, '--event', 'pull_request', '--ref', 'x', '--base', 'base')), { web: 'false', android: 'true', ios: 'false', 'android-device-selftest': 'false', 'ios-device-selftest': 'false' });
  root = changed(FILES, (r) => {
    remove(r, 'docs/a.md');
    put(r, 'tools/a.md', 'a\n');
  });
  const r = run(root, '--event', 'pull_request', '--ref', 'x', '--base', 'base');
  assert.deepEqual(outputs(r), { web: 'true', android: 'true', ios: 'true', 'android-device-selftest': 'true', 'ios-device-selftest': 'true' });
  assert.match(r.stderr, /^ci-plan: 2 changed files; every platform: tools\/a\.md; android's self-test on the device: tools\/a\.md; ios's self-test on the device: tools\/a\.md$/m);
});

test('the command: a push to main needs no base, another event runs no full job', () => {
  const root = changed(FILES, (r) => put(r, 'docs/b.md', 'new\n'));
  let r = run(root, '--event', 'push', '--ref', 'refs/heads/main');
  assert.equal(r.status, 0, r.out);
  assert.equal(r.stdout, 'web=true\nandroid=true\nios=true\nandroid-device-selftest=true\nios-device-selftest=true\n');
  r = run(root, '--event', 'push', '--ref', 'refs/heads/work');
  assert.equal(r.status, 0, r.out);
  assert.equal(r.stdout, 'web=false\nandroid=false\nios=false\nandroid-device-selftest=false\nios-device-selftest=false\n');
  r = run(root, '--event', 'workflow_dispatch', '--ref', 'refs/heads/main');
  assert.equal(r.stdout, 'web=false\nandroid=false\nios=false\nandroid-device-selftest=false\nios-device-selftest=false\n');
});

test('the command cannot run: no event, no ref, a pull request without a base, an unknown base, an unknown option', () => {
  const root = changed(FILES, (r) => put(r, 'docs/b.md', 'new\n'));
  for (const args of [[], ['--event', 'push'], ['--ref', 'refs/heads/main'], ['--event', 'pull_request', '--ref', 'x'], ['--event', 'pull_request', '--ref', 'x', '--base', 'nowhere'], ['--event', 'push', '--ref', 'refs/heads/main', '--all'], ['--event', 'push', '--ref', 'refs/heads/main', 'extra']]) {
    const r = run(root, ...args);
    assert.equal(r.status, 2, `${args.join(' ')}: ${r.out}`);
    assert.equal(r.stdout, '', args.join(' '));
  }
});
