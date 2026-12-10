/**
 * WEB-22: the requests a page has started to one server, against its limits per window. A start at
 * t counts in every window (t − length, t]: at most `maxStarts` starts may lie in any window of
 * `lengthMs`, so a start at t frees its place at t + length exactly.
 */
import type { StartWindow } from './servers';

export class StartWindows {
  /** Start instants, ascending; only those within the longest window are kept. */
  private readonly starts: number[] = [];
  private readonly longest: number;

  constructor(private readonly windows: readonly StartWindow[]) {
    this.longest = Math.max(0, ...windows.map((w) => w.lengthMs));
  }

  /** Counts a start at `now` (never before the last one). */
  record(now: number): void {
    this.starts.push(now);
    this.prune(now);
  }

  /** How many more requests may start at `now`. */
  capacity(now: number): number {
    this.prune(now);
    let capacity = Number.POSITIVE_INFINITY;
    for (const w of this.windows) {
      capacity = Math.min(capacity, w.maxStarts - this.countSince(now - w.lengthMs));
    }
    return Math.max(0, capacity);
  }

  /** The earliest instant ≥ now at which one more request may start. */
  nextAllowedAt(now: number): number {
    this.prune(now);
    let at = now;
    for (const w of this.windows) {
      const inWindow = this.countSince(now - w.lengthMs);
      if (inWindow >= w.maxStarts) {
        // The start that must leave the window for one more to fit.
        const leaving = this.starts[this.starts.length - w.maxStarts];
        if (leaving !== undefined) at = Math.max(at, leaving + w.lengthMs);
      }
    }
    return at;
  }

  /** Starts in (from, ∞). */
  private countSince(from: number): number {
    // Binary search for the first start after `from`.
    let lo = 0;
    let hi = this.starts.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if ((this.starts[mid] as number) > from) hi = mid;
      else lo = mid + 1;
    }
    return this.starts.length - lo;
  }

  private prune(now: number): void {
    let drop = 0;
    while (drop < this.starts.length && (this.starts[drop] as number) <= now - this.longest) drop++;
    if (drop > 0) this.starts.splice(0, drop);
  }
}
