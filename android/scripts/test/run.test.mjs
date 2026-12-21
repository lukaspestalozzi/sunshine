// The tests of run.mjs: the commands' options, the suites' Gradle properties, the message of a
// suite that does not exist yet, the mark of a complete cache, the worktree's lock and the
// helpers of setup. None of them runs Gradle.

import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  acquireLock,
  APK_TASKS,
  BUILD_TASKS,
  cacheKey,
  childEnv,
  clearMark,
  isMarked,
  javaMajor,
  LINT_TASKS,
  missedOffline,
  parseArgs,
  pinFiles,
  UPDATE_APK,
  UPDATE_VERSION_CODE,
  proxyArgs,
  SETUP_ARGS,
  SUITES,
  setMark,
  suiteFile,
  suiteGradleArgs,
  UNIT_MODULES,
  UNIT_TASKS,
  UsageError,
  unitGradleArgs,
  unitModules,
  unitResults,
} from '../run.mjs';

const SCRIPT = fileURLToPath(new URL('../run.mjs', import.meta.url));
const temps = [];
const temp = () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'run-mjs-'));
  temps.push(dir);
  return dir;
};
after(() => {
  for (const dir of temps) rmSync(dir, { recursive: true, force: true });
});

/** A fake android/ folder with the pin files. */
function fakeAndroid() {
  const android = temp();
  mkdirSync(path.join(android, 'gradle/wrapper'), { recursive: true });
  mkdirSync(path.join(android, 'app/build'), { recursive: true });
  writeFileSync(path.join(android, 'gradle/libs.versions.toml'), '[versions]\n');
  writeFileSync(path.join(android, 'gradle/wrapper/gradle-wrapper.properties'), 'distributionUrl=x\n');
  writeFileSync(path.join(android, 'gradle.lockfile'), 'a:b:1=ktlint\n');
  writeFileSync(path.join(android, 'app/gradle.lockfile'), 'c:d:2=releaseRuntimeClasspath\n');
  writeFileSync(path.join(android, 'app/build/ignored.lockfile'), 'never read\n');
  return android;
}

/** Runs run.mjs and resolves to { code, stdout, stderr }. */
function run(args) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [SCRIPT, ...args], { encoding: 'utf8' });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (c) => {
      stdout += c;
    });
    child.stderr.on('data', (c) => {
      stderr += c;
    });
    child.on('close', (code) => resolve({ code, stdout, stderr }));
  });
}

