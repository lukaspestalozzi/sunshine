// The boundary check's own tests (design D5.6): one failing fixture or more per rule, the passing
// fixtures, the reading of comments and strings, and the command on a tree.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { APP_SIDE_ONLY, appSide, checkFile, checkTree, codeOnly, kindOf, layerOf, layerOfImport, NOWHERE_IN_APP, NOWHERE_IN_TESTS, PLATFORM_ONLY } from '../check-boundaries.mjs';
import { FAILING, PASSING } from './fixtures/boundaries.mjs';

const SCRIPT = fileURLToPath(new URL('../check-boundaries.mjs', import.meta.url));
const ANDROID = fileURLToPath(new URL('../..', import.meta.url));

const STRUCTURE = ['layer', 'core-android', 'core-file', 'harness-in-app', 'object var', 'top-level var', 'top-level lateinit var', 'retry rule'];
const EVERY_RULE = [...STRUCTURE, ...PLATFORM_ONLY.map((r) => r.id), ...NOWHERE_IN_APP.map((r) => r.id), ...NOWHERE_IN_TESTS.map((r) => r.id), ...APP_SIDE_ONLY.map((r) => r.id)];

const fileOf = (fixture, index) => `${fixture.dir}/Fixture${index}.kt`;

/** Writes fixtures to a new android folder and returns its path. */
function tree(fixtures) {
  const root = mkdtempSync(path.join(tmpdir(), 'boundaries-'));
  fixtures.forEach((fixture, index) => {
    const file = path.join(root, fileOf(fixture, index));
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, fixture.code);
  });
  return root;
}

describe('every rule has a failing fixture', () => {
  it('names no rule twice and covers every rule of D5.6', () => {
    assert.equal(new Set(EVERY_RULE).size, EVERY_RULE.length);
    const covered = new Set(FAILING.map((f) => f.rule));
    assert.deepEqual(
      EVERY_RULE.filter((rule) => !covered.has(rule)),
      [],
    );
    assert.deepEqual(
      [...covered].filter((rule) => !EVERY_RULE.includes(rule)),
      [],
    );
  });
});

describe('the failing fixtures', () => {
  FAILING.forEach((fixture, index) => {
    it(`${fixture.rule} (${fileOf(fixture, index)})`, () => {
      const findings = checkFile(fileOf(fixture, index), fixture.code);
      assert.ok(findings.length > 0, `no finding for:\n${fixture.code}`);
      assert.deepEqual([...new Set(findings.map((f) => f.rule))], [fixture.rule], JSON.stringify(findings));
    });
  });
});

describe('the passing fixtures', () => {
  PASSING.forEach((fixture, index) => {
    it(fileOf(fixture, index), () => {
      assert.deepEqual(checkFile(fileOf(fixture, index), fixture.code), []);
    });
  });
});

