// What the drivers of the spikes share: commands on the Mac, the simulator, the links to the app
// and to Hands, and the measurements. A driver runs on the macOS runner, beside the simulator.
import { spawn } from 'node:child_process';
import { appendFileSync, createWriteStream, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { dirname, join } from 'node:path';

const shared = import.meta.dirname;
const tools = JSON.parse(readFileSync(join(shared, 'tools.json'), 'utf8'));

export const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.length >> 1;
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};
const round = (value) => (Number.isFinite(value) ? Math.round(value * 10) / 10 : null);

/** `n`, the median, the 95th percentile and the largest of durations in ms. */
export function stats(values) {
  if (values.length === 0) return { n: 0, median_ms: null, p95_ms: null, max_ms: null };
  const sorted = [...values].sort((a, b) => a - b);
  const p95 = sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.95) - 1)];
  return { n: values.length, median_ms: round(median(sorted)), p95_ms: round(p95), max_ms: round(sorted.at(-1)) };
}

/** Hands is gone: no further try of the same part makes sense. */
class HandsGone extends Error {}

/** One connected end: JSON messages, each after its length in 4 bytes. */
class Peer {
  constructor(name, socket, hello, onEvent) {
    Object.assign(this, { name, socket, hello, onEvent, waiting: new Map(), count: 0, open: true });
  }
  ask(command, fields, seconds) {
    if (!this.open) return Promise.reject(this.gone());
    const id = ++this.count;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.waiting.delete(id);
        reject(new Error(`${this.name} did not answer "${command}" within ${seconds} s`));
      }, seconds * 1000);
      this.waiting.set(id, { resolve, reject, timer });
      send(this.socket, { ...fields, do: command, id });
    });
  }
  receive(message) {
    if (message.event) return this.onEvent(message);
    const waiter = this.waiting.get(message.id);
    if (!waiter) return;
    this.waiting.delete(message.id);
    clearTimeout(waiter.timer);
    waiter.resolve(message);
  }
  close() {
    this.open = false;
    for (const { reject, timer } of this.waiting.values()) {
      clearTimeout(timer);
      reject(this.gone());
    }
    this.waiting.clear();
  }
  gone() {
    return this.name === 'hands' ? new HandsGone('Hands is not connected') : new Error('the app is not connected');
  }
}

export function send(socket, message) {
  const body = Buffer.from(JSON.stringify(message));
  const head = Buffer.alloc(4);
  head.writeUInt32BE(body.length);
  socket.write(Buffer.concat([head, body]));
}

/** Calls `onMessage` for every whole message that arrives on `socket`. */
export function receive(socket, onMessage) {
  let held = Buffer.alloc(0);
  socket.on('data', (data) => {
    held = Buffer.concat([held, data]);
    while (held.length >= 4) {
      const length = held.readUInt32BE(0);
      if (held.length < 4 + length) return;
      const body = held.subarray(4, 4 + length);
      held = held.subarray(4 + length);
      onMessage(JSON.parse(body.toString('utf8')));
    }
  });
}

export class Rig {
  constructor(spike, folder) {
    const env = process.env;
    this.spike = spike;
    this.folder = folder;
    this.out = env.SPIKE_OUT ?? join(folder, 'out');
    this.work = env.SPIKE_WORK ?? join(folder, 'work');
    this.runner = env.SPIKE_RUNNER ?? 'local';
    this.copy = env.SPIKE_COPY ?? '';
    this.end = Number(env.SPIKE_END ?? 0) * 1000 || Date.now() + 55 * 60_000;
    this.hurry = env.SPIKE_HURRY === '1'; // the dry run on Linux: no pauses
    this.port = Number(env.SPIKE_PORT ?? 8097); // as in Link.swift
    this.peers = { app: null, hands: null };
    this.hellos = { app: [], hands: [] };
    this.closings = [];
    this.events = [];
    this.handsRuns = 0;
    this.wantsHands = false;
    this.bundle = '';
    mkdirSync(this.out, { recursive: true });
    mkdirSync(this.work, { recursive: true });
  }

  // ---- What the run says ----