describe('the commands and their options', () => {
  it('reads every command of D2 with its options', () => {
    assert.deepEqual(parseArgs(['unit']), { command: 'unit', options: {} });
    assert.deepEqual(parseArgs(['unit', '--modules', 'core,applib-other']), { command: 'unit', options: { modules: 'core,applib-other' } });
    assert.deepEqual(parseArgs(['style', '--fix']), { command: 'style', options: { fix: true } });
    assert.deepEqual(parseArgs(['cases', '--case', 'ref-25', '--failed']), { command: 'cases', options: { case: 'ref-25', failed: true } });
    assert.deepEqual(parseArgs(['selftest', '--complete', '--feature=base']), { command: 'selftest', options: { complete: true, feature: 'base' } });
    assert.deepEqual(parseArgs(['scenarios', '--rule', 'LOOK-1', '--name', 'The map shows Fog', '--shard', '2/3', '--forks', '2']), {
      command: 'scenarios',
      options: { rule: 'LOOK-1', name: 'The map shows Fog', shard: '2/3', forks: '2' },
    });
    assert.deepEqual(parseArgs(['emulator', '--profile', 'android-10', '--timing']), { command: 'emulator', options: { profile: 'android-10', timing: true } });
    for (const command of ['setup', 'build', 'apks', 'lint', 'timing', 'app', 'licences', 'locks']) assert.equal(parseArgs([command]).command, command);
    assert.equal(parseArgs([]).command, 'help');
  });

  it('refuses unknown commands and options, missing values and wrong shards', () => {
    for (const argv of [
      ['deploy'],
      ['unit', '--rule', 'X'],
      ['scenarios', '--rule'],
      ['scenarios', '--shard', '3/2'],
      ['scenarios', '--shard', '0/2'],
      ['scenarios', '--shard', 'half'],
      ['scenarios', '--forks', '0'],
      ['scenarios', '--failed=yes'],
      ['cases', '--case', 'a', '--case', 'b'],
      ['timing', '--name', 'x'],
      ['unit', '--modules', 'gui'],
      ['unit', '--modules', 'applib'],
      ['unit', '--modules', 'core,core'],
      ['unit', '--modules', 'core,'],
      ['unit', '--modules'],
      ['style', '--modules', 'core'],
    ]) {
      assert.throws(() => parseArgs(argv), UsageError, argv.join(' '));
    }
  });

  it('passes a suite and its selection to Gradle as sunshine.* properties', () => {
    assert.deepEqual(suiteGradleArgs('scenarios', { rule: 'LOOK-1', name: 'The map shows Fog', failed: true, shard: '1/2' }), [
      ':app:testReleaseUnitTest',
      '-Psunshine.suite=scenarios',
      '-Psunshine.rule=LOOK-1',
      '-Psunshine.name=The map shows Fog',
      '-Psunshine.failed=true',
      '-Psunshine.shard=1/2',
    ]);
    assert.deepEqual(suiteGradleArgs('timing', {}), [':app:testReleaseUnitTest', '-Psunshine.suite=timing']);
    assert.deepEqual(parseArgs(['scenarios', '--strict']), { command: 'scenarios', options: { strict: true } });
    assert.deepEqual(suiteGradleArgs('selftest', { strict: true }), [':app:testReleaseUnitTest', '-Psunshine.suite=selftest', '-Psunshine.strict=true']);
    assert.deepEqual(parseArgs(['selftest', '--side', 'loopback']), { command: 'selftest', options: { side: 'loopback' } });
    assert.deepEqual(suiteGradleArgs('scenarios', { side: 'loopback' }), [':app:testReleaseUnitTest', '-Psunshine.suite=scenarios', '-Psunshine.side=loopback']);
    assert.deepEqual(parseArgs(['scenarios', '--side', 'loopback', '--seam', 'loopback']), { command: 'scenarios', options: { side: 'loopback', seam: 'loopback' } });
    assert.deepEqual(suiteGradleArgs('selftest', { side: 'loopback', seam: 'loopback' }), [
      ':app:testReleaseUnitTest',
      '-Psunshine.suite=selftest',
      '-Psunshine.side=loopback',
      '-Psunshine.seam=loopback',
    ]);
    assert.deepEqual(parseArgs(['selftest', '--touch', 'view']), { command: 'selftest', options: { touch: 'view' } });
    assert.deepEqual(suiteGradleArgs('scenarios', { side: 'loopback', touch: 'view' }), [
      ':app:testReleaseUnitTest',
      '-Psunshine.suite=scenarios',
      '-Psunshine.side=loopback',
      '-Psunshine.touch=view',
    ]);
  });

  it("runs D2's tasks for unit and build", () => {
    assert.deepEqual(UNIT_TASKS, [':core:test', ':applib:testReleaseUnitTest', ':harness:testReleaseUnitTest', ':app:testReleaseUnitTest']);
    assert.deepEqual(BUILD_TASKS.slice(0, 5), [
      ':app:assembleRelease',
      ':app:assembleReleaseAndroidTest',
      ':app:assembleAgent',
      ':driver:assembleAgent',
      ':app:lintRelease',
    ]);
  });

  it('splits build into the APKs and the lint, which together are build (design D7)', () => {
    // The agent build and the driver (change emulator-driver) are built with the APKs.
    assert.deepEqual(APK_TASKS, [':app:assembleRelease', ':app:assembleReleaseAndroidTest', ':app:assembleAgent', ':driver:assembleAgent']);
    assert.deepEqual(LINT_TASKS, [':app:lintRelease', ':app:checkLicences']);
    assert.deepEqual([...APK_TASKS, ...LINT_TASKS], BUILD_TASKS);
    // The driver's update APK (L10): the agent build with the version code 101, beside the others.
    assert.equal(UPDATE_VERSION_CODE, '101');
    assert.equal(UPDATE_APK, 'app/build/outputs/apk/agent-update/app-agent-update.apk');
    for (const argv of [['apks', '--shard', '1/2'], ['lint', '--fix']]) assert.throws(() => parseArgs(argv), UsageError, argv.join(' '));
  });

  it('fetches aapt2 in setup, so that the first offline build does not miss it', () => {
    assert.deepEqual(SETUP_ARGS, ['--no-build-cache', 'help', 'resolveDependencies', ':applib:compileReleaseLibraryResources']);
  });

  it('knows which package brings each suite and where its class lives', () => {
    assert.deepEqual(
      Object.fromEntries(Object.entries(SUITES).map(([k, v]) => [k, `${v.className} ${v.pkg}`])),
      { cases: 'Cases 03', selftest: 'SelfTest 02', scenarios: 'Scenarios 02', timing: 'Timing 02' },
    );
    assert.equal(suiteFile('/a', 'selftest'), '/a/app/src/test/kotlin/sunshine/jvm/suites/SelfTest.kt');
  });

  it('prints the usage with exit code 0 for --help and 2 for a usage error', async () => {
    const help = await run(['--help']);
    assert.equal(help.code, 0);
    assert.match(help.stdout, /^usage: node android\/scripts\/run.mjs <command>/);
    const wrong = await run(['scenarios', '--shard', '5/4']);
    assert.equal(wrong.code, 2);
    assert.match(wrong.stderr, /--shard is n\/m/);
  });
});

