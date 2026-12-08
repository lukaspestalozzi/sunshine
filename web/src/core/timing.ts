// CI timing of PERF-1: the fastest of at least 3 runs after 2 warm-up runs, in ms.

export function fastestMs(run: () => void, runs = 5, warmups = 2): number {
  for (let i = 0; i < warmups; i++) run();
  let best = Infinity;
  for (let i = 0; i < Math.max(3, runs); i++) {
    const t0 = performance.now();
    run();
    best = Math.min(best, performance.now() - t0);
  }
  return best;
}

export async function fastestMsAsync(run: () => Promise<void>, runs = 5, warmups = 2): Promise<number> {
  for (let i = 0; i < warmups; i++) await run();
  let best = Infinity;
  for (let i = 0; i < Math.max(3, runs); i++) {
    const t0 = performance.now();
    await run();
    best = Math.min(best, performance.now() - t0);
  }
  return best;
}
