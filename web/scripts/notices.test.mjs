import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { collectNotices, licenceFiles, packageFolder, parseLock, productionPackages } from './notices.mjs';

const LOCK = `lockfileVersion: '9.0'

settings:
  autoInstallPeers: true

importers:

  .:
    dependencies:
      '@scope/ui':
        specifier: 2.0.0
        version: 2.0.0(runtime@1.5.0)
      runtime:
        specifier: 1.5.0
        version: 1.5.0
    devDependencies:
      bundler:
        specifier: 8.0.0
        version: 8.0.0

packages:

  '@scope/ui@2.0.0':
    resolution: {integrity: sha512-aaa}
    peerDependencies:
      runtime: '>= 1'

  bundler@8.0.0:
    resolution: {integrity: sha512-bbb}
    engines: {node: '>=20'}

snapshots:

  '@scope/core@2.1.0': {}

  '@scope/ui@2.0.0(runtime@1.5.0)':
    dependencies:
      '@scope/core': 2.1.0
      runtime: 1.5.0
    optionalDependencies:
      detect: 0.3.0

  bundler@8.0.0:
    dependencies:
      dev-only: 1.0.0

  detect@0.3.0: {}

  dev-only@1.0.0: {}

  runtime@1.5.0: {}
`;

/** A web folder with the lockfile above and the given installed packages: { 'store folder': { name, files } }. */
function project(installed) {
  const root = mkdtempSync(path.join(tmpdir(), 'notices-'));
  writeFileSync(path.join(root, 'pnpm-lock.yaml'), LOCK);
  for (const [folder, pkg] of Object.entries(installed)) {
    const dir = path.join(root, 'node_modules', '.pnpm', folder, 'node_modules', pkg.name);
    for (const [file, text] of Object.entries(pkg.files)) {
      mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
      writeFileSync(path.join(dir, file), text);
    }
  }
  return root;
}

const manifest = (name, version, license) =>
  JSON.stringify(license === undefined ? { name, version } : { name, version, license });
const INSTALLED = {
  '@scope+ui@2.0.0_runtime@1.5.0': {
    name: '@scope/ui',
    files: { 'package.json': manifest('@scope/ui', '2.0.0', 'MIT'), LICENSE: 'MIT of ui\r\n' },
  },
  '@scope+core@2.1.0': {
    name: '@scope/core',
    files: {
      'package.json': manifest('@scope/core', '2.1.0', 'Apache-2.0'),
      'LICENSE.md': 'Apache of core',
      'codec/LICENSE.codec.md': 'BSD of the codec',
      'codec/deep/LICENSE': 'too deep',
      'node_modules/other/LICENSE': 'of another package',
      'src/license-checker.js': 'no licence',
    },
  },
  'runtime@1.5.0': {
    name: 'runtime',
    files: {
      'package.json': manifest('runtime', '1.5.0', 'ISC'),
      'COPYING.txt': 'ISC of runtime',
      NOTICE: 'Notice of runtime',
    },
  },
  'detect@0.3.0': {
    name: 'detect',
    files: { 'package.json': manifest('detect', '0.3.0'), licence: 'Licence of detect' },
  },
  'bundler@8.0.0': { name: 'bundler', files: { 'package.json': manifest('bundler', '8.0.0', 'MIT') } },
};

test('parseLock reads nested maps with plain and quoted keys', () => {
  const lock = parseLock(LOCK);
  assert.equal(lock.lockfileVersion, '9.0');
  assert.equal(lock.settings.autoInstallPeers, 'true');
  assert.deepEqual(lock.importers['.'].dependencies['@scope/ui'], {
    specifier: '2.0.0',
    version: '2.0.0(runtime@1.5.0)',
  });
  assert.deepEqual(lock.snapshots['@scope/ui@2.0.0(runtime@1.5.0)'].dependencies, {
    '@scope/core': '2.1.0',
    runtime: '1.5.0',
  });
  assert.deepEqual(lock.snapshots['runtime@1.5.0'], {});
  assert.equal(lock.packages['@scope/ui@2.0.0'].peerDependencies.runtime, '>= 1');
});

test('productionPackages follows the production dependencies and leaves the development ones out', () => {
  assert.deepEqual(
    productionPackages(parseLock(LOCK)).map((p) => `${p.name} ${p.version}`),
    ['@scope/core 2.1.0', '@scope/ui 2.0.0', 'detect 0.3.0', 'runtime 1.5.0'],
  );
  assert.throws(() => productionPackages(parseLock('lockfileVersion: 9')), /no importer/);
  assert.throws(
    () => productionPackages(parseLock(LOCK.replace("  '@scope/core@2.1.0': {}\n", ''))),
    /no snapshot of @scope\/core@2\.1\.0/,
  );
});

