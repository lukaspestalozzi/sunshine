/**
 * STEPS.md 6.16 Timing and data volume: steps 194–198. The works run in the page through the
 * seam's `works.measure`, on a page loaded in the works mode (no launch of the app) unless the
 * app is running. The definitions choose the warm-up, the repetitions and the batches (limits.ts
 * TIMING): the work runs once cold (recording the tiles it reads), then `warmups` times, then
 * `repetitions` samples; the measurement is their median.
 */
import type { WorkName } from '../../../src/e2e/test-api';
import { given, then, when } from '../support/define';
import { TIMING } from '../support/limits';
import type { Count, DateTimeValue, Position } from '../support/params';
import { countHolds } from '../support/params';
import type { ScenarioWorld } from '../support/world';

const RESOLUTIONS = ['Fast', 'Normal', 'Detailed'] as const;

given(
  194,
  'the timed view is {n} × {n} pt at map zoom {zoom} centred on {position}, at {datetime}( with {text})',
  async (w, { p: [wd, ht, zoom, pos, dt, res] }) => {
    const resolution = (res as string | undefined) ?? 'Normal';
    if (!(RESOLUTIONS as readonly string[]).includes(resolution))
      throw new Error(`not a shade resolution: ${resolution}`);
    const d = dt as DateTimeValue;
    const at = pos as Position;
    w.timedView = {
      widthPt: wd as number,
      heightPt: ht as number,
      zoom: zoom as number,
      centre: { lat: at.lat, lon: at.lon },
      at: await w.timeOf(d.time, d.date),
      resolution: resolution as (typeof RESOLUTIONS)[number],
    };
  },
);

function measurement(w: ScenarioWorld, label: string) {
  const m = w.measurements.get(label);
  if (!m) throw new Error(`no measurement is labelled ${label}`);
  return m;
}

when(195, '{work} is measured as {label}', async (w, { p: [work, label] }) => {
  if (!w.timedView) throw new Error('no timed view is defined (step 194)');
  await w.ensureWorks();
  const req = {
    work: work as WorkName,
    warmups: TIMING.warmups,
    repetitions: TIMING.repetitions,
    batch: TIMING.batchFor[work as string] ?? 1,
    view: w.timedView,
  };
  const m = await w.seam((api, r) => api.works.measure(r), req);
  w.measurements.set(label as string, m);
  w.testInfo.annotations.push({
    type: 'measurement',
    description: `${label}: median ${m.medianMs.toFixed(3)} ms of ${m.samplesMs.length} samples, ${m.coldTiles.length} tiles read cold`,
  });
});

then(196, 'the measurement {label} is {bound} {n} ms', async (w, { p: [label, bound, n] }) => {
  const m = measurement(w, label as string).medianMs;
  const ok = bound === 'at most' ? m <= (n as number) : m < (n as number);
  if (!ok) throw new Error(`the measurement ${label} is ${m.toFixed(3)} ms, not ${bound} ${n} ms`);
});

then(197, 'the measurement {label} is at most {n} times the measurement {label}', async (w, { p: [a, n, b] }) => {
  const [ma, mb] = [measurement(w, a as string).medianMs, measurement(w, b as string).medianMs];
  if (!(ma <= (n as number) * mb))
    throw new Error(`${a} is ${ma.toFixed(3)} ms, ${(ma / mb).toFixed(2)} times ${b} (${mb.toFixed(3)} ms)`);
});

then(
  198,
  'the work measured as {label} read {count} different elevation tiles( of zoom {zooms})',
  async (w, { p: [label, count, zooms] }) => {
    let keys = [...new Set(measurement(w, label as string).coldTiles)];
    if (zooms !== undefined) keys = keys.filter((k) => (zooms as number[]).includes(Number(k.split('/')[0])));
    if (!countHolds(count as Count, keys.length))
      throw new Error(
        `it read ${keys.length} different elevation tiles, not ${(count as Count).text}: ${keys.join(', ')}`,
      );
  },
);
