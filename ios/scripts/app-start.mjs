// What `node ios/scripts/run.mjs sim start` needs beside the simulator (design D7.1): the delivered app
// alone, without the harness, starts and shows its screen while it cannot reach the map servers. Every
// scenario runs the harness app, so this is the only check that the app a user gets starts at all.
// simulator.mjs makes the simulator and calls this. Trust-critical (QA-8).
//
// The delivered app knows no other servers than the real ones, and a test never calls those (QA-6). A
// simulator has no switch for its network: it uses the Mac's. So CI's machine, which GitHub throws away
// after the job, is cut off from the three servers in two ways:
//   - their names lead to the machine itself (/etc/hosts), where nothing listens;
//   - the packet filter refuses the addresses that the names had before. Needed beside the first, because
//     iOS also takes addresses from a name's HTTPS record in DNS, which /etc/hosts does not hide;
//     tiles.mapterhorn.com has one.
// Nothing is changed on any other machine: a Mac that is offline by itself passes the check too. Before
// each start `reached` looks whether a server answers, and the app is not started if one does. While the
// app runs, `foreign` looks at its connections.

import { spawnSync } from 'node:child_process';
import dns from 'node:dns/promises';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { inflateSync } from 'node:zlib';

/** Where the app names its servers (SRC-1). */
export const SOURCES = 'ios/Sources/SunshineData/Scheduler.swift';
const SERVERS = 3;

/** The hosts of the app's servers, from the text of SOURCES. */
export function serversOf(source) {
  const block = /enum Source \{([\s\S]*?)\n\}/.exec(source)?.[1] ?? '';
  const hosts = [...block.matchAll(/static let \w+ = "https:\/\/([^/"]+)\//g)].map((m) => m[1]);
  if (new Set(hosts).size !== SERVERS) throw new Error(`${SOURCES}: ${SERVERS} servers are expected in "enum Source", not ${hosts.length}: ${hosts.join(', ')}`);
  return hosts;
}

// --- the cut -----------------------------------------------------------------------------------

/** Both families: a name with the IPv4 line alone is still asked for its IPv6 address. */
export const hostsLines = (hosts) => hosts.flatMap((h) => [`127.0.0.1 ${h}`, `::1 ${h}`]).map((l) => `${l}\n`).join('');

/** The packet filter's rules; what no rule names passes. */
export const filterRules = (addresses) => `table <servers> persist { ${addresses.join(', ')} }\nblock return out quick proto { tcp, udp } from any to <servers>\n`;

/** Whether this machine is one of GitHub's own, which nobody uses after the job. */
export const isThrownAway = (env = process.env) => env.GITHUB_ACTIONS === 'true' && env.RUNNER_ENVIRONMENT === 'github-hosted';

function asRoot(argv, input) {
  console.log(`$ sudo ${argv.join(' ')}`);
  const r = spawnSync('sudo', argv, { input, encoding: 'utf8', timeout: 60_000 });
  return r.status === 0 ? null : `sudo ${argv.join(' ')} ended with ${r.status ?? r.error?.message}: ${r.stderr}`;
}

/** The addresses that DNS gives for the hosts; it does not read /etc/hosts. */
async function addressesOf(hosts, resolver = dns) {
  const answers = await Promise.allSettled(hosts.flatMap((h) => [resolver.resolve4(h), resolver.resolve6(h)]));
  return [...new Set(answers.flatMap((a) => (a.status === 'fulfilled' ? a.value : [])))];
}

/**
 * Cuts a machine that is thrown away off from the hosts: { addresses, findings }, the addresses they had
 * and what did not work. `folder` takes the file of the rules. `root` runs a command as root and gives
 * what went wrong, or null.
 */
export async function cutOff(hosts, { folder, env = process.env, resolver = dns, root = asRoot } = {}) {
  if (!isThrownAway(env)) {
    console.log("not one of GitHub's machines: its network stays as it is");
    return { addresses: [], findings: [] };
  }
  const addresses = await addressesOf(hosts, resolver);
  if (addresses.length === 0) return { addresses, findings: ['DNS gave no address of any server, so the packet filter would have nothing to refuse'] };
  const rules = path.join(folder, 'pf.conf');
  mkdirSync(folder, { recursive: true });
  writeFileSync(rules, filterRules(addresses));
  const findings = [
    root(['tee', '-a', '/etc/hosts'], hostsLines(hosts)),
    root(['dscacheutil', '-flushcache']),
    root(['killall', '-HUP', 'mDNSResponder']),
    root(['pfctl', '-E', '-f', rules]),
  ].filter((f) => f !== null);
  return { addresses, findings };
}

export const isLoopback = (address) => /^(127\.|::1$|::ffff:127\.)/.test(address);

/** Whether something answers at an address; a refusal and silence are both a no. */
export function answers(host, port = 443, ms = 5000) {
  return new Promise((resolve) => {
    const socket = net.connect({ host, port });
    const end = (yes) => {
      socket.destroy();
      resolve(yes);
    };
    socket.setTimeout(ms, () => end(false));
    socket.on('connect', () => end(true));
    socket.on('error', () => end(false));
  });
}