describe("Gradle's cache", () => {
  it('is keyed by the lock files, the catalog and the wrapper, not by build outputs', () => {
    const android = fakeAndroid();
    assert.deepEqual(
      pinFiles(android).map((f) => path.relative(android, f)),
      ['gradle/libs.versions.toml', 'gradle/wrapper/gradle-wrapper.properties', 'app/gradle.lockfile', 'gradle.lockfile'],
    );
    const before = cacheKey(android);
    writeFileSync(path.join(android, 'app/build/ignored.lockfile'), 'changed\n');
    assert.equal(cacheKey(android), before);
    writeFileSync(path.join(android, 'app/gradle.lockfile'), 'c:d:3=releaseRuntimeClasspath\n');
    assert.notEqual(cacheKey(android), before);
  });

  it('is marked complete for its pins only, and the mark can be removed', () => {
    const android = fakeAndroid();
    const env = { GRADLE_USER_HOME: temp() };
    assert.equal(isMarked(android, env), false);
    setMark(android, env);
    assert.equal(isMarked(android, env), true);
    writeFileSync(path.join(android, 'gradle/libs.versions.toml'), '[versions]\nokhttp = "5.5.2"\n');
    assert.equal(isMarked(android, env), false);
    setMark(android, env);
    clearMark(android, env);
    assert.equal(isMarked(android, env), false);
  });

  it("recognises Gradle's message of a dependency missing offline", () => {
    assert.ok(missedOffline("> Could not resolve com.android.tools.build:aapt2:9.5.3-16666295.\n  > No cached version of com.android.tools.build:aapt2:9.5.3-16666295 available for offline mode."));
    assert.ok(!missedOffline('BUILD FAILED in 3s\n> There were failing tests.'));
  });
});

