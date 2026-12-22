// S5, device and toolchain, on both runners: what the runner has, which of the device's settings
// the host can change, the iPad's windows, the system's pickers and hardware keys by Hands, and
// how long a build takes.
import { rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { drive, stats } from '../shared/rig.mjs';

const APP = 'com.sunshine.spike.device';
/** The device type of each window of design D7.3, and the 393 x 852 pt of STEPS 7.6. */
const WINDOWS = {
  '402x874': 'iPhone-17', '440x956': 'iPhone-17-Pro-Max', '393x852': 'iPhone-16',
  '375x667': 'iPhone-SE-3rd-generation', '820x1180': 'iPad-A16',
};
/** The names of simctl and of UIKit for the text sizes, from the smallest. */
const TEXT_SIZES = [
  ['extra-small', 'XS'], ['small', 'S'], ['medium', 'M'], ['large', 'L'], ['extra-large', 'XL'],
  ['extra-extra-large', 'XXL'], ['extra-extra-extra-large', 'XXXL'], ['accessibility-medium', 'AccessibilityM'],
  ['accessibility-large', 'AccessibilityL'], ['accessibility-extra-large', 'AccessibilityXL'],
  ['accessibility-extra-extra-large', 'AccessibilityXXL'], ['accessibility-extra-extra-extra-large', 'AccessibilityXXXL'],
];
/** Step 86's keys with what the app must see: a HID usage, or the character. */
const KEYS = [
  ['Tab', { code: 43 }], ['Shift+Tab', { code: 43, shift: true }], ['Enter', { code: 40 }], ['Space', { code: 44 }],
  ['Escape', { code: 41 }], ['Backspace', { code: 42 }], ['ArrowLeft', { code: 80 }], ['ArrowRight', { code: 79 }],
  ['ArrowUp', { code: 82 }], ['ArrowDown', { code: 81 }], ['+', { text: '+' }], ['=', { text: '=' }], ['-', { text: '-' }],
];
const NOON = Date.UTC(2025, 11, 21, 12) / 1000;

await drive('S5', import.meta.url, async (rig) => {
  await rig.part('versions', () => versions(rig));
  await rig.part('device types', () => deviceTypes(rig));
  await rig.part('build times', () => buildTimes(rig));

  await Promise.all([rig.boot('iPhone-17'), rig.build()]);
  await rig.install();
  rig.bundle = APP;
  await rig.startHands();
  await rig.launchApp();
  await rig.part('text size', () => textSizes(rig));
  await rig.part('reduce motion', () => setting(rig, 'reduce motion', 'reduceMotion', [
    byDefaults(rig, 'ReduceMotionEnabled', 'com.apple.accessibility.cache.reduce.motion'),
  ]));
  await rig.part('bold text', () => setting(rig, 'bold text', 'boldText', [
    byDefaults(rig, 'EnhancedTextLegibilityEnabled', 'com.apple.accessibility.cache.enhance.text.legibility'),
  ]));
  await rig.part('increase contrast', () => setting(rig, 'increase contrast', 'increaseContrast', [
    ['simctl ui', (on) => rig.simctl('ui', rig.device, 'increase_contrast', on ? 'enabled' : 'disabled')],
    byDefaults(rig, 'DarkenSystemColors', 'com.apple.accessibility.cache.darken.system.colors'),
  ]));
  await rig.part('picker wheels', () => wheels(rig));
  await rig.part('picker calendar', () => calendar(rig));
  await rig.part('hardware keys', () => hardwareKeys(rig));

  await rig.stopHands();
  await rig.simctl('shutdown', rig.device);
  await rig.part('iPad windows', async () => {
    await rig.boot('iPad-A16');
    await rig.install();
    await rig.startHands();
    await rig.launchApp();
    await iPadWindows(rig);
  });
  await rig.stopHands();
  await rig.part('the small iPhone', async () => {
    await rig.simctl('shutdown', rig.device);
    await rig.boot(WINDOWS['375x667']);
    await rig.install();
    await rig.launchApp();
    rig.line('small-iphone', { ...(await rig.app('device')) });
  });
});

async function versions(rig) {
  const xcode = (await rig.run('xcodebuild', ['-version'])).out;
  const swift = (await rig.run('xcrun', ['swift', '--version'])).out;
  const list = await rig.run('xcrun', ['simctl', 'list', 'devicetypes', 'runtimes'], { quiet: true });
  writeFileSync(join(rig.out, 'simctl-list.txt'), list.out);
  rig.line('versions', {
    xcode: /Xcode (\S+)/.exec(xcode)?.[1], build: /Build version (\S+)/.exec(xcode)?.[1],
    swift: /Swift version (\d+(?:\.\d+)*)/.exec(swift)?.[1], macos: (await rig.run('sw_vers', ['-productVersion'])).out.trim(),
  });
}

async function deviceTypes(rig) {
  for (const [window, type] of Object.entries(WINDOWS)) {
    try {
      const { device, runtime } = await rig.create(type);
      rig.line('device', { window, type, available: true, ios: runtime.version });
      await rig.simctl('delete', device);
    } catch (error) {
      rig.line('device', { window, type, available: false, why: error.message.slice(-300) });
    }
  }
}

/** Cold, and again as with DerivedData from CI's cache: unpacked, beside freshly written sources. */
async function buildTimes(rig) {
  await rig.libwebp();
  const folder = join(rig.folder, 'builds');
  for (const [scheme, of] of [['Empty', 'an empty app'], ['WebP', 'the package with libwebp']]) {
    const data = `dd-${scheme}`;
    const options = { scheme, folder, data, configuration: 'Release', action: 'build' };
    const cold = await rig.build({ ...options, name: `build-${scheme}-cold` });
    const cache = join(rig.work, `${data}.tar.gz`);
    const pack = await rig.must('tar', ['-czf', cache, '-C', rig.work, data], { seconds: 300 });
    rmSync(join(rig.work, data), { recursive: true, force: true });
    await rig.must('find', [folder, join(rig.folder, '..', 's6', 'Loop', 'Sources'), '-type', 'f', '-exec', 'touch', '{}', '+']);
    const unpack = await rig.must('tar', ['-xzf', cache, '-C', rig.work], { seconds: 300 });
    const cached = await rig.build({ ...options, name: `build-${scheme}-cached` });
    rig.line('build', {
      of, cold_ms: cold, cached_ms: cached, pack_ms: pack.ms, unpack_ms: unpack.ms, cache_mb: Math.round(statSync(cache).size / 1e6),
    });
  }
}

/** What the app says of a setting once it is `wanted`, or after 3 s. */
async function reported(rig, field, wanted) {
  const end = Date.now() + (rig.hurry ? 100 : 3000);
  let now = (await rig.app('device'))[field];
  while (now !== wanted && Date.now() < end) {
    await rig.sleep(200);
    now = (await rig.app('device'))[field];
  }
  return now;
}

async function textSizes(rig) {
  const bodies = {};
  const series = await rig.series('text size', TEXT_SIZES.length, async (index) => {
    const [name, category] = TEXT_SIZES[index];
    await rig.must('xcrun', ['simctl', 'ui', rig.device, 'content_size', name]);
    const now = await reported(rig, 'textSize', `UICTContentSizeCategory${category}`);
    bodies[name] = (await rig.app('device')).body;
    if (now !== `UICTContentSizeCategory${category}`) throw new Error(`the app has ${now} for ${name}`);
  });
  await rig.simctl('ui', rig.device, 'content_size', 'large');
  rig.line('setting', { name: 'text size', way: 'simctl ui', tries: series.tries, worked: series.values.length, body_pt: bodies });
}

/** A setting of com.apple.Accessibility, written in the simulator, and the notification of it. */
function byDefaults(rig, key, notification) {
  return ['defaults', async (on) => {
    await rig.simctl('spawn', rig.device, 'defaults', 'write', 'com.apple.Accessibility', key, '-bool', on ? 'true' : 'false');
    await rig.simctl('spawn', rig.device, 'notifyutil', '-p', notification);
  }];
}

/** 10 changes, on and off in turn, by the first way that the running app hears of. */
async function setting(rig, name, field, ways) {
  let best = { worked: -1 };
  for (const [way, change] of ways) {
    const series = await rig.series(`${name} by ${way}`, 10, async (index) => {
      const on = index % 2 === 0;
      await change(on);
      const now = await reported(rig, field, on);
      if (now !== on) throw new Error(`the app says ${now} for ${on}`);
    }, { giveUp: 2 });
    if (series.values.length > best.worked) best = { way, tries: series.tries, worked: series.values.length };
    if (series.lost === 0) break;
    // Not live: does a new start of the app hear of it?
    await change(true);
    await rig.launchApp();
    rig.line('setting-after-restart', { name, way, on: (await rig.app('device'))[field] });
    await change(false);
    await rig.launchApp();
  }
  rig.line('setting', { name, ...best });
}

async function wheels(rig) {
  await rig.app('show', { what: 'wheels', date: NOON });
  await rig.sleep(1000);
  await rig.shot('wheels');
  await rig.tree('wheels-tree');
  for (const index of [0, 1]) rig.log(`wheel ${index}: ${JSON.stringify(await rig.hands('look', { type: 'wheel', index }))}`);
  // How a value is written, which the first pick finds out.
  const forms = [(n) => `${n}`, (n) => `${n}`.padStart(2, '0'), (n, unit) => (unit === 0 ? `${n} o’clock` : `${n} minutes`)];
  let form = null;
  for (const candidate of forms) {
    const found = await rig.series('the form of a wheel’s value', 1, () => pick(rig, 9, 5, candidate));
    if (found.lost === 0 && found.tries === 1) {
      form = candidate;
      break;
    }
  }
  const series = await rig.series('wheels', 20, (index) => pick(rig, (index * 7 + 3) % 24, (index * 13 + 5) % 60, form ?? forms[0]), { giveUp: 3 });
  picked(rig, 'wheels', series);
}

async function pick(rig, hour, minute, form) {
  const start = Date.now();
  await rig.hands('wheel', { index: 0, to: form(hour, 0) });
  await rig.hands('wheel', { index: 1, to: form(minute, 1) });
  const ms = Date.now() - start;
  await rig.sleep(300);
  const date = new Date((await rig.app('date')).date * 1000);
  if (date.getUTCHours() !== hour || date.getUTCMinutes() !== minute) {
    throw new Error(`picked ${hour}:${minute}, the picker has ${date.toISOString()}`);
  }
  return ms;
}

async function calendar(rig) {
  await rig.app('show', { what: 'calendar', date: NOON });
  await rig.sleep(1000);
  await rig.shot('calendar');
  await rig.tree('calendar-tree');
  let shown = 11; // December, as Date counts; 0 is January
  // The first 10 stay in the month; the others go to the next or the previous one first.
  const series = await rig.series('calendar', 20, async (index) => {
    const day = 10 + ((index * 7) % 18);
    const month = index < 10 || shown === 0 ? 11 : 0;
    const start = Date.now();
    if (month !== shown) {
      const arrow = await rig.hands('touch', { type: 'button', has: month === 0 ? 'Next' : 'Previous' });
      if (!arrow.exists) throw new Error('the calendar has no arrow for the month');
      shown = month;
    }
    const name = month === 11 ? 'December' : 'January';
    // "Wednesday, December 10" on iOS 27.2, whatever the picker's locale; the known form comes first.
    let cell = null;
    for (const has of [`${name} ${day}`, `${day} ${name}`]) {
      cell = { type: 'button', has };
      if ((await rig.hands('wait', { ...cell, seconds: 1 })).exists) break;
      cell = null;
    }
    if (!cell) throw new Error(`no day ${day} of ${name}`);
    await rig.hands('touch', cell);
    const ms = Date.now() - start;
    await rig.sleep(300);
    const date = new Date((await rig.app('date')).date * 1000);
    if (date.getUTCDate() !== day || date.getUTCMonth() !== month) throw new Error(`picked ${cell.has}, the picker has ${date.toISOString()}`);
    return ms;
  }, { giveUp: 3 });
  picked(rig, 'calendar', series);
}

function picked(rig, kind, series) {
  rig.line('picker', {
    kind, ...stats(series.values), tries: series.tries, worked: series.values.length, in_time: series.values.filter((ms) => ms <= 3000).length,
  });
}

async function hardwareKeys(rig) {
  await rig.app('show', { what: 'keys' });
  await rig.sleep(500);
  const lost = {};
  const rounds = await rig.series('keys', 10, async () => {
    for (const [name, wanted] of KEYS) {
      const shift = name.startsWith('Shift+');
      await rig.app('keys');
      let seen = [];
      try {
        await rig.hands('key', { key: name.replace('Shift+', ''), shift });
        seen = (await rig.app('keys')).keys;
      } catch (error) {
        rig.log(`${name}: ${error.message}`);
      }
      const came = seen.some((key) => Object.entries(wanted).every(([part, value]) => key[part] === value));
      if (!came) {
        lost[name] = (lost[name] ?? 0) + 1;
        if (lost[name] === 1) rig.log(`${name}: the app saw ${JSON.stringify(seen)}`);
      }
    }
  }, { seconds: 240 });
  rig.line('hardware-keys', { rounds: rounds.tries, keys: KEYS.length, lost_keys: Object.keys(lost), lost });
}

/** Windows of step 251: the corner of the window is dragged until its size is within 10 %. */
async function iPadWindows(rig) {
  const sizes = { '410x1180': [410, 1180], '820x1180': [820, 1180], '590x820': [590, 820], '1180x820': [1180, 820] };
  const near = (now, wanted) => Math.abs(now - wanted) <= wanted * 0.1;
  const seen = {};
  const resize = async (name) => {
    const [width, height] = sizes[name];
    for (let round = 0; ; round += 1) {
      const { window, screen } = await rig.app('device');
      const [x, y, w, h] = window;
      seen[name] = window;
      if (near(w, width) && near(h, height)) return;
      if (round === 4) throw new Error(`the window is ${w} x ${h} pt at ${x}, ${y} instead of ${name}`);
      await rig.hands('drag', {
        // On the corner's handle: the corner is round, and 3 pt from its edges is beside the window.
        in: 'board', x: x + w - 15, y: y + h - 15, press: 0.3, velocity: 'default', hold: 0.3,
        toX: Math.min(x + width, screen[2]) - 15, toY: Math.min(y + height, screen[3]) - 15,
      });
      await rig.sleep(1200);
    }
  };
  const counts = {};
  const step = async (name) => {
    const one = await rig.series(`iPad window ${name}`, 1, () => resize(name));
    counts[name] ??= { tries: 0, worked: 0 };
    counts[name].tries += one.tries;
    counts[name].worked += one.values.length;
  };
  const report = (name) => rig.line('ipad-window', { window: name, ...counts[name], last: seen[name] });
  for (const [orientation, small, full] of [['portrait', '410x1180', '820x1180'], ['landscape', '590x820', '1180x820']]) {
    await rig.hands('rotate', { to: orientation });
    await rig.sleep(2000);
    for (let index = 0; index < 10; index += 1) {
      await step(small);
      if (index === 0) await rig.shot(`ipad-${small}`);
      await step(full);
      if (counts[small].tries - counts[small].worked >= 3) break;
    }
    report(small);
    report(full);
  }
  await rig.hands('rotate', { to: 'portrait' });
}
