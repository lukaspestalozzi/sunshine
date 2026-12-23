// The tests of run.mjs: how it reads a command line, what it hands on, and that its pins agree.
// The commands themselves are shown by CI and scripts/verify-local.sh, which run them.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, describe, test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { DEFAULT_ROOT, UsageError } from '../../tools/spec/lib/cli.mjs';
import { COMMANDS, install, jobs, needsMacOS, parseCommand, programOptions, swiftVersion, testFilter, testResult, testTargets, verifySteps } from './run.mjs';

const read = (file) => readFileSync(path.join(DEFAULT_ROOT, file), 'utf8');
const command = (...args) => spawnSync('node', ['ios/scripts/run.mjs', ...args], { cwd: DEFAULT_ROOT, encoding: 'utf8' });

describe('the command line', () => {
  test('has every command of design D2', () => {
    assert.deepEqual(Object.keys(COMMANDS), ['setup', 'style', 'build', 'unit', 'cases', 'selftest', 'scenarios', 'timing', 'app', 'sim', 'run', 'verify']);
  });
  test('reads options and what sim runs', () => {
    assert.deepEqual(parseCommand(['setup']), { command: 'setup', what: null, options: {} });
    assert.deepEqual(parseCommand(['style', '--fix']).options, { fix: true });
    assert.deepEqual(parseCommand(['unit', '--module', 'SunshineCore,CWebP', '--filter', 'tile']).options, { module: 'SunshineCore,CWebP', filter: 'tile' });
    assert.deepEqual(parseCommand(['sim', 'scenarios', '--rule', 'VIEW-1', '--runtime', '27']), { command: 'sim', what: 'scenarios', options: { rule: 'VIEW-1', runtime: '27' } });
    assert.deepEqual(parseCommand(['scenarios', '--name', 'The map -- and "the" rest', '--allow-missing', '--seed', '7']).options, { name: 'The map -- and "the" rest', 'allow-missing': true, seed: '7' });
  });
  for (const argv of [[], ['test'], ['toString'], ['build', '--fast'], ['build', 'release'], ['unit', '--module'], ['unit', '--module', '--filter'], ['sim'], ['sim', 'all'], ['scenarios', 'VIEW-1'], ['scenarios', '--rule', 'VIEW-1', '--name', 'x'], ['scenarios', '--shard', '3/2'], ['scenarios', '--shard', '0/2'], ['scenarios', '--shard', '1'], ['cases', '--rule', 'VIEW-1']]) {
    test(`refuses "${argv.join(' ')}"`, () => assert.throws(() => parseCommand(argv), UsageError));
  }
  test('reads every command that CI gives the simulator', () => {
    // As the action `ios-simulator` does: one command a line, its words split at spaces.
    const lines = read('.github/workflows/ci.yml').split('\n');
    const commands = [];
    for (let i = 0; i < lines.length; i++) {
      const [, indent, value] = /^( +)command: (.*)$/.exec(lines[i]) ?? [];
      if (value === undefined) continue;
      if (value !== '|') commands.push(value);
      else while (lines[i + 1].startsWith(`${indent}  `)) commands.push(lines[++i].trim());
    }
    const words = commands.map((c) => c.replace(/\$\{\{ matrix\.shard \}\}/g, '1').replace(/\$\{\{.*?'(--[\w-]+)'.*?\}\}/g, '$1').split(/ +/));
    assert.deepEqual(new Set(words.map(([what]) => what)), new Set(['selftest', 'scenarios', 'process', 'timing', 'cases', 'devices', 'restarts', 'start']));
    for (const argv of words) assert.equal(parseCommand(['sim', ...argv]).what, argv[0], argv.join(' '));
  });
  test('a usage error exits with 2', () => {
    const r = command('unit', '--module', 'Nothing');
    assert.equal(r.status, 2);
    assert.match(r.stderr, /--module Nothing: one of .*SunshineCore/);
  });
  test('the commands of macOS say so elsewhere and exit with 3', { skip: process.platform === 'darwin' && 'this is macOS' }, () => {
    for (const args of [['app'], ['run'], ['sim', 'scenarios', '--shard', '1/4']]) {
      const r = command(...args);
      assert.equal(r.status, 3, args.join(' '));
      assert.equal(r.stderr.trim(), `needs macOS with Xcode ${read('ios/.xcode-version').trim()}`);
    }
  });
});

