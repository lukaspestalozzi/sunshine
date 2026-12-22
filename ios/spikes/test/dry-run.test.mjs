// Runs every spike as the workflow does, against a fake Mac (fake-phone.mjs): the driver must come
// to its end without an error line, measure what its rule needs, and end with the decision.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { describe, test } from 'node:test';
import { parse } from '../shared/decide.mjs';
import { FakePhone } from './fake-phone.mjs';

const spikes = join(import.meta.dirname, '..');
let nextPort = 18100 + (process.pid % 500) * 10;

async function dryRun(spike, { env = {}, hooks = {} } = {}) {
  const folder = mkdtempSync(join(tmpdir(), 'spike-'));
  const port = nextPort;
  nextPort += 1;
  const phone = new FakePhone({ folder, driverPort: port });
  Object.assign(phone.hooks, hooks);
  const fakePort = await phone.listen();
  try {
    const { code, out } = await new Promise((resolve) => {
      execFile(join(spikes, `s${spike.slice(1)}`, 'run.sh'), [], {
        maxBuffer: 1e8, timeout: 150_000, killSignal: 'SIGKILL',
        env: {
          ...process.env, PATH: `${phone.bin}${delimiter}${process.env.PATH}`, FAKE_PORT: fakePort, SPIKE_PORT: port,
          SPIKE_HURRY: '1', SPIKE_RUNNER: 'xcode-27', SPIKE_OUT: join(folder, 'out'), SPIKE_WORK: join(folder, 'work'),
          SPIKE_WEBP: join(folder, 'webp'), ...env,
        },
      }, (error, stdout) => resolve({ code: error?.code ?? 0, out: stdout }));
    });
    const lines = parse(readFileSync(join(folder, 'out', 'lines.jsonl'), 'utf8'));
    const errors = lines.filter((line) => ['error', 'skipped'].includes(line.what));
    return { code, out, lines, errors, last: out.trimEnd().split('\n').at(-1) };
  } finally {
    phone.close();
    rmSync(folder, { recursive: true, force: true });
  }
}

describe('every spike on the fake Mac', { concurrency: 4 }, () => {
  test('S1 runs to its end and has everything but the 30 min', async () => {
    const run = await dryRun('S1', { env: { SPIKE_HANDS_MINUTES: '0' } });
    assert.deepEqual(run.errors, [], run.out.slice(-3000));
    assert.match(run.last, /^DECISION S1: none: Hands was watched for only 0 of 30 min; so far A, real events for every action/);
    assert.equal(run.code, 1);
    const pinch = run.lines.find((line) => line.what === 'pinch');
    assert.deepEqual([pinch.n, pinch.lost, pinch.centre_error_pt, pinch.anchor], [50, 0, 1, 'element']);
  });

  test('S2 runs to its end', async () => {
    const run = await dryRun('S2');
    assert.deepEqual(run.errors, [], run.out.slice(-3000));
    assert.match(run.last, /^DECISION S2: in-process, drawHierarchy into an sRGB context \(exact, 80 ms a screen\)$/);
    assert.equal(run.code, 0);
  });

  test('S3 runs to its end', async () => {
    const run = await dryRun('S3');
    assert.deepEqual(run.errors, [], run.out.slice(-3000));
    assert.match(run.last, /^DECISION S3: dialog real .*by the alert’s toggle .*a revoke keeps the process/);
    assert.equal(run.code, 0);
  });

  test('S3 sees a revoke that ends the process', async () => {
    const run = await dryRun('S3', { hooks: { revokeEnds: true } });
    assert.match(run.last, /a revoke ends the process \(5 of 5 on xcode-27\)/);
  });

  test('S3 goes through the list of Settings where the app’s link opens the front page', async () => {
    const run = await dryRun('S3', { hooks: { linkToFrontPage: true } });
    assert.match(run.out, /"what":"precise-in-settings".*"tries":10,"worked":10,"way":"list"/);
  });

  test('S4 runs to its end', async () => {
    const run = await dryRun('S4');
    assert.deepEqual(run.errors, [], run.out.slice(-3000));
    assert.match(run.last, /^DECISION S4: restoration by the scene activity .*step 54 by scene destruction .*the state was gone after 5 of 5/);
    assert.equal(run.code, 0);
  });

  test('S4 sees a state that survives the user’s close', async () => {
    const run = await dryRun('S4', { hooks: { closeKeeps: true } });
    assert.match(run.last, /G1, for the product owner: the state survived 5 of 5/);
  });

  test('S5 runs to its end', async () => {
    const run = await dryRun('S5');
    assert.deepEqual(run.errors, [], run.out.slice(-3000));
    assert.match(run.last, /^DECISION S5: text size host .*wheels by Hands .*calendar by Hands .*keys by typeKey;/);
    assert.equal(run.code, 0);
  });

  test('S5 finds a setting that the app does not hear of, and a missing device', async () => {
    const run = await dryRun('S5', { hooks: { deaf: (key) => key === 'ReduceMotionEnabled', noDevice: (name) => name.includes('SE') } });
    assert.match(run.last, /reduce motion seam \(1 of 3 on xcode-27\); bold text host/);
    assert.match(run.last, /375x667 has no device on xcode-27: not run there/);
  });

  test('S6 runs to its end on one of three runners', async () => {
    const run = await dryRun('S6', { env: { SPIKE_COPY: '2' } });
    assert.deepEqual(run.errors, [], run.out.slice(-3000));
    assert.match(run.last, /^DECISION S6: none: measured on 1 of 3 runners; so far a timing scenario takes the median of 3/);
  });

  test('a build that fails leaves its errors and a last line that says so', async () => {
    const run = await dryRun('S1', { hooks: { badCode: true } });
    assert.equal(run.code, 1);
    assert.match(run.last, /^DECISION S1: none: /);
    assert.match(run.errors[0].message, /the build of Spike failed \(out\/build\.log\): App\.swift:7:3: error: no such thing/);
  });
});