/** How a server can still be reached, a line each: the app may start only when there is none. */
export async function reached(hosts, addresses, { lookup = dns.lookup, connects = answers } = {}) {
  const byName = hosts.map(async (host) => {
    const found = await lookup(host, { all: true }).catch(() => []);
    const real = found.map((a) => a.address).filter((a) => !isLoopback(a));
    if (real.length > 0) return `${host} still has the address ${real.join(', ')}`;
    return (await connects(host)) ? `${host} still answers` : null;
  });
  const byAddress = addresses.map(async (a) => ((await connects(a)) ? `${a}, an address of the servers, still answers` : null));
  return (await Promise.all([...byName, ...byAddress])).filter((f) => f !== null);
}

// --- the running app --------------------------------------------------------------------------

/** The process number in what `simctl launch` says, such as `com.sunshine.app: 4711`. */
export function pidOf(output) {
  const m = /^\S+: (\d+)\s*$/m.exec(output);
  if (!m) throw new Error(`simctl launch gave no process: ${output}`);
  return Number(m[1]);
}

/** Whether `ps -o stat= -o comm=` shows the app, and not only what is left of it until its parent has asked. */
export const isRunning = (ps) => /^\s*[^Z\s]\S*\s.*Sunshine/.test(ps);

/**
 * The connections in `lsof -nP -i`'s output that lead off the machine. One to an address that the packet
 * filter refuses is an attempt that reached nothing.
 */
export function foreign(lsof, refused = []) {
  const address = (to) => to.replace(/:\d+$/, '').replace(/^\[|\]$/g, '');
  return lsof.split('\n').map((l) => /\S->(\S+)/.exec(l)?.[1]).filter((to) => to && !isLoopback(address(to)) && !refused.includes(address(to)));
}

/** The picture's rows without their filters: { width, height, step, rows }, `step` bytes a pixel. */
function pixels(png) {
  if (png.toString('latin1', 1, 4) !== 'PNG') throw new Error('the screenshot is no PNG');
  let header = null;
  const data = [];
  for (let at = 8; at < png.length; at += 12 + png.readUInt32BE(at)) {
    const type = png.toString('latin1', at + 4, at + 8);
    const body = png.subarray(at + 8, at + 8 + png.readUInt32BE(at));
    if (type === 'IHDR') header = { width: body.readUInt32BE(0), height: body.readUInt32BE(4), depth: body[8], colour: body[9], interlaced: body[12] };
    if (type === 'IDAT') data.push(body);
  }
  const channels = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[header?.colour];
  if (!channels || header.depth < 8 || header.interlaced) throw new Error(`cannot read this kind of PNG: ${JSON.stringify(header)}`);
  const step = (channels * header.depth) / 8;
  const line = header.width * step;
  const raw = inflateSync(Buffer.concat(data));
  const rows = [];
  let above = Buffer.alloc(line);
  for (let y = 0; y < header.height; y++) {
    const filter = raw[y * (line + 1)];
    const row = Buffer.from(raw.subarray(y * (line + 1) + 1, (y + 1) * (line + 1)));
    for (let x = 0; filter > 0 && x < line; x++) {
      const left = x >= step ? row[x - step] : 0;
      const up = above[x];
      const corner = x >= step ? above[x - step] : 0;
      const [a, b, c] = [Math.abs(up - corner), Math.abs(left - corner), Math.abs(left + up - 2 * corner)];
      row[x] += [0, left, up, (left + up) >> 1, a <= b && a <= c ? left : b <= c ? up : corner][filter];
    }
    rows.push(row);
    above = row;
  }
  return { width: header.width, step, rows };
}

/** The status bar and the bar of the Home gesture are iOS's own: they are there above an empty app too. */
const APP_PART = [0.1, 0.9];

/** The share of the pixels in the app's part of a screenshot that have not its commonest colour. */
export function drawnShare(png) {
  const { width, step, rows } = pixels(png);
  const own = rows.slice(Math.floor(rows.length * APP_PART[0]), Math.ceil(rows.length * APP_PART[1]));
  const counts = new Map();
  for (const row of own) {
    for (let x = 0; x < width; x++) {
      const colour = row.toString('latin1', x * step, (x + 1) * step);
      counts.set(colour, (counts.get(colour) ?? 0) + 1);
    }
  }
  return 1 - Math.max(...counts.values()) / (own.length * width);
}

/** Below it the screen counts as empty. The search field, the panel and the tape alone cover far more. */
const DRAWN = 0.01;

/**
 * Watches an app that has just started; gives what is wrong, or null. It must live for `lives` s, reach
 * nothing, and then have drawn something, for which a slow Mac gets `draws` s in all.
 * `app`: { isAlive(), connections(), screenshot() }: what lsof says, and the picture's file. `refused`: the
 * addresses that the packet filter refuses.
 */
export async function watch(app, { lives = 20, draws = 120, second = 1000, refused = [] } = {}) {
  for (let s = 1; ; s++) {
    await new Promise((resolve) => setTimeout(resolve, second));
    if (!app.isAlive()) return `the app has ended within ${s} s of its start`;
    const to = foreign(app.connections(), refused);
    if (to.length > 0) return `the app has a connection to ${to.join(', ')}, although it must reach nothing`;
    if (s < lives || (s - lives) % 10 !== 0) continue;
    const share = drawnShare(readFileSync(app.screenshot()));
    console.log(`  after ${s} s it lives, and ${(share * 100).toFixed(1)} % of its screen has another colour than the commonest`);
    if (share >= DRAWN) return null;
    if (s >= draws) return `the app's screen has one colour after ${s} s`;
  }
}
