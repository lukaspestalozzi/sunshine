// STEPS.md "Steps: test seams and timings" and "Steps: test seams of the horizon": the horizon
// override and the timings the app exposes (SEAMS.md). Trust-critical (PROJ-3).

import { Step } from '../support/fixtures';
import { check, fail } from '../support/helpers';
import type { World } from '../support/world';

Step('the horizon of every location is a complete {float}° at every azimuth', async ({ world }, a: number) => {
  await world.setHorizon({ kind: 'complete', angle: a, sectors: [] });
});

Step(
  'the horizon of every location is incomplete with the lower bound {float}° and the upper bound {float}° at every azimuth',
  async ({ world }, lower: number, upper: number) => {
    await world.setHorizon({ kind: 'incomplete', lower, upper });
  },
);

Step(
  'the horizon of every location is a complete {float}° at every azimuth and {float}° in the sectors {string}',
  async ({ world }, a: number, b: number, sectors: string) => {
    const list = sectors.split(', ').map((s) => {
      const m = /^(\d+(?:\.\d+)?)-(\d+(?:\.\d+)?)$/.exec(s.trim());
      if (!m) fail(`a sector is written <from>-<to>, not "${s}"`);
      return { from: Number(m[1]), to: Number(m[2]), angle: b };
    });
    await world.setHorizon({ kind: 'complete', angle: a, sectors: list });
  },
);

/** The fastest of 3 runs after 2 warm-up runs of a named computation (PERF-1), in ms. */
async function fastest(world: World, name: string): Promise<number> {
  const runs: number[] = [];
  for (let i = 0; i < 5; i++) {
    const ms = await world.whileHeld(world.hooks((t, n) => t.timed(n), name));
    if (typeof ms !== 'number' || !Number.isFinite(ms) || ms < 0) {
      fail(`__sunshineTest.timed(${JSON.stringify(name)}) gave no duration (SEAMS.md)`);
    }
    runs.push(ms);
  }
  return Math.min(...runs.slice(2));
}

Step('the fastest of 3 runs after 2 warm-up runs of {string} takes at most {float} ms', async ({ world }, name: string, ms: number) => {
  const got = await fastest(world, name);
  check(got <= ms, `"${name}" takes ${got.toFixed(3)} ms, more than ${ms} ms`);
});

Step('{string} takes at most {float} times as long as {string}', async ({ world }, a: string, k: number, b: string) => {
  const ta = await fastest(world, a);
  const tb = await fastest(world, b);
  check(tb > 0, `"${b}" took no measurable time`);
  check(ta / tb <= k, `"${a}" takes ${ta.toFixed(3)} ms, ${(ta / tb).toFixed(3)} times as long as "${b}" (${tb.toFixed(3)} ms), more than ${k}`);
});

Step('the interval between two frames stayed at most {float} ms', async ({ world }, ms: number) => {
  // On the web: no frame of the page's main thread during the scenario's gestures took longer
  // (long animation frames, real time), so the next frame never waited longer (SEAMS.md).
  if (!world.gestureWindows.length) fail('the scenario made no gesture so far');
  const frames: { start: number; duration: number }[] = await world
    .requirePage()
    .evaluate(() => (window as any).__sunshineSim.longFrames());
  for (const [a, b] of world.gestureWindows) {
    const bad = frames.find((f) => f.start + f.duration >= a && f.start <= b && f.duration > ms);
    if (bad) fail(`a frame during a gesture took ${bad.duration.toFixed(1)} ms, more than ${ms} ms`);
  }
});
