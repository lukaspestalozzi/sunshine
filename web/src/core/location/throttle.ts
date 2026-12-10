/**
 * LOC-15: the app takes at most one position per second. Browsers have no option for the rate of
 * `watchPosition`, so the app takes a position at once when the last one it took is 1 s of S old or
 * more; otherwise it keeps the latest that arrived and takes that one 1 s after the last (the others
 * are dropped unused, STEPS.md step 206).
 */

export const MIN_TAKE_INTERVAL_MS = 1000;

/** The instant of S at which a position that arrives at `now` may be taken. */
export function takeAt(lastTakenAt: number | null, now: number, minMs = MIN_TAKE_INTERVAL_MS): number {
  return lastTakenAt === null ? now : Math.max(now, lastTakenAt + minMs);
}