  log(text) {
    console.log(text);
  }
  /** One measurement: a JSON line in the log and in out/lines.jsonl. */
  line(what, fields = {}) {
    const text = JSON.stringify({
      spike: this.spike, what, ...fields, runner: this.runner, ...(this.copy ? { copy: this.copy } : {}),
    });
    console.log(text);
    appendFileSync(join(this.out, 'lines.jsonl'), `${text}\n`);
  }
  /** Seconds until the run must end by itself, so that its results are still uploaded. */
  left() {
    return (this.end - Date.now()) / 1000;
  }
  sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, this.hurry ? 1 : ms));
  }

  // ---- The order of a run ----

  async main(work) {
    this.server = createServer((socket) => this.connected(socket));
    await new Promise((resolve, reject) => {
      this.server.once('error', reject);
      this.server.listen(this.port, '127.0.0.1', resolve);
    });
    let code = 0;
    try {
      await work();
    } catch (error) {
      this.line('error', { part: 'the whole run', message: String(error.message).slice(0, 2000) });
      code = 1;
    }
    await this.stopHands();
    this.server.close();
    process.exit(code);
  }

  /** One part of a spike: its failure is a line and does not stop the next part. */
  async part(name, work) {
    if (this.left() < 0) return this.line('skipped', { part: name, why: 'no time left' });
    this.log(`== ${name} (${Math.round(this.left() / 60)} min left)`);
    try {
      if (this.wantsHands && !this.peers.hands) await this.startHands();
      await work();
    } catch (error) {
      this.line('error', { part: name, message: String(error.message).slice(0, 2000) });
      if (this.device) await this.shot(`error-${name}`);
    }
  }

  /**
   * Up to `n` tries of `work`; a try that throws is lost. Ends early when `giveUp` tries were
   * lost, after `seconds`, when the run's time is over, or when Hands is gone.
   */
  async series(what, n, work, { giveUp = Number.POSITIVE_INFINITY, seconds = 900 } = {}) {
    const values = [];
    const start = Date.now();
    let tries = 0;
    let lost = 0;
    let gone = null;
    while (tries < n && lost < giveUp && this.left() > 0 && Date.now() - start < seconds * 1000 && !gone) {
      tries += 1;
      try {
        values.push(await work(tries - 1));
      } catch (error) {
        lost += 1;
        this.log(`${what}, try ${tries}: ${String(error.message).slice(0, 500)}`);
        if (error instanceof HandsGone) gone = error;
        else if (lost === 1 && this.device) await this.shot(`first-lost-${what}`);
      }
    }
    if (tries < n) this.log(`${what}: stopped after ${tries} of ${n} tries, ${lost} lost`);
    return { tries, lost, values };
  }

  // ---- Commands on the Mac ----

  /** Runs a command, echoed with its output; never throws. */
  run(command, args, { seconds = 180, quiet = false, cwd, logFile } = {}) {
    this.log(`$ ${[command, ...args].join(' ')}`);
    const start = Date.now();
    return new Promise((resolve) => {
      const child = spawn(command, args, { cwd, stdio: ['ignore', 'pipe', 'pipe'] });
      let out = '';
      const take = (data) => {
        out += data;
        if (logFile) appendFileSync(join(this.out, logFile), data);
      };
      child.stdout.setEncoding('utf8').on('data', take);
      child.stderr.setEncoding('utf8').on('data', take);
      const timer = setTimeout(() => {
        out += `\n[ended after ${seconds} s]`;
        child.kill('SIGKILL');
      }, seconds * 1000);
      const done = (code) => {
        clearTimeout(timer);
        const ms = Date.now() - start;
        const shown = quiet || logFile ? '' : out.trim().slice(0, 3000);
        this.log(`${shown}${shown ? '\n' : ''}  [exit ${code}, ${ms} ms]`);
        resolve({ code, out, ms });
      };
      child.on('error', (error) => {
        out += error.message;
        done(-1);
      });
      child.on('close', (code) => done(code ?? -1));
    });
  }
  async must(command, args, options) {
    const result = await this.run(command, args, options);
    if (result.code !== 0) {
      throw new Error(`${command} ${args.join(' ')}: exit ${result.code}: ${result.out.trim().slice(-600)}`);
    }
    return result;
  }
  simctl(...args) {
    return this.run('xcrun', ['simctl', ...args]);
  }

  /** Downloads a pinned file of tools.json and checks its SHA-256. */
  async fetch(name) {
    const { url, sha256 } = tools[name];
    const file = join(this.work, url.split('/').at(-1));
    await this.must('curl', ['-fsSL', '--retry', '3', '-o', file, url], { seconds: 300 });
    const sum = await this.must('shasum', ['-a', '256', file]);
    if (!sum.out.startsWith(sha256)) throw new Error(`${name}: the download has SHA-256 ${sum.out}, not ${sha256}`);
    return file;
  }

  /** XcodeGen as the pinned binary, without Homebrew. */
  async xcodegen() {
    if (this.generator) return this.generator;
    const start = Date.now();
    const zip = await this.fetch('xcodegen');
    const folder = join(this.work, 'xcodegen-release');
    await this.must('unzip', ['-q', '-o', zip, '-d', folder]);
    const generator = join(folder, 'xcodegen', 'bin', 'xcodegen');
    const version = await this.must(generator, ['--version']);
    this.line('xcodegen', { version: version.out.trim(), pinned: tools.xcodegen.version, ms: Date.now() - start });
    this.generator = generator;
    return generator;
  }

  /** The sources of libwebp for the package s6/Loop. */
  async libwebp() {
    const target = process.env.SPIKE_WEBP ?? join(shared, '..', 's6', 'Loop', 'Sources', 'CWebP');
    if (existsSync(join(target, 'src', 'webp', 'decode.h'))) return;
    const archive = await this.fetch('libwebp');
    const folder = `libwebp-${tools.libwebp.version}`;
    const parts = ['src/dec', 'src/dsp', 'src/enc', 'src/utils', 'src/webp', 'sharpyuv'].map((part) => `${folder}/${part}`);
    await this.must('tar', ['-xzf', archive, '-C', target, '--strip-components', '1', ...parts]);
  }

  /** Generates the project and builds a scheme for the simulator; the whole log is a file. */
  async build({ scheme = 'Spike', configuration = 'Debug', action = 'build-for-testing', folder = this.folder, data = 'dd', name = 'build' } = {}) {
    const generator = await this.xcodegen();
    await this.must(generator, ['generate', '--spec', join(folder, 'project.yml')], { cwd: folder });
    const result = await this.run('xcodebuild', [
      '-project', join(folder, 'Spike.xcodeproj'), '-scheme', scheme, '-configuration', configuration,
      '-derivedDataPath', join(this.work, data), '-destination', 'generic/platform=iOS Simulator',
      'CODE_SIGNING_ALLOWED=NO', action,
    ], { seconds: 1500, logFile: `${name}.log` });
    if (result.code !== 0) {
      const errors = [...new Set(result.out.split('\n').filter((text) => /error:/.test(text)))].slice(0, 40);
      this.log(errors.join('\n'));
      throw new Error(`the build of ${scheme} failed (out/${name}.log): ${errors.slice(0, 8).join(' | ')}`);
    }
    if (folder === this.folder) this.products = join(this.work, data, 'Build', 'Products');
    return result.ms;
  }

  // ---- The simulator ----

  /** The newest iOS runtime that is not for one device alone. */
  async runtime() {
    const list = await this.must('xcrun', ['simctl', 'list', 'runtimes', '-j'], { quiet: true });
    const usable = JSON.parse(list.out).runtimes
      .filter((one) => one.isAvailable !== false && /SimRuntime\.iOS-\d+-\d+$/.test(one.identifier))
      .sort((a, b) => a.version.localeCompare(b.version, 'en', { numeric: true }));
    if (usable.length === 0) throw new Error('no iOS runtime');
    return usable.at(-1);
  }

  /** Creates a simulator of a device type on the newest runtime; throws where they do not fit. */
  async create(type) {
    const runtime = await this.runtime();
    const made = await this.must('xcrun', [
      'simctl', 'create', `Spike ${type}`, `com.apple.CoreSimulator.SimDeviceType.${type}`, runtime.identifier,
    ]);
    return { device: made.out.trim().split('\n').at(-1), runtime };
  }

  /** Creates and boots a simulator and makes it the one that every later call means. */
  async boot(type) {
    const { device, runtime } = await this.create(type);
    const start = Date.now();
    await this.simctl('boot', device);
    await this.must('xcrun', ['simctl', 'bootstatus', device, '-b'], { seconds: 900, quiet: true });
    this.device = device;
    this.type = type;
    this.line('boot', { device: type, ios: runtime.version, ms: Date.now() - start });
  }

  /** Installs every app that the build made, apart from Hands, which xcodebuild installs. */
  async install(configuration = 'Debug') {
    const folder = join(this.products, `${configuration}-iphonesimulator`);
    for (const name of readdirSync(folder)) {
      if (!name.endsWith('.app') || name.includes('Runner')) continue;
      await this.must('xcrun', ['simctl', 'install', this.device, join(folder, name)]);
    }
  }

  async shot(name) {
    const file = join(this.out, `${name.replace(/[^A-Za-z0-9-]+/g, '-')}.png`);
    await this.run('xcrun', ['simctl', 'io', this.device, 'screenshot', file], { seconds: 60, quiet: true });
    return file;
  }

  // ---- The links ----

  connected(socket) {
    let peer = null;
    socket.setNoDelay(true);
    socket.on('error', () => {});
    socket.on('close', () => {
      if (!peer) return;
      peer.close();
      if (this.peers[peer.name] === peer) this.peers[peer.name] = null;
      this.log(`-- ${peer.name} disconnected`);
      for (const closing of this.closings.splice(0)) closing();
    });
    receive(socket, (message) => {
      if (peer) return peer.receive(message);
      peer = new Peer(message.hello, socket, message, (event) => this.events.push(event));
      this.peers[peer.name] = peer;
      this.log(`-- ${peer.name} connected: ${JSON.stringify(message)}`);
      for (const waiter of this.hellos[peer.name]?.splice(0) ?? []) waiter(peer);
    });
  }

  /** The next connection of `name` after this call. */
  nextHello(name, seconds) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`${name} did not connect within ${seconds} s`)), seconds * 1000);
      this.hellos[name].push((peer) => {
        clearTimeout(timer);
        resolve(peer);
      });
    });
  }

  /** A command to the app. */
  async app(command, fields = {}, seconds = 20) {
    if (!this.peers.app) throw new Error('the app is not connected');
    const answer = await this.peers.app.ask(command, fields, seconds);
    if (answer.error) throw new Error(`app ${command}: ${answer.error}`);
    return answer;
  }

  /** A command to Hands; `bundle` is the spike's app unless the command names another. */
  async hands(command, fields = {}, seconds = 90) {
    if (!this.peers.hands) throw new HandsGone('Hands is not connected');
    const answer = await this.peers.hands.ask(command, { bundle: this.bundle, ...fields }, seconds);
    if (answer.error) throw new Error(`hands ${command}: ${answer.error}`);
    if (answer.issues?.length) throw new Error(`hands ${command}: ${answer.issues.join(' | ')}`);
    return answer;
  }

  /** Starts the UI test and waits until it is connected; the first one in a simulator takes minutes. */
  async startHands() {
    this.handsRuns += 1;
    this.wantsHands = true;
    const run = readdirSync(this.products).find((name) => name.endsWith('.xctestrun'));
    const log = `hands-${this.handsRuns}.log`;
    const args = [
      'test-without-building', '-xctestrun', join(this.products, run), '-destination', `id=${this.device}`,
      '-only-testing:Hands/Hands/testServe', '-resultBundlePath', join(this.work, `hands-${Date.now()}.xcresult`),
    ];
    this.log(`$ xcodebuild ${args.join(' ')} > out/${log} &`);
    const start = Date.now();
    const child = spawn('xcodebuild', args, { stdio: ['ignore', 'pipe', 'pipe'] });
    const file = createWriteStream(join(this.out, log));
    child.stdout.pipe(file, { end: false });
    child.stderr.pipe(file, { end: false });
    this.handsProcess = child;
    const hello = this.nextHello('hands', 720);
    hello.catch(() => {});
    const ended = new Promise((_, reject) => {
      child.on('error', reject);
      child.on('exit', (code) => reject(new Error(`xcodebuild ended with ${code} before Hands connected (out/${log})`)));
    });
    ended.catch(() => {});
    const peer = await Promise.race([hello, ended]);
    this.handsSince = Date.now();
    this.line('hands-start', { ms: Date.now() - start, connect_ms: round(peer.hello.connect_ms), run: this.handsRuns });
  }

  async stopHands() {
    const child = this.handsProcess;
    if (!child) return;
    if (this.peers.hands) send(this.peers.hands.socket, { do: 'quit' });
    this.wantsHands = false;
    this.handsProcess = null;
    if (child.exitCode !== null) return;
    await new Promise((resolve) => {
      const timer = setTimeout(() => {
        child.kill('SIGKILL');
        resolve();
      }, 60_000);
      child.on('exit', () => {
        clearTimeout(timer);
        resolve();
      });
    });
  }

  /** Starts the app anew by `simctl launch`; the time runs to its first message. */
  async launchApp(args = [], bundle = this.bundle) {
    this.bundle = bundle;
    const start = Date.now();
    // `simctl launch` alone took 116 s in a simulator that had just booted.
    const hello = this.nextHello('app', 240).then((peer) => ({ peer, ms: Date.now() - start }));
    hello.catch(() => {});
    await this.must('xcrun', ['simctl', 'launch', '--terminate-running-process', this.device, bundle, ...args]);
    const { peer, ms } = await hello;
    return { ms, hello: peer.hello };
  }

  /** Starts the app by a tap on its icon, as a user does. */
  async launchFromIcon(name) {
    await this.hands('home');
    const hello = this.nextHello('app', 60);
    hello.catch(() => {});
    const icon = { in: 'board', type: 'icon', is: name };
    for (let page = 0; ; page += 1) {
      const seen = await this.hands('wait', { ...icon, seconds: 2 });
      if (seen.exists && seen.hittable) break;
      if (page === 5) throw new Error(`no icon ${name} on the Home Screen: ${JSON.stringify(seen)}`);
      await this.hands('swipe', { in: 'board', to: 'left', velocity: 'default' });
    }
    await this.hands('touch', icon);
    return (await hello).hello;
  }

  /** Whether the app's process ends (its link closes) within `seconds`. */
  appEnds(seconds) {
    if (!this.peers.app) return Promise.resolve(true);
    return new Promise((resolve) => {
      const timer = setTimeout(() => resolve(!this.peers.app), this.hurry ? 200 : seconds * 1000);
      const check = () => {
        if (this.peers.app) return this.closings.push(check);
        clearTimeout(timer);
        resolve(true);
      };
      this.closings.push(check);
    });
  }

  /** The next event `name` of the app that it sent after `from` (an index of `events`). */
  async event(name, from, seconds) {
    const end = Date.now() + seconds * 1000;
    while (Date.now() < end) {
      const found = this.events.slice(from).find((event) => event.event === name);
      if (found) return found;
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    throw new Error(`the app did not say "${name}" within ${seconds} s`);
  }

  /** The accessibility tree of the app or of SpringBoard as text, in out/. */
  async tree(name, fields = {}) {
    try {
      const { tree } = await this.hands('tree', fields);
      writeFileSync(join(this.out, `${name}.txt`), tree);
      this.log(`the tree is in out/${name}.txt`);
      return tree;
    } catch (error) {
      this.log(`no tree ${name}: ${error.message}`);
      return '';
    }
  }
}

/** Runs `work` with a rig for the spike in the folder of `url` (`import.meta.url` of its drive.mjs). */
export function drive(spike, url, work) {
  const rig = new Rig(spike, dirname(new URL(url).pathname));
  return rig.main(() => work(rig));
}
