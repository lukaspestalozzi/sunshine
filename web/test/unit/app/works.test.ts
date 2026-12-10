/**
 * The timing works (STEPS.md 6.16): a cold run that records the tiles it reads, then timed samples
 * without tile waits.
 */
import { describe, expect, it } from 'vitest';
import { createWorks } from '../../../src/app/works';
import { median, timeRuns } from '../../../src/engine/timing';
import type { WorkRequest } from '../../../src/e2e/test-api';
import { createNetworkService } from '../../../src/services/net/network';
import type { Reply } from '../helpers';
import { FakeTransport, simTime } from '../helpers';

const flat568 = () =>
  Promise.resolve({
    width: 512,
    height: 512,
    data: new Uint8Array(512 * 512 * 4).map((_, i) => [0x82, 0x38, 0, 255][i % 4] as number),
  });

function setup(reply: (url: string) => Reply) {
  const t = simTime();
  const transport = new FakeTransport(t.clock, reply);
  const network = createNetworkService({ clock: t.clock, transport });
  return { transport, works: createWorks({ network, decoder: flat568, zone: 'Europe/Zurich' }) };
}

const request = (work: WorkRequest['work'], centre = { lat: 46.55886, lon: 7.91016 }): WorkRequest => ({
  work,
  warmups: 1,
  repetitions: 5,
  batch: 10,
  view: { widthPt: 400, heightPt: 850, zoom: 12, centre, at: Date.UTC(2025, 11, 21, 11), resolution: 'Normal' },
});

describe('the timing works (STEPS.md 6.16)', () => {
  it('times the sun without tiles', async () => {
    const { works } = setup(() => ({}));
    const m = await works(request('sun'));
    expect(m.coldTiles).toEqual([]);
    expect(m.samplesMs).toHaveLength(5);
    expect(m.medianMs).toBe(median(m.samplesMs));
  });

  it('reads the altitude’s zoom-12 tiles once cold, and none when warm', async () => {
    const { works, transport } = setup(() => ({ body: 'webp' }));
    const m = await works(request('altitude'));
    // 46.55886° N, 7.91016° E lies at a corner of four zoom-12 tiles (PERF-4).
    expect(m.coldTiles.every((k) => k.startsWith('12/'))).toBe(true);
    expect(m.coldTiles.length).toBeGreaterThanOrEqual(1);
    expect(m.coldTiles.length).toBeLessThanOrEqual(4);
    expect(transport.sent).toHaveLength(m.coldTiles.length);
    expect(m.samplesMs).toHaveLength(5);
  });

  it('starts every measurement cold', async () => {
    const { works, transport } = setup(() => ({ body: 'webp' }));
    await works(request('altitude'));
    const first = transport.sent.length;
    await works(request('altitude'));
    expect(transport.sent.length).toBe(2 * first);
  });

  it('times a horizon whose ground is unknown, and an overlay without tiles', async () => {
    const { works } = setup(() => ({ status: 500 }));
    const m = await works(request('horizon'));
    expect(m.coldTiles.every((k) => k.startsWith('14/') || k.startsWith('13/') || k.startsWith('12/'))).toBe(true);
    expect(m.samplesMs).toHaveLength(5);
    // The overlay's works are the overlay feature's (services/overlay/works.ts): its cold run reads
    // the visible area's zoom-14 tiles first.
    const o = await works(request('overlay'));
    expect(o.coldTiles.some((k) => k.startsWith('14/'))).toBe(true);
    expect(o.samplesMs).toHaveLength(5);
    expect(o.medianMs).toBe(median(o.samplesMs));
  });

  it('times synchronous runs in batches', async () => {
    let calls = 0;
    const t = await timeRuns(() => calls++, 2, 3, 4);
    expect(calls).toBe((2 + 3) * 4);
    expect(t.samplesMs).toHaveLength(3);
  });
});
