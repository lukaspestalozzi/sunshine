/**
 * The pictures of the shown steps, made on worker B (SHADE-8, SHADE-11, D58): asked once per step,
 * one at a time, the latest made stays until the shown step's is made, a step shown meanwhile is
 * asked next, the last few are kept, and nothing of before comes back once nothing is shown.
 */
import { describe, expect, it } from 'vitest';
import type { StepResult } from '../../../src/core/overlay/day';
import type { OverlayPictureArgs, OverlayPictureValue } from '../../../src/engine/overlay-job';
import { OverlayPictures } from '../../../src/services/overlay/pictures';
import type { JobOptions, JobOutcome } from '../../../src/services/workers/host';
import { simTime } from '../helpers';

const view = { lat: 46.6863, lon: 7.8632, zoom: 12, widthPt: 40, heightPt: 30 };
const clip = { south: -90, north: 90, west: -180, east: 180 };
const result = (at: number): StepResult => ({
  at,
  layers: [{ view, cellPt: 4, sunAzimuthDeg: 180, packed: new Uint8Array([at]), cellCount: 4, clip }],
  nightOnly: false,
  unknown: false,
  reusedShare: 0,
});

/** A worker B whose picture jobs end when the test says. */
function fakeWorker() {
  const jobs: {
    readonly args: OverlayPictureArgs;
    readonly options: JobOptions;
    readonly end: (outcome: JobOutcome<OverlayPictureValue>) => void;
  }[] = [];
  return {
    jobs,
    run<T>(_kind: string, args: unknown, options: JobOptions = {}) {
      let end!: (outcome: JobOutcome<OverlayPictureValue>) => void;
      const outcome = new Promise<JobOutcome<OverlayPictureValue>>((resolve) => (end = resolve));
      jobs.push({ args: args as OverlayPictureArgs, options, end });
      return { outcome: outcome as unknown as Promise<JobOutcome<T>>, cancel: () => undefined };
    },
  };
}

const made = (at: number, ms = 5): JobOutcome<OverlayPictureValue> => ({
  status: 'done',
  value: { width: 40, height: 30, rgba: new Uint8ClampedArray(40 * 30 * 4).fill(at), ms },
});

function setup(keep?: number) {
  const { work, idle } = simTime();
  const worker = fakeWorker();
  const ready: [number, number][] = [];
  const pictures = new OverlayPictures({
    worker,
    work,
    toImage: (v) => Promise.resolve({ pixels: v.rgba?.[0] } as unknown as CanvasImageSource),
    ready: (r, ms) => ready.push([r.at, ms]),
    ...(keep === undefined ? {} : { keep }),
  });
  const pixel = (p: ReturnType<OverlayPictures['draw']>) =>
    (p?.image as unknown as { pixels: number } | undefined)?.pixels;
  return { work, idle, worker, ready, pictures, pixel };
}

describe('the pictures of the shown steps (D58)', () => {
  it("asks worker B once for a step's picture, beside its running job, and draws it once made", async () => {
    const { idle, worker, ready, pictures, pixel } = setup();
    const a = result(1);
    expect(pictures.draw(view, a)).toBeUndefined();
    expect(pictures.draw(view, a)).toBeUndefined();
    expect(worker.jobs).toHaveLength(1);
    const job = worker.jobs[0]!;
    expect(job.options.alongside).toBe(true);
    expect(job.args.view).toEqual(view);
    expect(job.args.layers.map((l) => l.packed)).toEqual([a.layers[0]!.packed]);
    job.end(made(1, 12));
    await idle();
    expect(ready).toEqual([[1, 12]]);
    const p = pictures.draw(view, a);
    expect(pixel(p)).toBe(1);
    expect(p?.view).toEqual(view);
    expect([p?.width, p?.height]).toEqual([40, 30]);
    expect(worker.jobs).toHaveLength(1);
  });

  it('makes one picture at a time; a step shown meanwhile is asked next, the latest made showing (SHADE-11)', async () => {
    const { idle, worker, ready, pictures, pixel } = setup();
    const [a, b, c, d] = [result(1), result(2), result(3), result(4)];
    pictures.draw(view, a);
    worker.jobs[0]!.end(made(1));
    await idle();
    expect(pixel(pictures.draw(view, a))).toBe(1);
    // A drag of the tape: b, c, then d, while b's picture is being made.
    expect(pixel(pictures.draw(view, b))).toBe(1);
    expect(pixel(pictures.draw(view, c))).toBe(1);
    expect(pixel(pictures.draw(view, d))).toBe(1);
    expect(worker.jobs).toHaveLength(2);
    expect(worker.jobs[1]!.options.signal?.aborted).toBe(false);
    worker.jobs[1]!.end(made(2));
    await idle();
    // b's picture shows while d's, the last step shown, is made; c is skipped.
    expect(pixel(pictures.draw(view, d))).toBe(2);
    expect(worker.jobs).toHaveLength(3);
    expect(worker.jobs[2]!.args.layers[0]!.packed).toEqual(d.layers[0]!.packed);
    worker.jobs[2]!.end(made(4));
    await idle();
    expect(pixel(pictures.draw(view, d))).toBe(4);
    expect(ready.map(([at]) => at)).toEqual([1, 2, 4]);
    // Back to a: kept, drawn at once without a new job.
    expect(pixel(pictures.draw(view, a))).toBe(1);
    expect(worker.jobs).toHaveLength(3);
  });

  it('keeps the last few pictures', async () => {
    const { idle, worker, pictures, pixel } = setup(2);
    const steps = [result(1), result(2), result(3)];
    for (const [i, r] of steps.entries()) {
      pictures.draw(view, r);
      worker.jobs[i]!.end(made(r.at));
      await idle();
      pictures.draw(view, r);
    }
    // Step 1 was dropped: asked again, and step 3's picture shows meanwhile.
    expect(pixel(pictures.draw(view, steps[0]!))).toBe(3);
    expect(worker.jobs).toHaveLength(4);
    expect(pixel(pictures.draw(view, steps[1]!))).toBe(2);
  });

  it('brings nothing of before back once nothing is shown, also a picture made after', async () => {
    const { idle, worker, ready, pictures } = setup();
    const [a, b] = [result(1), result(2)];
    pictures.draw(view, a);
    worker.jobs[0]!.end(made(1));
    await idle();
    pictures.draw(view, b);
    pictures.clear();
    expect(worker.jobs[1]!.options.signal?.aborted).toBe(true);
    worker.jobs[1]!.end(made(2));
    await idle();
    expect(ready).toEqual([[1, 5]]);
    expect(pictures.draw(view, b)).toBeUndefined();
    expect(pictures.draw(view, a)).toBeUndefined();
    expect(worker.jobs).toHaveLength(3);
  });

  it('holds a work token while it turns pixels into an image', async () => {
    const { work, idle, worker, pictures } = setup();
    let finish!: (image: CanvasImageSource) => void;
    const slow = new OverlayPictures({
      worker,
      work,
      toImage: () => new Promise((resolve) => (finish = resolve)),
      ready: () => undefined,
    });
    void pictures;
    slow.draw(view, result(1));
    worker.jobs[0]!.end(made(1));
    await new Promise((r) => setImmediate(r));
    expect(work.labels()).toEqual(['overlay: picture']);
    finish({} as CanvasImageSource);
    await idle();
    expect(work.count()).toBe(0);
  });
});