describe("the worktree's lock", () => {
  it('lets one command in at a time and takes over the lock of an ended process', async () => {
    const android = temp();
    const release = await acquireLock(android, { label: 'first' });
    const file = path.join(android, '.gradle/run.lock');
    assert.match(readFileSync(file, 'utf8'), new RegExp(`^${process.pid} first`));
    // Held by a live process: a second command waits, and gives up after its limit.
    await assert.rejects(acquireLock(android, { label: 'second', waitMs: 50, pollMs: 10, log: () => {} }), /another command holds/);
    release();
    assert.equal(existsSync(file), false);
    // A lock left by a process that has ended is taken over.
    writeFileSync(file, '2147483646 ended\n');
    const again = await acquireLock(android, { label: 'third', waitMs: 50, pollMs: 10 });
    assert.match(readFileSync(file, 'utf8'), /third/);
    again();
  });

  it('never lets two commands in at once, also where they take over the lock of an ended process', async () => {
    const CONTENDER = fileURLToPath(new URL('./fixtures/lock-contender.mjs', import.meta.url));
    const contend = (android, times) =>
      new Promise((resolve) => spawn(process.execPath, [CONTENDER, android, String(times)], { stdio: 'ignore' }).on('exit', resolve));
    for (let round = 0; round < 6; round++) {
      const android = temp();
      // Every other round starts from a lock that an ended process left.
      if (round % 2 === 1) {
        mkdirSync(path.join(android, '.gradle'));
        writeFileSync(path.join(android, '.gradle/run.lock'), '2147483646 ended\n');
      }
      const codes = await Promise.all(Array.from({ length: 5 }, () => contend(android, 40)));
      assert.deepEqual(codes, [0, 0, 0, 0, 0], `round ${round}: exit 3 means that two commands held the lock at once`);
    }
  });

  it('lets a waiting command in once the first has ended', async () => {
    const android = temp();
    const release = await acquireLock(android, { label: 'first' });
    const lines = [];
    const waiting = acquireLock(android, { label: 'second', pollMs: 10, log: (l) => lines.push(l) });
    setTimeout(release, 50);
    const second = await waiting;
    assert.match(lines.join(), /waiting for another Gradle command/);
    second();
  });
});

describe('setup', () => {
  it('reads the major version of the JDK', () => {
    assert.equal(javaMajor('openjdk version "21.0.13" 2025-10-21\nOpenJDK Runtime Environment'), 21);
    assert.equal(javaMajor('java version "1.8.0_382"'), 8);
    assert.equal(javaMajor('openjdk version "17" 2021-09-14'), 17);
    assert.equal(javaMajor('no java here'), null);
  });

  it("gives sdkmanager the proxy's host and port", () => {
    assert.deepEqual(proxyArgs('http://127.0.0.1:3128'), ['--proxy=http', '--proxy_host=127.0.0.1', '--proxy_port=3128']);
    assert.deepEqual(proxyArgs('proxy.example:8080'), ['--proxy=http', '--proxy_host=proxy.example', '--proxy_port=8080']);
    assert.deepEqual(proxyArgs(undefined), []);
  });
});

describe('the summary of the unit tests', () => {
  it("sums JUnit's results per module", () => {
    const android = temp();
    const dir = path.join(android, 'applib/build/test-results/testReleaseUnitTest');
    mkdirSync(dir, { recursive: true });
    writeFileSync(path.join(dir, 'TEST-a.xml'), '<?xml version="1.0"?>\n<testsuite name="a" tests="5" skipped="0" failures="1" errors="1" timestamp="x">\n</testsuite>\n');
    writeFileSync(path.join(dir, 'TEST-b.xml'), '<testsuite name="b" tests="3" skipped="1" failures="0" errors="0">\n</testsuite>\n');
    assert.deepEqual(unitResults(android), { modules: [{ module: 'applib', tests: 8, failed: 2, skipped: 1 }] });
    assert.deepEqual(unitResults(android, ['core', 'harness']), { modules: [] });
  });
});