test('collectNotices gives each production package once, sorted, with its licence texts', () => {
  const root = project(INSTALLED);
  try {
    const { notices, problems } = collectNotices(root);
    assert.deepEqual(problems, []);
    assert.deepEqual(notices, [
      { name: '@scope/core', version: '2.1.0', licence: 'Apache-2.0', text: 'Apache of core\n\nBSD of the codec' },
      { name: '@scope/ui', version: '2.0.0', licence: 'MIT', text: 'MIT of ui' },
      { name: 'detect', version: '0.3.0', licence: '', text: 'Licence of detect' },
      { name: 'runtime', version: '1.5.0', licence: 'ISC', text: 'ISC of runtime\n\nNotice of runtime' },
    ]);
    assert.deepEqual(
      licenceFiles(packageFolder(root, { name: '@scope/core', version: '2.1.0', key: '@scope/core@2.1.0' })).map((f) =>
        path.basename(f),
      ),
      ['LICENSE.md', 'LICENSE.codec.md'],
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('a package without a licence file, with an empty one, or not installed is a problem', () => {
  const { 'detect@0.3.0': _detect, ...rest } = INSTALLED;
  const root = project({
    ...rest,
    'runtime@1.5.0': {
      name: 'runtime',
      files: { 'package.json': manifest('runtime', '1.5.0', 'ISC'), 'README.md': 'no licence here' },
    },
    '@scope+ui@2.0.0_runtime@1.5.0': {
      name: '@scope/ui',
      files: { 'package.json': manifest('@scope/ui', '2.0.0', 'MIT'), LICENSE: '  \n' },
    },
  });
  try {
    const { notices, problems } = collectNotices(root);
    assert.deepEqual(
      notices.map((n) => n.name),
      ['@scope/core'],
    );
    assert.equal(problems.length, 3);
    assert.match(problems[0], /^@scope\/ui@2\.0\.0 has no licence file/);
    assert.match(problems[1], /^detect@0\.3\.0 is not installed/);
    assert.match(problems[2], /^runtime@1\.5\.0 has no licence file/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('the command writes src/generated/notices.json, and fails without writing when a licence is missing', () => {
  const script = fileURLToPath(new URL('./notices.mjs', import.meta.url));
  const run = (...args) => spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' });
  const good = project(INSTALLED);
  const { 'runtime@1.5.0': _runtime, ...withoutRuntime } = INSTALLED;
  const bad = project(withoutRuntime);
  try {
    const ok = run('--root', good);
    assert.equal(ok.status, 0, ok.stderr);
    const written = JSON.parse(readFileSync(path.join(good, 'src', 'generated', 'notices.json'), 'utf8'));
    assert.equal(written.length, 4);
    assert.deepEqual(Object.keys(written[0]), ['name', 'version', 'licence', 'text']);

    const elsewhere = path.join(good, 'out', 'n.json');
    assert.equal(run('--root', good, '--out', elsewhere).status, 0);
    assert.deepEqual(JSON.parse(readFileSync(elsewhere, 'utf8')), written);

    const failing = run('--root', bad);
    assert.equal(failing.status, 1);
    assert.match(failing.stderr, /runtime@1\.5\.0 is not installed/);
    assert.equal(existsSync(path.join(bad, 'src', 'generated', 'notices.json')), false);

    assert.equal(run('--nonsense').status, 2);
    assert.equal(run('--root', path.join(good, 'missing')).status, 2);
  } finally {
    rmSync(good, { recursive: true, force: true });
    rmSync(bad, { recursive: true, force: true });
  }
});

test('the lockfile of this project: every production package is named, no development one', () => {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const names = productionPackages(parseLock(readFileSync(path.join(root, 'pnpm-lock.yaml'), 'utf8'))).map(
    (p) => p.name,
  );
  const manifestOfProject = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
  for (const name of Object.keys(manifestOfProject.dependencies)) assert.ok(names.includes(name), name);
  for (const name of Object.keys(manifestOfProject.devDependencies)) assert.ok(!names.includes(name), name);
  assert.ok(names.includes('@preact/signals-core'), 'a package that a production dependency depends on');
});
