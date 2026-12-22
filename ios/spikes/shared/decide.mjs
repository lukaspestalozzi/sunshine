// The decision rules of design D6.9, over the JSON lines of the spikes:
//   node ios/spikes/shared/decide.mjs S3 <lines.jsonl> [<lines.jsonl> …]
// With the lines of several runs or runners the rule is applied to all of them; of two lines that
// measure the same on the same runner, the later one counts. The last line printed is
// `DECISION S<n>: …`; the exit code is 1 when the lines do not decide.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** The runners whose lines a spike needs (D6.9: "both runners" for S3, S4 and S5). */
export const RUNNERS = {
  S1: ['xcode-27'],
  S2: ['xcode-27'],
  S3: ['xcode-27', 'macos-26'],
  S4: ['xcode-27', 'macos-26'],
  S5: ['xcode-27', 'macos-26'],
  S6: ['xcode-27'],
};
/** How many runners of the same label a spike needs (D6.9: S6 on 3 runners). */
export const COPIES = { S6: 3 };
/** The Swift of the Linux container (design D1). */
const LINUX_SWIFT = '6.4.4';

const RULES = { S1: links, S2: pixels, S3: location, S4: closeAndReturn, S5: deviceAndToolchain, S6: timingNoise };

/** `{ decided, text }` of a spike's lines; `text` is what follows `DECISION S<n>: `. */
export function decide(spike, lines) {
  const own = lines.filter((line) => line.spike === spike);
  const runners = RUNNERS[spike].filter((runner) => own.some((line) => line.runner === runner));
  // A run elsewhere (a Mac, the dry run) is judged by what it measured.
  const used = runners.length > 0 ? runners : [...new Set(own.map((line) => line.runner))];
  const missing = [];
  const need = (text) => missing.push(text);
  const text = own.length === 0 ? '' : RULES[spike](new Lines(own, used), need);
  if (own.length === 0) need('no measurement');
  const without = RUNNERS[spike].filter((runner) => !used.includes(runner));
  const scope = without.length > 0 && own.length > 0 ? ` [${used.join(', ')} only; ${without.join(', ')} is missing]` : '';
  if (missing.length > 0) {
    return { decided: false, text: `none: ${missing.join('; ')}${text ? `; so far ${text}` : ''}${scope}` };
  }
  return { decided: true, text: `${text}${scope}` };
}

class Lines {
  constructor(lines, runners) {
    this.lines = lines;
    this.runners = runners;
  }
  all(what, match = {}) {
    return this.lines.filter(
      (line) => line.what === what && Object.entries(match).every(([key, value]) => line[key] === value),
    );
  }
  last(what, match) {
    return this.all(what, match).at(-1);
  }
  /** The last line of every runner, as `[[runner, line], …]`; `need` hears which is missing. */
  each(what, match, need, name = what) {
    const found = [];
    for (const runner of this.runners) {
      const line = this.last(what, { ...match, runner });
      if (line) found.push([runner, line]);
      else need(`${name} was not measured on ${runner}`);
    }
    return found;
  }
}

/** Every runner reached `wanted` of `wanted` in the field `worked`. */
const allOf = (found, runners, worked, wanted) =>
  found.length === runners.length && found.every(([, line]) => line.tries >= wanted && line[worked] === line.tries);
const counts = (found, worked) => found.map(([runner, line]) => `${line[worked]} of ${line.tries} on ${runner}`).join(', ');

// ---- S1 ----

function links(lines, need) {
  const outside = [];
  const good = [];
  const rules = [
    ['tap', 200, 600], ['drag', 200, 1500], ['snapshot', 200, 500], ['pinch', 50, null], ['type', 50, null],
  ];
  for (const [what, wanted, limit] of rules) {
    const line = lines.last(what);
    if (!line) {
      need(`${what} was not measured`);
      continue;
    }
    const why = [];
    if (line.lost > 0) why.push(`${line.lost} of ${line.n} lost`);
    if (limit !== null && line.median_ms > limit) why.push(`median ${line.median_ms} ms over ${limit} ms`);
    if (what === 'pinch' && line.centre_error_pt > 4) why.push(`centre off by ${line.centre_error_pt} pt, over 4 pt`);
    if (why.length > 0) outside.push([what, why.join(', ')]);
    else if (line.n < wanted) need(`only ${line.n} of ${wanted} of ${what}`);
    else good.push(`${what} ${line.median_ms} ms`);
  }
  const alive = lines.last('hands-alive');
  if (!alive) need('Hands was not watched');
  const stayed = alive && alive.connected && alive.starts === 1;
  if (stayed && alive.minutes < 30) need(`Hands was watched for only ${alive.minutes} of 30 min`);
  if (alive && !stayed) return `B for every action: Hands did not stay connected for 30 min (${alive.minutes} min, ${alive.starts} starts)`;
  const instead = {
    snapshot: 'snapshots only when a step reads the tree, bounds from the hook’s layout report',
    pinch: 'pinches as touch samples',
  };
  const fallBacks = outside.map(([what, why]) => `${instead[what] ?? `B for ${what}`} (${why})`);
  const kept = good.length > 0 ? ` (${good.join(', ')}, nothing lost)` : '';
  if (fallBacks.length === 0) return `A, real events for every action${kept}`;
  return `A${kept}, but ${fallBacks.join('; ')}`;
}

