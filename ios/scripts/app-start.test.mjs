// The tests of app-start.mjs, and of `sim start` in simulator.mjs with programs in place of Apple's: the
// app is not started while a server can be reached, and what counts as an app that works. That the cut
// holds on a Mac, only CI shows. No test here asks DNS or a server.
import assert from 'node:assert/strict';
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { crc32, deflateSync } from 'node:zlib';
import { DEFAULT_ROOT } from '../../tools/spec/lib/cli.mjs';
import { answers, cutOff, drawnShare, filterRules, foreign, hostsLines, isRunning, isThrownAway, pidOf, reached, serversOf, SOURCES, watch } from './app-start.mjs';
import { simulate } from './simulator.mjs';

const HOSTS = ['tile.opentopomap.org', 'tiles.mapterhorn.com', 'photon.komoot.io'];
const GITHUB = { GITHUB_ACTIONS: 'true', RUNNER_ENVIRONMENT: 'github-hosted' };

/** A PNG of 8 bits a channel from its rows, each written with the filter of its number modulo 5. */
function png(rows, channels = 3) {
  const chunk = (type, body) => {
    const typed = Buffer.concat([Buffer.from(type, 'latin1'), body]);
    const out = Buffer.alloc(typed.length + 8);
    out.writeUInt32BE(body.length, 0);
    typed.copy(out, 4);
    out.writeUInt32BE(crc32(typed), typed.length + 4);
    return out;
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(rows[0].length, 0);
  header.writeUInt32BE(rows.length, 4);
  header.set([8, channels === 4 ? 6 : 2], 8);
  const plain = rows.map((r) => r.flat());
  const lines = plain.map((row, y) => {
    const at = (r, x) => (x < 0 ? 0 : (r?.[x] ?? 0));
    const paeth = (a, b, c) => [a, b, c].toSorted((p, q) => Math.abs(a + b - c - p) - Math.abs(a + b - c - q))[0];
    const guess = [() => 0, (x) => at(row, x - channels), (x) => at(plain[y - 1], x), (x) => (at(row, x - channels) + at(plain[y - 1], x)) >> 1, (x) => paeth(at(row, x - channels), at(plain[y - 1], x), x < channels ? 0 : at(plain[y - 1], x - channels))][y % 5];
    return Buffer.from([y % 5, ...row.map((v, x) => (v - guess(x)) & 255)]);
  });
  return Buffer.concat([Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'), chunk('IHDR', header), chunk('IDAT', deflateSync(Buffer.concat(lines))), chunk('IEND', Buffer.alloc(0))]);
}
const picture = (colour, width = 20, height = 50, channels = 3) => png(Array.from({ length: height }, (_, y) => Array.from({ length: width }, (_, x) => colour(x, y))), channels);
const PAPER = [250, 247, 240];
const EMPTY = picture((x, y) => (y < 5 && x < 9 ? [0, 0, 0] : PAPER));
const DRAWN = picture((x, y) => (y > 30 ? [(x * 13) % 256, (y * 7) % 256, 90] : PAPER));

test('takes the servers from the code of the app', () => {
  assert.deepEqual(serversOf(readFileSync(path.join(DEFAULT_ROOT, SOURCES), 'utf8')), HOSTS);
  assert.throws(() => serversOf('enum Source {\n  static let map = "https://a.org/"\n}'), /3 servers are expected .* not 1: a\.org/);
});

describe('the cut', () => {
  test('changes a machine of GitHub alone', async () => {
    assert.ok(isThrownAway(GITHUB));
    for (const env of [{}, { GITHUB_ACTIONS: 'true' }, { ...GITHUB, RUNNER_ENVIRONMENT: 'self-hosted' }]) {
      assert.equal(isThrownAway(env), false);
      const cut = await cutOff(HOSTS, { env, folder: '/nowhere', resolver: null, root: () => assert.fail('no command as root') });
      assert.deepEqual(cut, { addresses: [], findings: [] });
    }
  });

  test('leads the names to the machine and refuses the addresses they had', async (t) => {
    const folder = mkdtempSync(path.join(os.tmpdir(), 'app-start-'));
    t.after(() => rmSync(folder, { recursive: true }));
    const resolver = { resolve4: async (h) => (h === HOSTS[0] ? ['192.0.2.1'] : ['192.0.2.2', '192.0.2.3']), resolve6: async (h) => (h === HOSTS[1] ? ['2001:db8::1'] : Promise.reject(new Error('none'))) };
    const commands = [];
    const root = (argv, input) => {
      commands.push([argv.join(' '), input]);
      return argv[0] === 'killall' ? 'killall did not work' : null;
    };
    const { addresses, findings } = await cutOff(HOSTS, { env: GITHUB, folder, resolver, root });
    assert.deepEqual(addresses.toSorted(), ['192.0.2.1', '192.0.2.2', '192.0.2.3', '2001:db8::1']);
    assert.deepEqual(findings, ['killall did not work']);
    const rules = path.join(folder, 'pf.conf');
    assert.deepEqual(commands.map((c) => c[0]), ['tee -a /etc/hosts', 'dscacheutil -flushcache', 'killall -HUP mDNSResponder', `pfctl -E -f ${rules}`]);
    assert.equal(commands[0][1], hostsLines(HOSTS));
    assert.equal(readFileSync(rules, 'utf8'), filterRules(addresses));
  });

  test('is a finding when DNS gave nothing to refuse', async () => {
    const none = async () => Promise.reject(new Error('no DNS'));
    const { findings } = await cutOff(HOSTS, { env: GITHUB, folder: '/nowhere', resolver: { resolve4: none, resolve6: none }, root: () => assert.fail('nothing is changed') });
    assert.match(findings[0], /DNS gave no address/);
  });

  test('writes both families, and rules that let everything else pass', () => {
    assert.equal(hostsLines(['a.org']), '127.0.0.1 a.org\n::1 a.org\n');
    assert.equal(filterRules(['192.0.2.1', '2001:db8::1']), 'table <servers> persist { 192.0.2.1, 2001:db8::1 }\nblock return out quick proto { tcp, udp } from any to <servers>\n');
  });

  test('is seen by the names and by the addresses', async () => {
    const lookup = (map) => async (host) => (map[host] ? map[host].map((address) => ({ address })) : Promise.reject(new Error('ENOTFOUND')));
    const off = lookup({ [HOSTS[0]]: ['127.0.0.1', '::1'] });
    assert.deepEqual(await reached(HOSTS, ['192.0.2.1'], { lookup: off, connects: async () => false }), []);
    const left = await reached(HOSTS, ['192.0.2.1', '192.0.2.2'], { lookup: lookup({ [HOSTS[1]]: ['::1', '192.0.2.2'] }), connects: async (to) => to === HOSTS[2] || to === '192.0.2.2' });
    assert.deepEqual(left, [`${HOSTS[1]} still has the address 192.0.2.2`, `${HOSTS[2]} still answers`, '192.0.2.2, an address of the servers, still answers']);
  });

  test('tells an answer from a refusal', async () => {
    const server = net.createServer().listen(0, '127.0.0.1');
    await new Promise((resolve) => server.on('listening', resolve));
    const { port } = server.address();
    assert.equal(await answers('127.0.0.1', port), true);
    await new Promise((resolve) => server.close(resolve));
    assert.equal(await answers('127.0.0.1', port), false);
  });
});

describe('the running app', () => {
  test('reads what simctl, ps and lsof say', () => {
    assert.equal(pidOf('com.sunshine.app: 4711\n'), 4711);
    assert.throws(() => pidOf('An error was encountered'), /gave no process/);
    assert.equal(isRunning('S    /Users/runner/Sunshine.app/Sunshine\n'), true);
    for (const gone of ['', 'Z    (Sunshine)\n', 'S    /usr/bin/login\n']) assert.equal(isRunning(gone), false);
    const lsof = ['COMMAND PID', 'Sunshine 1 r 3u IPv4 0x1 0t0 TCP 127.0.0.1:50000->127.0.0.1:443 (SYN_SENT)', 'Sunshine 1 r 4u IPv6 0x2 0t0 TCP [::1]:50001->[::1]:443 (CLOSED)', 'Sunshine 1 r 5u IPv4 0x3 0t0 UDP *:*', 'Sunshine 1 r 6u IPv4 0x4 0t0 TCP 10.0.0.2:50002->192.0.2.9:443 (SYN_SENT)'];
    assert.deepEqual(foreign(lsof.join('\n'), ['192.0.2.9']), []);
    assert.deepEqual(foreign(lsof.join('\n')), ['192.0.2.9:443']);
    assert.deepEqual(foreign('Sunshine 1 r 6u IPv6 0x4 0t0 TCP [2001:db8::2]:50002->[2001:db8::1]:443 (ESTABLISHED)'), ['[2001:db8::1]:443']);
  });

  test('a picture is empty when only the bars of iOS have another colour', () => {
    assert.equal(drawnShare(EMPTY), 0);
    assert.ok(drawnShare(DRAWN) > 0.3);
    assert.equal(drawnShare(picture((x, y) => [y === 20 ? 9 : 200, 0, 0, 255], 20, 50, 4)).toFixed(3), '0.025');
    assert.throws(() => drawnShare(Buffer.from('no picture')), /no PNG/);
  });

  test('is watched until it has drawn something, ends, or reaches out', async (t) => {
    const folder = mkdtempSync(path.join(os.tmpdir(), 'app-start-'));
    t.after(() => rmSync(folder, { recursive: true }));
    writeFileSync(path.join(folder, 'empty.png'), EMPTY);
    writeFileSync(path.join(folder, 'drawn.png'), DRAWN);
    const times = { lives: 2, draws: 22, second: 1 };
    const app = (change) => ({ isAlive: () => true, connections: () => '', screenshot: () => path.join(folder, 'drawn.png'), ...change });
    assert.equal(await watch(app({}), times), null);
    let shots = 0;
    assert.equal(await watch(app({ screenshot: () => path.join(folder, shots++ === 0 ? 'empty.png' : 'drawn.png') }), times), null);
    assert.equal(shots, 2);
    assert.match(await watch(app({ screenshot: () => path.join(folder, 'empty.png') }), times), /has one colour after 22 s/);
    let looks = 0;
    assert.match(await watch(app({ isAlive: () => ++looks < 2 }), times), /has ended within 2 s/);
    assert.match(await watch(app({ connections: () => 'Sunshine TCP 10.0.0.2:5->192.0.2.9:443' }), times), /a connection to 192\.0\.2\.9:443/);
  });
});

describe('sim start with programs in place of Apple\'s', () => {
  const folder = mkdtempSync(path.join(os.tmpdir(), 'sim-start-'));
  const calls = path.join(folder, 'calls');
  const program = (name, body) => {
    const file = path.join(folder, name);
    writeFileSync(file, `#!/bin/sh\necho "${name} $*" >> "${calls}"\n${body}\n`);
    chmodSync(file, 0o755);
    return file;
  };
  before(() => {
    writeFileSync(path.join(folder, 'Sunshine-simulator.zip'), '');
    writeFileSync(path.join(folder, 'empty.png'), EMPTY);
    writeFileSync(path.join(folder, 'drawn.png'), DRAWN);
  });
  after(() => rmSync(folder, { recursive: true }));

  /** `reach`: what each look at the network finds. */
  const run = async ({ reach = [], screen = 'drawn.png', ps = 'echo "S /x/Sunshine.app/Sunshine"' } = {}) => {
    writeFileSync(calls, '');
    const tools = {
      xcrun: program('xcrun', `case "$*" in
        *"list runtimes"*) echo '{"runtimes": [{"name": "iOS 26.5", "version": "26.5", "isAvailable": true, "identifier": "com.apple.CoreSimulator.SimRuntime.iOS-26-5"}]}' ;;
        *"list devicetypes"*) echo '{"devicetypes": [{"name": "iPhone 17", "identifier": "t17"}]}' ;;
        *"simctl create"*) echo UDID ;;
        *"launch --terminate"*) echo "com.sunshine.app: 4711" ;;
        *"io UDID screenshot"*) cp "${folder}/${screen}" "$5" ;;
      esac`),
      xcodebuild: program('xcodebuild', 'exit 1'),
      ditto: program('ditto', ':'),
      ps: program('ps', ps),
      lsof: program('lsof', 'exit 1'),
    };
    const looks = [...reach];
    const start = { products: folder, folder: path.join(folder, 'start'), cutOff: async () => ({ addresses: [], findings: [] }), reached: async () => looks.shift() ?? [], times: { lives: 1, draws: 1, second: 1 }, pause: 0 };
    const code = await simulate(['start', '--runtime', '26'], tools, start);
    return { code, lines: readFileSync(calls, 'utf8').trim().split('\n').filter((l) => /simctl/.test(l)).map((l) => l.replace('xcrun simctl ', '')) };
  };
  const LAUNCH = 'launch --terminate-running-process UDID com.sunshine.app';

  test('starts the delivered app twice, the second time after another app was in front', async () => {
    const { code, lines } = await run();
    assert.equal(code, 0);
    const steps = lines.filter((l) => /^(install|launch|terminate|delete)/.test(l));
    assert.match(steps[0], /^install UDID .*start\/Sunshine\.app$/);
    assert.deepEqual(steps.slice(1), [LAUNCH, 'launch UDID com.apple.Preferences', 'terminate UDID com.sunshine.app', LAUNCH, 'delete UDID']);
    for (const name of ['first-start', 'second-start']) assert.ok(existsSync(path.join(folder, 'start', `${name}.png`)));
  });

  test('does not start it while a server can be reached, and makes no simulator for it', async () => {
    const { code, lines } = await run({ reach: [['a.org still answers']] });
    assert.deepEqual([code, lines], [1, []]);
  });

  test('looks again right before each start', async () => {
    const { code, lines } = await run({ reach: [[], [], ['a.org still answers']] });
    assert.equal(code, 1);
    assert.equal(lines.filter((l) => l === LAUNCH).length, 1);
  });

  test('fails when the app has ended or shows one colour, and keeps what the system said', async () => {
    for (const broken of [{ ps: 'exit 1' }, { screen: 'empty.png' }]) {
      const { code, lines } = await run(broken);
      assert.equal(code, 1);
      assert.equal(lines.filter((l) => l === LAUNCH).length, 1);
      assert.ok(lines.some((l) => /last-screen-delivered\.png$/.test(l)), lines.join('\n'));
    }
  });
});