describe('the unit tests by module (design D7)', () => {
  const ALL = ['core', 'applib-ui', 'applib-other', 'harness', 'app', 'scripts'];

  it('runs every module and the scripts without --modules, and the ones named in their order with it', () => {
    assert.deepEqual(Object.keys(UNIT_MODULES), ALL);
    assert.deepEqual(unitModules(undefined), ALL);
    assert.deepEqual(unitModules('scripts,app,harness'), ['harness', 'app', 'scripts']);
    assert.deepEqual(unitModules('applib-other,core'), ['core', 'applib-other']);
    assert.deepEqual(UNIT_TASKS, [':core:test', ':applib:testReleaseUnitTest', ':harness:testReleaseUnitTest', ':app:testReleaseUnitTest']);
    assert.equal(UNIT_MODULES.scripts, null);
  });

  it("runs applib's task once, and one of its parts alone with the property sunshine.unitPart", () => {
    assert.deepEqual(unitGradleArgs(unitModules(undefined)), UNIT_TASKS);
    assert.deepEqual(unitGradleArgs(['applib-ui']), [':applib:testReleaseUnitTest', '-Psunshine.unitPart=ui']);
    assert.deepEqual(unitGradleArgs(['core', 'applib-other', 'scripts']), [':core:test', ':applib:testReleaseUnitTest', '-Psunshine.unitPart=other']);
    assert.deepEqual(unitGradleArgs(['applib-ui', 'applib-other']), [':applib:testReleaseUnitTest']);
    assert.deepEqual(unitGradleArgs(['harness', 'app']), [':harness:testReleaseUnitTest', ':app:testReleaseUnitTest']);
    assert.deepEqual(unitGradleArgs(['scripts']), []);
  });

  it("splits applib's tests by one pattern, so that its two parts together are all of them", () => {
    const root = path.resolve(path.dirname(SCRIPT), '../..');
    const gradle = readFileSync(path.join(root, 'android/applib/build.gradle.kts'), 'utf8');
    const include = gradle.match(/^ *"ui" -> filter \{ includeTestsMatching\("([^"]+)"\) \}$/m);
    const exclude = gradle.match(/^ *"other" -> filter \{ excludeTestsMatching\("([^"]+)"\) \}$/m);
    assert.ok(include && exclude, "applib's two parts in applib/build.gradle.kts");
    assert.equal(include[1], 'sunshine.app.ui.*');
    assert.equal(exclude[1], include[1]);
  });

  it("runs every module once in CI's jobs and in the local check, in the same order", () => {
    const root = path.resolve(path.dirname(SCRIPT), '../..');
    const lists = (file, line) => [...readFileSync(path.join(root, file), 'utf8').matchAll(line)].map((m) => m[1]);
    const ci = lists('.github/workflows/ci.yml', /^ +run: node android\/scripts\/run\.mjs unit --modules ([a-z,-]+)$/gm);
    assert.ok(ci.length >= 2, 'the CI jobs of the unit tests');
    const named = ci.flatMap((list) => unitModules(list));
    assert.deepEqual([...named].sort(), [...ALL].sort(), 'each module in exactly one job');
    assert.deepEqual(lists('scripts/verify-local.sh', /^ +"node android\/scripts\/run\.mjs unit --modules ([a-z,-]+)"$/gm), ci);
  });
});

describe("the tools' environment", () => {
  it('gives a run without a UTF-8 locale C.UTF-8, so files with non-ASCII names can be written', () => {
    assert.equal(childEnv({ PATH: '/bin' }).LC_ALL, 'C.UTF-8');
    assert.equal(childEnv({ LANG: 'POSIX' }).LC_ALL, 'C.UTF-8');
  });

  it("keeps a UTF-8 locale that is set", () => {
    assert.equal(childEnv({ LANG: 'de_CH.UTF-8' }).LC_ALL, undefined);
    assert.equal(childEnv({ LC_ALL: 'C.utf8' }).LC_ALL, 'C.utf8');
  });
});