describe('the parts of the check', () => {
  it('blanks comments and the text of strings, keeps templates and line breaks', () => {
    const text = 'a /* b /* c */ d */ e // f\n"g ${h("i")} j" \'k\' """l\nm""" n';
    const code = codeOnly(text);
    assert.equal(code.length, text.length);
    assert.equal(code.split('\n').length, 3);
    assert.match(code, /^a {19}e {5}\n/);
    assert.ok(code.includes('${h(" ")}'));
    for (const word of ['b', 'c', 'd', 'f', 'g', 'i', 'j', 'k', 'l', 'm']) assert.ok(!new RegExp(`\\b${word}\\b`).test(code), word);
    assert.ok(code.endsWith('""" n'));
  });

  it('keeps an escaped quote inside the string', () => {
    assert.equal(codeOnly('"a\\"b" c'), '"    " c');
  });

  it('knows the layers of the files and of the imports', () => {
    assert.equal(layerOf('core/src/main/kotlin/sunshine/core/Sun.kt'), 'core');
    assert.equal(layerOf('applib/src/main/kotlin/sunshine/app/platform/Clock.kt'), 'platform');
    assert.equal(layerOf('applib/src/main/kotlin/sunshine/app/ui/map/MapView.kt'), 'ui');
    assert.equal(layerOf('applib/src/main/kotlin/sunshine/app/AppGraph.kt'), 'app');
    assert.equal(layerOfImport('sunshine.core.LatLon'), 'core');
    assert.equal(layerOfImport('sunshine.app.state.Router'), 'state');
    assert.equal(layerOfImport('sunshine.app.AppGraph'), 'app');
    assert.equal(layerOfImport('kotlin.math.PI'), null);
    assert.equal(layerOfImport('sunshine.app.R'), null);
    assert.equal(layerOfImport('sunshine.app.R.font'), null);
    assert.equal(layerOfImport('sunshine.app.Rules'), 'app');
    assert.equal(layerOfImport('sunshine.app.BuildConfig'), null);
    assert.equal(layerOfImport('sunshine.app.BuildConfigs'), 'app');
  });

  it('reads the app, the harness and every test, and nothing else', () => {
    assert.equal(kindOf('applib/src/main/kotlin/sunshine/app/ui/MainActivity.kt'), 'app');
    assert.equal(kindOf('harness/src/main/kotlin/sunshine/harness/app/SimulatedClock.kt'), 'test');
    assert.equal(kindOf('app/src/test/kotlin/sunshine/jvm/AppStartTest.kt'), 'test');
    assert.equal(kindOf('app/src/androidTest/kotlin/sunshine/emulator/HarnessRunner.kt'), 'test');
    assert.equal(kindOf('app/src/emulatorShared/kotlin/sunshine/emulator/OnDevice.kt'), 'test');
    assert.equal(kindOf('agent/src/main/kotlin/sunshine/agent/TestClock.kt'), 'test');
    assert.equal(kindOf('driver/src/main/kotlin/sunshine/driver/DriverDevice.kt'), 'test');
    assert.equal(kindOf('app/build.gradle.kts'), null);
  });

  it('knows the parts of the harness that may reach into the app (emulator-driver S2-D6)', () => {
    assert.ok(appSide('harness/src/main/kotlin/sunshine/harness/side/local/LocalNode.kt'));
    assert.ok(appSide('harness/src/main/kotlin/sunshine/harness/stub/StubMap.kt'));
    assert.ok(appSide('harness/src/main/kotlin/sunshine/harness/app/HarnessApplication.kt'));
    assert.ok(!appSide('harness/src/main/kotlin/sunshine/harness/side/UiSource.kt'));
    assert.ok(!appSide('harness/src/main/kotlin/sunshine/harness/side/localish/X.kt'));
    assert.ok(!appSide('harness/src/main/kotlin/sunshine/harness/ui/Tree.kt'));
    assert.ok(!appSide('app/src/test/kotlin/sunshine/harness/side/local/X.kt'));
  });
});

describe('the command', () => {
  it('fails on a tree of the failing fixtures, naming file, line and rule', () => {
    const root = tree(FAILING);
    try {
      const { files, findings } = checkTree(root);
      assert.equal(files.length, FAILING.length);
      assert.equal(new Set(findings.map((f) => f.file)).size, FAILING.length);
      const run = spawnSync(process.execPath, [SCRIPT, '--android', root], { encoding: 'utf8' });
      assert.equal(run.status, 1, run.stderr);
      assert.match(run.stdout, /^android\/applib\/src\/main\/kotlin\/sunshine\/app\/data\/Fixture0\.kt:3: \[layer\] data imports sunshine\.app\.ui\.MainActivity/m);
      assert.match(run.stdout, /finding\(s\) in \d+ of \d+ Kotlin files/);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('passes on a tree of the passing fixtures', () => {
    const root = tree(PASSING);
    try {
      const run = spawnSync(process.execPath, [SCRIPT, '--android', root], { encoding: 'utf8' });
      assert.equal(run.status, 0, run.stdout + run.stderr);
      assert.match(run.stdout, new RegExp(`The boundaries hold: ${PASSING.length} Kotlin files`));
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('passes on the app as it is', () => {
    const run = spawnSync(process.execPath, [SCRIPT, '--android', ANDROID], { encoding: 'utf8' });
    assert.equal(run.status, 0, run.stdout + run.stderr);
  });

  it('refuses an unknown option with exit code 2', () => {
    const run = spawnSync(process.execPath, [SCRIPT, '--fix'], { encoding: 'utf8' });
    assert.equal(run.status, 2);
    assert.match(run.stderr, /usage/);
  });
});