// ---- S2 ----

function pixels(lines, need) {
  const devices = ['iPhone-17', 'iPad-A16'];
  const read = (what, method) => devices.map((device) => lines.last(what, { device, ...(method ? { method } : {}) }));
  for (const [what, method] of [['in-process', 'context'], ['in-process', 'renderer'], ['host-screenshot']]) {
    read(what, method).forEach((line, index) => {
      if (!line) need(`${method ?? what} was not read on ${devices[index]}`);
    });
  }
  const speed = (found) => {
    const slowest = Math.max(...found.map((line) => line.median_ms));
    return slowest > 300 ? `${slowest} ms a screen: a pixel step reads one area` : `${slowest} ms a screen`;
  };
  const off = (found) => found.map((line) => `${line?.max_diff ?? '?'} on ${line?.device ?? '?'}`).join(', ');
  for (const method of ['context', 'renderer']) {
    const found = read('in-process', method);
    if (found.every((line) => line && line.max_diff === 0 && line.map_in_image)) {
      return `in-process, drawHierarchy into ${method === 'context' ? 'an sRGB context' : 'UIGraphicsImageRenderer'} (exact, ${speed(found)})`;
    }
  }
  const inside = off(read('in-process', 'context'));
  const host = read('host-screenshot');
  if (host.every((line) => line && line.max_diff <= 1)) {
    return `host screenshot converted to sRGB (differs by ${off(host)}, ${speed(host)}; in-process by ${inside})`;
  }
  const layer = read('in-process', 'layer');
  if (layer.some((line) => !line)) need('CALayer.render was not read on both devices');
  return `in-process CALayer.render for the map (differs by ${off(layer)}; drawHierarchy by ${inside}; the host by ${off(host)})`;
}

// ---- S3 ----

function location(lines, need) {
  const { runners } = lines;
  const parts = [];
  const dialog = lines.each('dialog', {}, need, 'the dialog');
  parts.push(`dialog ${allOf(dialog, runners, 'worked', 20) ? 'real' : 'seam'} (${counts(dialog, 'worked')})`);
  if (dialog.some(([, line]) => line.tries < 20 && line.worked === line.tries)) need('fewer than 20 tries of the dialog');

  const alert = lines.each('precise-in-alert', {}, need, 'the alert’s Precise');
  const settings = lines.each('precise-in-settings', {}, need, 'Precise in Settings');
  if (allOf(alert, runners, 'worked', 20)) {
    parts.push(`approximate access real, by the alert’s toggle (${counts(alert, 'worked')})`);
  } else if (settings.length === runners.length && settings.every(([, line]) => line.tries > 0 && line.worked === line.tries && line.max_ms <= 15000)) {
    parts.push(`approximate access real, through Settings (at most ${Math.max(...settings.map(([, line]) => line.max_ms))} ms)`);
  } else {
    parts.push(`approximate access seam (alert ${counts(alert, 'worked')}; Settings ${counts(settings, 'worked')})`);
  }

  const revoke = lines.each('privacy-running', { command: 'revoke' }, need, 'a revoke while the app runs');
  const ends = revoke.some(([, line]) => line.ended > 0);
  parts.push(
    ends
      ? `a revoke ends the process (${counts(revoke, 'ended')}): a change of access in mid-scenario restarts the app and the step says so`
      : `a revoke keeps the process (${counts(revoke, 'ended')} ended it)`,
  );
  const once = lines.each('allow-once', {}, need, 'Allow Once');
  parts.push(`"Allow Once" is asked again at the next launch in ${counts(once, 'asked_again')}`);
  return parts.join('; ');
}

