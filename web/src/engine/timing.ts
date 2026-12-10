/**
 * The timing of a work (STEPS.md 6.16, PERF-1): warm-up runs, then samples of `batch` runs each, timed
 * with the clock of the thread that runs the work. Sub-millisecond works run in batches, because the
 * browser coarsens `performance.now` (architecture D11).
 */

export interface TimedRuns {
  readonly samplesMs: number[];
  readonly medianMs: number;
}

export function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const n = sorted.length;
  if (n === 0) return NaN;
  const mid = Math.floor(n / 2);
  return n % 2 === 1 ? (sorted[mid] as number) : ((sorted[mid - 1] as number) + (sorted[mid] as number)) / 2;
}

/** Times `run`; a run that returns a promise is awaited, a synchronous one is timed in a tight loop. */
export async function timeRuns(
  run: () => unknown,
  warmups: number,
  repetitions: number,
  batch = 1,
): Promise<TimedRuns> {
  const runs = Math.max(1, Math.floor(batch));
  const once = async (): Promise<number> => {
    const start = performance.now();
    for (let i = 0; i < runs; i++) {
      const r = run();
      if (r instanceof Promise) await r;
    }
    return (performance.now() - start) / runs;
  };
  for (let i = 0; i < warmups; i++) await once();
  const samplesMs: number[] = [];
  for (let i = 0; i < repetitions; i++) samplesMs.push(await once());
  return { samplesMs, medianMs: median(samplesMs) };
}
