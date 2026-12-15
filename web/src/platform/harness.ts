// Where a platform keeps what the hook drives (D5.3). A platform without a seed has none.

import type { Harness, Platform } from './types.ts';

const harnesses = new WeakMap<Platform, Harness>();

/** For the code that builds a platform. */
export function attachHarness(platform: Platform, harness: Harness): void {
  harnesses.set(platform, harness);
}

/** The controls for the hook; null in use. */
export function harnessOf(platform: Platform): Harness | null {
  return harnesses.get(platform) ?? null;
}