// ---- S4 ----

function closeAndReturn(lines, need) {
  const { runners } = lines;
  const kill = (app) => lines.each('background-kill', { app }, need, `the background kill of ${app}`);
  const activity = kill('activity');
  const storage = kill('storage');
  const parts = [];
  let app = 'activity';
  if (allOf(activity, runners, 'returned', 10)) {
    parts.push(`restoration by the scene activity (${counts(activity, 'returned')})`);
  } else if (allOf(storage, runners, 'returned', 10)) {
    app = 'storage';
    parts.push(`restoration by @SceneStorage (${counts(storage, 'returned')}; the activity ${counts(activity, 'returned')})`);
  } else {
    parts.push(
      `restoration by the app’s own file, read when the system connects the same scene session (activity ${counts(activity, 'returned')}; @SceneStorage ${counts(storage, 'returned')})`,
    );
  }
  for (const [name, found] of [['activity', activity], ['storage', storage]]) {
    if (found.some(([, line]) => line.tries < 10 && line.returned === line.tries)) need(`fewer than 10 kills of ${name}`);
  }
  // A request that the system refused destroyed nothing, whatever became of the counter after it.
  const destroyed = lines.each('destruction', { app }, need, `the scene destruction of ${app}`).map(([runner, line]) => {
    const refused = line.refused ?? (/UISceneErrorDomain/.test(line.refusal) ? line.tries : 0);
    return [runner, { ...line, refused, gone: Math.max(0, line.gone - refused) }];
  });
  if (destroyed.some(([, line]) => line.tries < 10 && line.gone === line.tries)) need(`fewer than 10 destructions of ${app}`);
  if (allOf(destroyed, runners, 'gone', 10)) {
    parts.push(`step 54 by scene destruction (gone ${counts(destroyed, 'gone')})`);
  } else {
    const flag = lines.each('discard-flag', { app }, need, `the launch flag of ${app}`);
    const refusals = destroyed.some(([, line]) => line.refused > 0) ? `, refused ${counts(destroyed, 'refused')}` : '';
    parts.push(`step 54 by the launch flag (destruction ${counts(destroyed, 'gone')}${refusals}; the flag ${counts(flag, 'gone')})`);
  }
  for (const [runner, line] of lines.each('switcher', { app }, need, `the app switcher of ${app}`)) {
    if (line.closed === 0) parts.push(`the swipe in the app switcher cannot be performed on ${runner}`);
    else if (line.survived > 0) parts.push(`G1, for the product owner: the state survived ${line.survived} of ${line.closed} closes by the user on ${runner}`);
    else parts.push(`the state was gone after ${line.closed} of ${line.closed} closes by the user on ${runner}`);
  }
  return parts.join('; ');
}

// ---- S5 ----

function deviceAndToolchain(lines, need) {
  const { runners } = lines;
  const parts = [];
  for (const name of ['text size', 'reduce motion', 'bold text', 'increase contrast']) {
    const found = lines.each('setting', { name }, need, name);
    if (found.some(([, line]) => line.tries < 10 && line.worked === line.tries)) need(`fewer than 10 tries of ${name}`);
    parts.push(`${name} ${allOf(found, runners, 'worked', 10) ? 'host' : 'seam'} (${counts(found, 'worked')})`);
  }
  for (const window of ['410x1180', '590x820', '820x1180']) {
    const found = lines.each('ipad-window', { window }, need, `the iPad window ${window}`);
    if (found.some(([, line]) => line.tries < 10 && line.worked === line.tries)) need(`fewer than 10 tries of ${window}`);
    parts.push(`iPad window ${window} ${allOf(found, runners, 'worked', 10) ? 'by Hands' : 'seam'} (${counts(found, 'worked')})`);
  }
  const small = lines.each('device', { window: '375x667' }, need, 'the 375x667 device');
  const has = small.filter(([, line]) => line.available).map(([runner]) => runner);
  if (has.length === small.length) parts.push('375x667 has a device on every runtime');
  else {
    const no = small.filter(([, line]) => !line.available).map(([runner]) => runner);
    parts.push(`375x667 has no device on ${no.join(', ')}: not run there${has.length > 0 ? `, run on ${has.join(', ')}` : ''}`);
  }
  for (const kind of ['wheels', 'calendar']) {
    const found = lines.each('picker', { kind }, need, `the ${kind}`);
    if (found.some(([, line]) => line.tries < 20 && line.in_time === line.tries)) need(`fewer than 20 picks of the ${kind}`);
    const slowest = Math.max(...found.map(([, line]) => line.max_ms ?? 0));
    parts.push(
      `${kind} ${allOf(found, runners, 'in_time', 20) ? 'by Hands' : 'by the in-process value'} (within 3 s ${counts(found, 'in_time')}, at most ${slowest} ms)`,
    );
  }
  const keys = lines.each('hardware-keys', {}, need, 'the hardware keys');
  const lost = [...new Set(keys.flatMap(([, line]) => line.lost_keys))];
  parts.push(lost.length === 0 ? 'keys by typeKey' : `keys by typeKey but ${lost.join(', ')}: those as input to the app`);
  const swift = lines.each('versions', {}, need, 'the versions').map(([, line]) => line.swift).filter(Boolean);
  if (swift.length < runners.length) need('a version of Swift was not read');
  parts.push(`Swift ${[...swift, LINUX_SWIFT].sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))[0]} (the lowest of ${[...swift, LINUX_SWIFT].join(', ')})`);
  const builds = lines.each('build', { of: 'the package with libwebp' }, need, 'the build with libwebp');
  const cold = Math.max(...builds.map(([, line]) => line.cold_ms));
  if (builds.length > 0) parts.push(`${cold > 360000 ? 'ios-build caches DerivedData' : 'ios-build without a cache'} (cold ${Math.round(cold / 1000)} s)`);
  return parts.join('; ');
}

