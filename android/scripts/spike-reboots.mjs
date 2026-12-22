// Spike, never merged: restarts the emulator as step 60 does, again and again, and records what a
// restart that does not come back leaves behind.
import { execFile, spawn } from 'node:child_process';
import { createWriteStream, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const out = 'android/reports/emulator';
mkdirSync(out, { recursive: true });
const adbPath = path.join(process.env.ANDROID_HOME ?? '/usr/local/lib/android/sdk', 'platform-tools/adb');
const minutes = Number(process.argv[2] ?? 20);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const s = (ms) => (ms / 1000).toFixed(1);
const adb = (args, timeout = 60_000) =>
  new Promise((resolve) => {
    const from = Date.now();
    execFile(adbPath, ['-s', 'emulator-5554', ...args], { timeout, maxBuffer: 64e6, encoding: 'buffer' }, (e, o, err) =>
      resolve({ out: o.toString(), err: err.toString(), bytes: o, killed: Boolean(e?.killed), ms: Date.now() - from }));
  });
const log = (line) => console.log(`${new Date().toISOString().slice(11, 23)} ${line}`);

async function diagnose(n, what) {
  log(`HANG in restart ${n}: ${what}`);
  log(`devices: ${(await adb(['devices', '-l'], 10_000)).out.trim().replace(/\n/g, ' | ')}`);
  for (const c of [['emu', 'avd', 'status'], ['emu', 'ping']]) {
    const r = await adb(c, 10_000);
    log(`${c.join(' ')}: ${(r.out + r.err).trim()} (${s(r.ms)} s, killed ${r.killed})`);
  }
  const pid = readFileSync(path.join(out, 'emulator.pid'), 'utf8').trim();
  await new Promise((resolve) => execFile('bash', ['-c', `ps -L -o pid,tid,stat,pcpu,time,wchan:24,comm -p $(pgrep -d, qemu-system || echo ${pid})`], (e, o) => { log(`threads:\n${o}`); resolve(); }));
  await sleep(20_000);
  await new Promise((resolve) => execFile('bash', ['-c', `ps -L -o tid,stat,pcpu,time,comm -p $(pgrep -d, qemu-system || echo ${pid}) | sort -k4 | tail -12`], (e, o) => { log(`threads 20 s later:\n${o}`); resolve(); }));
  await adb(['emu', 'screenrecord', 'screenshot', path.resolve(out)], 15_000);
}

const started = Date.now();
const results = [];
for (let n = 1; Date.now() - started < minutes * 60_000; n++) {
  // The device's own log across the restart, until adb loses it.
  const logcat = spawn(adbPath, ['-s', 'emulator-5554', 'logcat', '-b', 'all', '-v', 'threadtime', '-T', '1']);
  const file = path.join(out, `shutdown-${n}.txt`);
  logcat.stdout.pipe(createWriteStream(file));
  await adb(['shell', 'am start -n com.android.settings/.Settings']);
  await sleep(3000);
  await adb(['shell', 'cmd connectivity airplane-mode enable']);
  const from = Date.now();
  const r = await adb(['shell', 'svc power reboot'], 60_000);
  let gone = null;
  while (Date.now() - from < 90_000) {
    if ((await adb(['get-state'], 10_000)).out.trim() !== 'device') { gone = Date.now() - from; break; }
    await sleep(200);
  }
  let back = null;
  if (gone !== null) {
    const w = await adb(['wait-for-device'], 180_000);
    if (!w.killed) back = Date.now() - from;
  }
  let booted = null;
  while (back !== null && Date.now() - from < 240_000) {
    if ((await adb(['shell', 'getprop sys.boot_completed'], 10_000)).out.trim() === '1') { booted = Date.now() - from; break; }
    await sleep(500);
  }
  logcat.kill();
  const line = `restart ${n}: shell ${s(r.ms)} s${r.killed ? ' (killed)' : ''}, gone ${gone === null ? '-' : s(gone)}, back ${back === null ? '-' : s(back)}, booted ${booted === null ? '-' : s(booted)}`;
  log(line);
  results.push(line);
  if (booted === null) {
    await diagnose(n, line);
    break;
  }
  await adb(['root']);
  await adb(['wait-for-device']);
  await adb(['shell', 'cmd connectivity airplane-mode disable']);
  await sleep(8000);
}
writeFileSync(path.join(out, 'restarts-spike.txt'), `${results.join('\n')}\n`);
