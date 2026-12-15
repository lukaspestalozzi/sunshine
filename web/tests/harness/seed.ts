// The seed of a page load (D5.3): what the init script puts into the page as
// `window.__sunshineHarness` before any script of the page runs, and the defaults of the clock
// (openspec/STEPS.md 4.1).

import type { Instant } from '../../src/core/types.ts';
import type { HarnessSeed } from '../../src/testhook/contract.ts';
import type { WallDateTime } from './params.ts';

/** 4.1: S starts at 2025-12-21 12:00:00 in the zone the app will start in. */
export const DEFAULT_START: WallDateTime = {
  date: { y: 2025, m: 12, d: 21 },
  time: { h: 12, min: 0, s: 0, offsetMin: null },
};

/** 4.1. */
export const DEFAULT_ZONE = 'Europe/Zurich';

export interface SeedParts {
  /** S at this page load. */
  readonly start: Instant;
  readonly mode?: 'app' | 'works';
  readonly horizons?: HarnessSeed['horizons'];
  readonly sun?: HarnessSeed['sun'];
  readonly recordOverlayColours?: boolean;
}

export function makeSeed(parts: SeedParts): HarnessSeed {
  if (!Number.isFinite(parts.start)) throw new Error('a seed needs the instant of S at the page load');
  return {
    version: 1,
    start: parts.start,
    mode: parts.mode ?? 'app',
    horizons: parts.horizons ?? [],
    sun: parts.sun ?? null,
    recordOverlayColours: parts.recordOverlayColours ?? false,
  };
}
