// A Mac with a simulator that does everything right, for the dry run of the drivers on Linux. It
// answers the commands xcrun, xcodebuild, curl and so on, plays the spikes' apps and Hands, and
// speaks the link of rig.mjs. It proves that the drivers run to their end; it says nothing about
// iOS.
import { chmodSync, copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { connect } from 'node:net';
import { basename, dirname, join } from 'node:path';
import { deflateSync } from 'node:zlib';
import { receive, send } from '../shared/rig.mjs';

const tools = JSON.parse(readFileSync(join(import.meta.dirname, '..', 'shared', 'tools.json'), 'utf8'));
const COMMANDS = ['xcrun', 'xcodebuild', 'curl', 'shasum', 'unzip', 'tar', 'sips', 'sw_vers', 'sysctl', 'xcode-select'];

export class FakePhone {
  constructor({ folder, driverPort }) {
    Object.assign(this, { folder, driverPort, devices: 0, hooks: {} });
    this.bin = join(folder, 'bin');
    mkdirSync(this.bin, { recursive: true });
    for (const name of COMMANDS) this.command(join(this.bin, name), name);
    this.reset();
  }
  reset() {
    this.app?.socket.destroy();
    Object.assign(this, {
      app: null, access: 0, accuracy: 0, alert: false, front: 'home', saved: {}, settings: {}, textSize: 'L',
      gestures: [], text: '', anchor: null, window: [0, 0, 820, 1180], screen: [0, 0, 820, 1180], date: 0, keys: [], sessions: 0,
    });
  }
  command(file, name) {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, `#!/bin/bash\nexec "${process.execPath}" "${join(import.meta.dirname, 'fake-cli.mjs')}" ${name} "$@"\n`);
    chmodSync(file, 0o755);
  }
  async listen() {
    this.server = createServer((call, answer) => {
      let body = '';
      call.on('data', (data) => (body += data)).on('end', async () => {
        const { name, args } = JSON.parse(body);
        let out;
        try {
          out = await this[name === 'xcode-select' ? 'xcodeSelect' : name](args);
        } catch (error) {
          out = { code: 70, out: `the fake Mac failed: ${error.stack}` };
        }
        answer.end(JSON.stringify(typeof out === 'string' || out === undefined ? { code: 0, out: out ?? '' } : out));
      });
    });
    await new Promise((resolve) => this.server.listen(0, '127.0.0.1', resolve));
    return this.server.address().port;
  }
  close() {
    this.reset();
    this.server.close();
  }

  // ---- Commands of the Mac ----

  sw_vers() { return '27.0.1\n'; }
  sysctl() { return '3\n'; }
  xcodeSelect() { return '/Applications/Xcode_27.1.app/Contents/Developer\n'; }
  xcodegen(args) { return args[0] === '--version' ? 'Version: 2.49.1\n' : ''; }
  curl(args) {
    writeFileSync(args[args.indexOf('-o') + 1], 'a download');
  }
  shasum(args) {
    const tool = Object.values(tools).find(({ url }) => url.endsWith(basename(args.at(-1))));
    return `${tool.sha256}  ${args.at(-1)}\n`;
  }
  unzip(args) {
    this.command(join(args.at(-1), 'xcodegen', 'bin', 'xcodegen'), 'xcodegen');
  }
  tar(args) {
    if (args[0] === '-czf') writeFileSync(args[1], 'a cache');
    else mkdirSync(join(args[args.indexOf('-C') + 1], 'dd-Empty'), { recursive: true });
  }
  sips(args) {
    if (args[0] === '--matchTo') copyFileSync(args[2], args[4]);
    return '';
  }
  xcodebuild(args) {
    if (args[0] === '-version') return 'Xcode 27.1\nBuild version 27A9275\n';
    if (args[0] === 'test-without-building') return this.hands();
    if (this.hooks.badCode) return { code: 65, out: 'note: one\nApp.swift:7:3: error: no such thing\n** BUILD FAILED **\n' };
    const products = join(args[args.indexOf('-derivedDataPath') + 1], 'Build', 'Products');
    const configuration = args[args.indexOf('-configuration') + 1];
    mkdirSync(join(products, `${configuration}-iphonesimulator`, 'Spike.app'), { recursive: true });
    mkdirSync(join(products, `${configuration}-iphonesimulator`, 'Hands-Runner.app'), { recursive: true });
    writeFileSync(join(products, 'Spike_iphonesimulator27.1-arm64.xctestrun'), '');
    return 'BUILD SUCCEEDED\n';
  }
  xcrun([tool, command, ...rest]) {
    if (tool === 'swift') return 'Apple Swift version 6.4.1 (swiftlang-6.4.1.1 clang-2100.1)\n';
    if (tool !== 'simctl') return { code: 1, out: `no ${tool}` };
    return this[`simctl_${command}`]?.(...rest) ?? '';
  }
  simctl_list(...what) {
    if (!what.includes('-j')) return 'the lists\n';
    const one = (version, identifier) => ({ version, platform: 'iOS', isAvailable: true, identifier: `com.apple.CoreSimulator.SimRuntime.${identifier}` });
    return JSON.stringify({ runtimes: [one('27.2', 'iOS-27-2'), one('27.2', 'iOS-27-2-iPhone19-4'), one('27.0', 'iOS-27-0'), one('27.2', 'tvOS-27-2')] });
  }
  simctl_create(name) {
    this.devices += 1;
    if (this.hooks.noDevice?.(name)) return { code: 1, out: 'Incompatible device\n' };
    return `DEVICE-${this.devices}\n`;
  }
  simctl_boot() { this.reset(); }
  simctl_launch(...args) {
    if (args.includes('com.apple.Preferences')) {
      this.front = 'settings, front page';
      return;
    }
    if (args[0] === '--terminate-running-process') this.end();
    const [, bundle, ...rest] = args.filter((arg) => arg !== '--terminate-running-process');
    this.start(bundle, rest.includes('--discard-restoration'));
  }
  simctl_terminate() { this.end(); }
  simctl_privacy(device, command) {
    this.access = { grant: 4, revoke: 2, reset: 0 }[command];
    this.accuracy = 0;
    if (command === 'revoke' && this.hooks.revokeEnds) this.end();
  }
  simctl_ui(device, what, value) {
    if (what === 'increase_contrast') this.settings.DarkenSystemColors = value === 'enabled';
    else {
      const names = value.startsWith('accessibility-') ? ['Accessibility', value.slice(14)] : ['', value];
      this.textSize = names[0] + names[1].split('-').map((part) => (part === 'extra' ? 'X' : part[0].toUpperCase())).join('');
    }
  }
  simctl_spawn(device, tool, verb, domain, key, type, value) {
    if (tool === 'defaults' && !this.hooks.deaf?.(key)) this.settings[key] = value === 'true';
  }
  simctl_io(device, what, file) {
    this.picture ??= png(1300, 2000, this.hooks.shift ?? 0);
    writeFileSync(file, this.picture);
  }

  // ---- The apps ----

  start(bundle, discard) {
    if (this.app) {
      this.front = 'app';
      return;
    }
    const name = bundle.split('.').at(-1);
    const count = discard ? 0 : (this.saved[name] ?? 0);
    if (!(name in this.saved)) this.sessions += 1;
    const app = { name, count, socket: connect(this.driverPort, '127.0.0.1') };
    this.app = app;
    this.front = 'app';
    receive(app.socket, (message) => {
      const answer = this[`app_${name}`]?.(message, app) ?? this.app_any(message);
      send(app.socket, { ...answer, id: message.id });
    });
    app.socket.on('error', () => {});
    send(app.socket, { hello: 'app', bundle, pid: 1, connect_ms: 1.5, access: this.access, accuracy: this.accuracy, count, session: `S${this.sessions}` });
  }
  end() {
    this.app?.socket.end();
    this.app = null;
    this.alert = false;
  }
  app_any(message) {
    return message.do === 'ping' ? {} : { error: `unknown command ${message.do}` };
  }
  app_links({ do: command, ...message }) {
    if (command === 'gestures') return { gestures: this.gestures.splice(0) };
    if (command === 'field') return { text: this.text, focused: true };
    if (command === 'clear') this.text = '';
    if (command === 'anchor') this.anchor = message;
    if (command === 'fresh') return { window_ms: 40.5 };
    return {};
  }
  app_pixels({ do: command, whole }) {
    const samples = [
      { name: 'Paper', kind: 'colour', x: 10, y: 10, rgb: [20, 32, 43] },
      { name: 'tile', kind: 'map', x: 20, y: 30, rgb: [20, 32, 43] },
      { name: 'blend', kind: 'blend', x: 5, y: 5, rgb: [20, 32, 44] },
    ];
    if (command === 'samples') return { samples, scale: 3 };
    return { ms_drawn: 80, colours: whole ? samples.map(() => [20, 32, 43]) : [], space: 'sRGB', drawn: true, size: [1206, 2622] };
  }
  app_where({ do: command }) {
    if (command === 'ask') this.alert = this.access === 0;
    if (command === 'settings') this.front = this.hooks.linkToFrontPage ? 'settings, front page' : 'settings';
    return { access: this.access, accuracy: this.accuracy };
  }
  app_activity({ do: command }, app) {
    if (command === 'add') app.count += 1;
    if (command === 'destroy') delete this.saved[app.name];
    return { count: app.count, refusal: '' };
  }
  app_storage(message, app) {
    return this.app_activity(message, app);
  }
  app_device({ do: command, date }) {
    if (command === 'show') this.date = date ?? 0;
    if (command === 'date') return { date: this.date };
    if (command === 'keys') return { keys: this.keys.splice(0), first: true };
    return {
      textSize: `UICTContentSizeCategory${this.textSize}`, body: 17, reduceMotion: this.settings.ReduceMotionEnabled ?? false,
      boldText: this.settings.EnhancedTextLegibilityEnabled ?? false, increaseContrast: this.settings.DarkenSystemColors ?? false,
      window: this.window, screen: this.screen,
    };
  }
  app_timing({ do: command }, app) {
    if (command !== 'measure') return {};
    for (const [what, check, median, bound] of [
      ['altitude', 5677686.13281, 0.0001, 0.1], ['horizon', 24.54178, 40, 300], ['horizon on one thread', 24.54178, 60, 300], ['overlay day', 41.66314, 5000, 110000],
    ]) {
      const line = { what, runs: 10, median_ms: median, min_ms: median, max_ms: median * 1.2, spread: 1.2, bound_ms: bound, check };
      send(app.socket, { event: 'measured', line: JSON.stringify(line) });
    }
    send(app.socket, { event: 'done' });
    return {};
  }

  // ---- Hands ----

  /** The UI test: stays until the driver says `quit`. */
  hands() {
    return new Promise((resolve) => {
      const socket = connect(this.driverPort, '127.0.0.1');
      socket.on('error', () => {});
      send(socket, { hello: 'hands', connect_ms: 2.5 });
      const end = () => {
        socket.end();
        resolve('TEST EXECUTE SUCCEEDED\n');
      };
      receive(socket, (message) => {
        if (message.do === 'quit') return end();
        const answer = this[`hands_${message.do}`]?.(message) ?? {};
        send(socket, { ...answer, id: message.id, issues: answer.issues ?? [], ms: 1 });
      });
    });
  }
  gesture(points, fingers = 1) {
    this.gestures.push({ fingers, start: points[0], end: points.at(-1), how: 'up', samples: 3, ms: 50, centres: fingers === 2 ? points : [] });
  }
  hands_tap({ in: place, x, y }) {
    if (this.alert && place === 'board') this.accuracy = this.accuracy === 0 ? 1 : 0;
    else if (this.front === 'settings') this.accuracy = this.accuracy === 0 ? 1 : 0;
    else this.gesture([[x, y]]);
  }
  hands_drag({ in: place, x, y, toX, toY }) {
    if (place !== 'board') return this.gesture([[x, y], [toX, toY]]);
    if (this.app?.name === 'device') this.window = [0, 0, toX + 15, toY + 15];
    else this.front = 'switcher';
  }
  hands_pinch() {
    if (this.anchor.kind === 'view') return { error: 'no such element' };
    this.gesture([[this.anchor.x + 1, this.anchor.y], [this.anchor.x + 1, this.anchor.y]], 2);
  }
  hands_type({ text }) { this.text += text; }
  hands_key({ key, shift }) {
    const code = { Tab: 43, Enter: 40, Space: 44, Escape: 41, Backspace: 42, ArrowLeft: 80, ArrowRight: 79, ArrowUp: 82, ArrowDown: 81 }[key];
    this.keys.push({ code: code ?? 0, shift, text: key });
  }
  hands_tree() { return { tree: 'Application\n' }; }
  hands_home() {
    if (this.app && this.front === 'app') {
      this.saved[this.app.name] = this.app.count;
      if (this.app.name === 'activity') send(this.app.socket, { event: 'saved', count: this.app.count });
    }
    this.front = 'home';
  }
  hands_rotate({ to }) {
    this.screen = to === 'landscape' ? [0, 0, 1180, 820] : [0, 0, 820, 1180];
    this.window = this.screen;
  }
  hands_wheel({ index, to }) {
    const date = new Date(this.date * 1000);
    if (index === 0) date.setUTCHours(Number(to));
    else date.setUTCMinutes(Number(to));
    this.date = date.getTime() / 1000;
  }
  hands_snapshot() {
    if (!this.alert) return { elements: Array.from({ length: 120 }, (_, index) => ({ type: 'text', identifier: `label-${index}`, label: '', frame: [0, 0, 1, 1] })) };
    return {
      elements: [
        { type: 'text', label: 'Allow?', identifier: '', frame: [60, 250, 280, 60] },
        { type: 'button', label: 'Allow Once', identifier: '', frame: [60, 480, 280, 44] },
      ],
    };
  }
  hands_look() { return { exists: true, hittable: true, value: '12', label: '', frame: [0, 0, 10, 10] }; }
  hands_wait({ type, has }) {
    const seen = { exists: true, hittable: true, label: has ?? '', frame: [50, 200, 300, 400] };
    if (type === 'alert' && !this.alert) return { exists: false };
    if (has === 'Location' && this.front !== 'settings') return { exists: false };
    if (has?.startsWith('card:') && this.front !== 'switcher') return { exists: false };
    return seen;
  }
  hands_swipe({ has }) {
    if (!has?.startsWith('card:')) return { exists: true };
    if (!this.hooks.closeKeeps) delete this.saved[this.app.name];
    this.end();
    return { exists: true };
  }
  hands_touch({ type, is, has }) {
    if (type === 'icon') this.start(`com.sunshine.spike.${is.replace('Spike', '').toLowerCase()}`, false);
    else if (is === 'SpikeWhere') this.front = 'settings';
    else if (this.alert && has === 'Precise') return { exists: false };
    else if (this.alert) {
      this.access = has === 'Don' ? 2 : 4;
      this.alert = false;
    } else if (/December|January/.test(has ?? '')) {
      const [month, day] = has.split(' ');
      this.date = Date.UTC(month === 'December' ? 2025 : 2026, month === 'December' ? 11 : 0, Number(day), 12) / 1000;
    }
    return { exists: true };
  }
}

/** A PNG in one colour, [20, 32, 43] with every channel moved by `shift`, RGBA in 8 bit. */
export function png(width, height, shift = 0) {
  const chunk = (type, body) => {
    const head = Buffer.alloc(8);
    head.writeUInt32BE(body.length);
    head.write(type, 4, 'latin1');
    return Buffer.concat([head, body, Buffer.alloc(4)]); // the reader does not check the CRC
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 6, 0, 0, 0], 8);
  const row = Buffer.alloc(width * 4 + 1);
  for (let x = 0; x < width; x += 1) row.set([20 + shift, 32 + shift, 43 + shift, 255], 1 + x * 4);
  const rows = deflateSync(Buffer.concat(Array.from({ length: height }, () => row)));
  return Buffer.concat([Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'), chunk('IHDR', header), chunk('IDAT', rows), chunk('IEND', Buffer.alloc(0))]);
}

