// The tests of vendor-libwebp.mjs: --check finds every way in which the vendored tree can differ
// from its pin. --fetch is shown on a small clone of its own; nothing here uses the network.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { appendFileSync, cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { DEFAULT_ROOT } from '../../tools/spec/lib/cli.mjs';
import { check, FILES, PIN, shims, SOURCES, VENDOR_DIR, VENDOR_JSON, vendor } from './vendor-libwebp.mjs';

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'vendor-libwebp.mjs');
const made = [];
after(() => {
  for (const dir of made) rmSync(dir, { recursive: true, force: true });
});
const temporary = () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'vendor-'));
  made.push(dir);
  return dir;
};
function copy() {
  const root = temporary();
  for (const dir of [VENDOR_DIR, 'ios/Sources/CWebPDecoder', 'ios/Sources/CWebPEncoder']) cpSync(path.join(DEFAULT_ROOT, dir), path.join(root, dir), { recursive: true });
  return root;
}

test('the vendored tree is the pinned one', () => {
  assert.deepEqual(check(DEFAULT_ROOT), []);
  const json = JSON.parse(readFileSync(path.join(DEFAULT_ROOT, VENDOR_JSON), 'utf8'));
  assert.equal(json.tag, 'v1.6.0');
  assert.match(json.commit, /^[0-9a-f]{40}$/);
  assert.equal(Object.keys(json.files).length, FILES.length);
});

test('no source belongs to both targets, and the decoder holds none of the encoder', () => {
  const names = [...SOURCES.CWebPDecoder, ...SOURCES.CWebPEncoder].map((f) => path.basename(f));
  assert.equal(new Set(names).size, names.length);
  assert.deepEqual(SOURCES.CWebPDecoder.filter((f) => f.startsWith('src/enc/') || f.startsWith('sharpyuv/')), []);
});

describe('--check finds', () => {
  const file = `${VENDOR_DIR}/src/dec/vp8l_dec.c`;
  const edit = (root, name, change) => writeFileSync(path.join(root, name), change(readFileSync(path.join(root, name), 'utf8')));
  const cases = [
    ['a changed file', (root) => appendFileSync(path.join(root, file), '\n'), /vp8l_dec\.c: its SHA-256 is/],
    ['a missing file', (root) => rmSync(path.join(root, file)), /vp8l_dec\.c: missing/],
    ['an extra file', (root) => writeFileSync(path.join(root, VENDOR_DIR, 'src/dec/new.c'), ''), /new\.c: not a file that/],
    ['another tag', (root) => edit(root, VENDOR_JSON, (t) => t.replace('"v1.6.0"', '"v1.5.0"')), /tag is "v1\.5\.0"/],
    ['another commit', (root) => edit(root, VENDOR_JSON, (t) => t.replace(PIN.commit, '0'.repeat(40))), /commit is/],
    ['a file without its SHA-256', (root) => edit(root, VENDOR_JSON, (t) => t.replace(/ *"COPYING": "\w+",\n/, '')), /no SHA-256 of COPYING/],
    ['a changed shim', (root) => appendFileSync(path.join(root, 'ios/Sources/CWebPDecoder/vp8l_dec.c'), 'int a;\n'), /CWebPDecoder\/vp8l_dec\.c: differs/],
    ['an extra shim', (root) => writeFileSync(path.join(root, 'ios/Sources/CWebPEncoder/own.c'), ''), /own\.c: a shim of no vendored file/],
    ['no VENDOR.json', (root) => rmSync(path.join(root, VENDOR_JSON)), /VENDOR\.json: missing/],
  ];
  for (const [name, change, finding] of cases) {
    test(name, () => {
      const root = copy();
      assert.deepEqual(check(root), []);
      change(root);
      const findings = check(root);
      assert.equal(findings.length, 1, findings.join('\n'));
      assert.match(findings[0], finding);
      const run = spawnSync('node', [SCRIPT, '--check', '--root', root], { encoding: 'utf8' });
      assert.equal(run.status, 1);
      assert.match(run.stdout, finding);
    });
  }
});

describe('--fetch', () => {
  let clone;
  before(() => {
    clone = temporary();
    execFileSync('git', ['-C', clone, 'init', '--quiet']);
  });
  test('refuses a clone that does not hold the pinned commit, and changes nothing', () => {
    const root = copy();
    assert.throws(() => vendor(root, clone));
    assert.deepEqual(check(root), []);
  });
  test('the shims include the vendored files by their relative path', () => {
    for (const [file, text] of shims()) {
      const included = /#include "(.*)"/.exec(text)[1];
      // The include path of both targets is ios/Vendor/libwebp, two folders above a target's own.
      assert.ok(FILES.includes(path.posix.relative(VENDOR_DIR, path.posix.join(path.posix.dirname(file), included))), file);
    }
  });
  test('one of --check and --fetch', () => {
    assert.equal(spawnSync('node', [SCRIPT]).status, 2);
    assert.equal(spawnSync('node', [SCRIPT, '--check', '--fetch']).status, 2);
  });
});