describe('what the programs get', () => {
  test('the test program\'s options (design D6.8)', () => {
    assert.deepEqual(programOptions({ rule: 'VIEW-1', shard: '1/2', 'allow-missing': true, seed: '7' }), ['--only', 'rule=VIEW-1', '--shard', '1/2', '--allow-missing', '--seed', '7']);
    assert.deepEqual(programOptions({ name: 'A name' }), ['--only', 'scenario=A name']);
    assert.deepEqual(programOptions({ capability: 'map-screen' }), ['--only', 'capability=map-screen']);
    assert.deepEqual(programOptions({ case: 'ref-60' }), ['--only', 'case=ref-60']);
    assert.deepEqual(programOptions({ failed: 'shard-1' }), ['--failed-in', 'ios/reports/shard-1.json']);
    assert.deepEqual(programOptions({ failed: '/tmp/a/report.json' }), ['--failed-in', '/tmp/a/report.json']);
    assert.deepEqual(programOptions({ complete: true }), ['--complete']);
    assert.deepEqual(programOptions({}), []);
  });
  test('the filter of swift test', () => {
    const suites = ['CWebPTests', 'SunshineAppTests', 'SunshineCoreTests'];
    assert.equal(testFilter({}, suites), null);
    const one = new RegExp(testFilter({ module: 'SunshineApp' }, suites));
    assert.ok(one.test('SunshineAppTests.GraphTests/starts()'));
    assert.ok(!one.test('SunshineAppleTests.GraphTests/starts()'));
    assert.ok(!one.test('SunshineCoreTests.SunshineAppTests/starts()'));
    const two = new RegExp(testFilter({ module: 'CWebP,SunshineCore', filter: 'tile|webp' }, suites));
    assert.ok(two.test('SunshineCoreTests.TypesTests/tileKey()'));
    assert.ok(two.test('CWebPTests.A/webp()'));
    assert.ok(!two.test('SunshineCoreTests.TypesTests/zones()'));
    assert.ok(!two.test('SunshineAppTests.TypesTests/tileKey()'));
    assert.ok(new RegExp(testFilter({ filter: 'zones' }, suites)).test('SunshineCoreTests.TypesTests/zones()'));
    assert.throws(() => testFilter({ module: 'SunshineCoreTests' }, suites), UsageError);
    assert.throws(() => testFilter({ filter: '(' }, suites), UsageError);
  });
  test('every module with code has its test target', () => {
    const targets = testTargets();
    for (const module of readdirSync(path.join(DEFAULT_ROOT, 'ios/Sources'))) {
      if (/^CWebP|^CSQLite$|^sunshine-test$/.test(module)) continue;
      assert.ok(targets.includes(`${module}Tests`), module);
    }
  });
  test('the number of jobs', () => {
    assert.equal(jobs({}), '2');
    assert.equal(jobs({ SUNSHINE_JOBS: '4' }), '4');
    assert.throws(() => jobs({ SUNSHINE_JOBS: 'all' }), UsageError);
    assert.throws(() => jobs({ SUNSHINE_JOBS: '0' }), UsageError);
  });
});

describe('what the output says', () => {
  test('the unit tests that ran, over all targets', () => {
    const output = ['✔ Test run with 9 tests in 1 suite passed after 0.002 seconds.', '✔ Test run with 0 tests in 0 suites passed after 0.001 seconds.', '✔ Test run with 1 test in 1 suite passed after 0.1 seconds.'].join('\n');
    assert.deepEqual(testResult(output), { tests: 10, bundles: 2, failures: [] });
  });
  test('the lines of failures', () => {
    const lines = ['✘ Test zones() recorded an issue at TypesTests.swift:9:5: Expectation failed: a == b', 'A.swift:3:1: error: no such module', 'Swift/Array.swift:405: Fatal error: Index out of range'];
    assert.deepEqual(testResult(['◇ Test zones() started.', ...lines].join('\n')).failures, lines);
  });
  test('the version of swift', () => {
    assert.equal(swiftVersion('Swift version 6.4.4 (swift-6.4.4-RELEASE)\nTarget: x86_64-unknown-linux-gnu\n'), '6.4.4');
    assert.equal(swiftVersion('Apple Swift version 6.4 (swiftlang-1 clang-2)\n'), '6.4');
    assert.equal(swiftVersion('no swift'), null);
  });
});