// ---- S6 ----

function timingNoise(lines, need) {
  // The later of two lines about the same work on the same copy counts.
  const measured = [...new Map(
    lines.lines.filter((line) => line.spread !== undefined).map((line) => [`${line.runner} ${line.copy} ${line.what}`, line]),
  ).values()];
  const copies = new Set(measured.map((line) => line.copy ?? ''));
  if (copies.size < COPIES.S6) need(`measured on ${copies.size} of ${COPIES.S6} runners`);
  if (measured.some((line) => line.runs < 10)) need('fewer than 10 runs of a work');
  // D6.9's loop is a horizon and an overlay day; an altitude takes nanoseconds, and its spread is
  // that of the clock.
  const works = measured.filter((line) => ['horizon', 'overlay day'].includes(line.what));
  for (const what of ['horizon', 'overlay day']) {
    if (!works.some((line) => line.what === what)) need(`the ${what} was not measured`);
  }
  const widest = works.reduce((a, b) => (b.spread > a.spread ? b : a), { spread: 0 });
  const parts = [
    `a timing scenario takes the median of ${widest.spread > 1.5 ? 5 : 3} (the largest spread on one runner is ${widest.spread}, of ${widest.what})`,
  ];
  const slow = [];
  for (const line of measured) {
    if (line.linux_ms * 2 <= line.bound_ms && line.median_ms > line.bound_ms) {
      slow.push(`${line.what} ${line.median_ms} ms on the simulator, ${line.linux_ms} ms on Linux, bound ${line.bound_ms} ms`);
    }
  }
  parts.push(slow.length > 0 ? `for package 20 before it starts: ${slow.join(', ')}` : 'no work is over a bound that Linux meets twice over');
  return parts.join('; ');
}

// ---- The command ----

/** The lines of a file: every row that is a JSON object with a spike. */
export function parse(text) {
  const lines = [];
  for (const row of text.split('\n')) {
    if (!row.startsWith('{"spike"')) continue;
    try {
      lines.push(JSON.parse(row));
    } catch {
      console.log(`not a JSON line: ${row.slice(0, 200)}`);
    }
  }
  return lines;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [spike, ...files] = process.argv.slice(2);
  if (!RULES[spike] || files.length === 0) {
    console.error('usage: decide.mjs S1|S2|S3|S4|S5|S6 <lines.jsonl> …');
    process.exit(2);
  }
  const lines = files.flatMap((file) => parse(readFileSync(file, 'utf8'))).filter((line) => line.spike === spike);
  for (const line of lines.filter((one) => one.what === 'error' || one.what === 'skipped')) {
    console.log(`${line.what} on ${line.runner}, ${line.part}: ${line.message ?? line.why}`);
  }
  const { decided, text } = decide(spike, lines);
  console.log(`DECISION ${spike}: ${text}`);
  process.exit(decided ? 0 : 1);
}