describe('verify', () => {
  test('takes the iOS steps of the verify script, each once and in its order', () => {
    const script = 'STEPS=(\n    "node tools/spec/lint.mjs"\n    "node ios/scripts/run.mjs setup"\n    "node --test ios/scripts/"\n)\nPR_STEPS=(\n    \'rm -f ios/reports/a.json; node ios/scripts/run.mjs scenarios\'\n    "node ios/scripts/run.mjs app"\n)\nQUICK_STEPS=(\n    "node ios/scripts/run.mjs setup"\n    "node ios/scripts/run.mjs verify"\n)\n';
    assert.deepEqual(verifySteps(script), ['node ios/scripts/run.mjs setup', 'node --test ios/scripts/', 'rm -f ios/reports/a.json; node ios/scripts/run.mjs scenarios', 'node ios/scripts/run.mjs app']);
  });
  test('knows the steps that need macOS', () => {
    for (const step of ['node ios/scripts/run.mjs app', 'node ios/scripts/run.mjs sim cases', 'node ios/scripts/run.mjs run', 'node tools/checks/report-check.mjs --platform ios --report ios/reports/ios-test-report.json']) assert.ok(needsMacOS(step), step);
    for (const step of ['node ios/scripts/run.mjs setup', 'node ios/scripts/run.mjs scenarios', 'node --test ios/scripts/']) assert.ok(!needsMacOS(step), step);
  });
  test('finds the steps of the real script', () => {
    const steps = verifySteps(read('scripts/verify-local.sh'));
    for (const name of ['setup', 'style', 'build', 'unit']) assert.ok(steps.includes(`node ios/scripts/run.mjs ${name}`), name);
  });
});

describe('a pinned download', () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'run-'));
  const before = process.env.XDG_CACHE_HOME;
  process.env.XDG_CACHE_HOME = path.join(dir, 'cache');
  after(() => {
    if (before === undefined) delete process.env.XDG_CACHE_HOME;
    else process.env.XDG_CACHE_HOME = before;
    rmSync(dir, { recursive: true, force: true });
  });
  const archive = path.join(dir, 'tool');
  writeFileSync(archive, 'the tool');
  const url = pathToFileURL(archive).href;
  const unpack = (file, out) => ['cp', file, path.join(out, 'program')];
  const installed = () => readdirSync(path.join(dir, 'cache', 'sunshine'));

  test('is refused when its SHA-256 is another, and leaves nothing', async () => {
    await assert.rejects(install({ name: 'tool-1', url, sha256: '0'.repeat(64) }, unpack), /its SHA-256 is .*, ios\/tools\.json has 0{64}/);
    assert.deepEqual(installed(), []);
  });
  test('is refused when it cannot be fetched or unpacked, and leaves nothing', async () => {
    const sha256 = createHash('sha256').update('the tool').digest('hex');
    await assert.rejects(install({ name: 'tool-1', url: `${url}-gone`, sha256 }, unpack), /the download failed/);
    await assert.rejects(install({ name: 'tool-1', url, sha256 }, () => ['false']), /could not be unpacked/);
    assert.deepEqual(installed(), []);
  });
  test('is unpacked into the cache once', async () => {
    const sha256 = createHash('sha256').update('the tool').digest('hex');
    const folder = await install({ name: 'tool-1', url, sha256 }, unpack);
    assert.equal(readFileSync(path.join(folder, 'program'), 'utf8'), 'the tool');
    assert.deepEqual(installed(), ['tool-1']);
    assert.equal(await install({ name: 'tool-1', url: `${url}-gone`, sha256 }, unpack), folder);
  });
});

describe('the pins', () => {
  const tools = JSON.parse(read('ios/tools.json'));
  test('name one version of Swift', () => {
    const version = read('ios/.swift-version').trim();
    assert.match(version, /^\d+\.\d+(\.\d+)?$/);
    assert.equal(tools.swift.version, version);
    assert.ok(tools.swift['linux-x64'].url.includes(`/swift-${version}-RELEASE-`));
  });
  test('name one version of XcodeGen, and a SHA-256 for every download', () => {
    assert.ok(tools.xcodegen.url.includes(`/download/${tools.xcodegen.version}/`));
    for (const pin of [tools.swift['linux-x64'], tools.xcodegen]) {
      assert.match(pin.sha256, /^[0-9a-f]{64}$/);
      assert.match(pin.url, /^https:\/\//);
    }
    assert.match(read('ios/.xcode-version').trim(), /^\d+(\.\d+)*$/);
  });
  test('no Swift package comes from outside', () => assert.ok(!existsSync(path.join(DEFAULT_ROOT, 'ios/Package.resolved'))));
});
