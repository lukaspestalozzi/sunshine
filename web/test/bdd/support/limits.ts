/**
 * The real-time limits of the definitions (STEPS.md 5.5) and the other fixed numbers of how they
 * act. A limit never moves S and is never a pass: a step that reaches it fails, naming what the app
 * was still doing (`busy()` of the seam).
 */

/**
 * The real-time limit of each wait for idle (STEPS.md 5.2, 5.5), also of each wait inside an
 * advance of S. One limit for every step: any step can start or continue a whole `Sun & shade`
 * day (a launch with the overlay on, a tap, a camera move, an advance of S), which the architecture
 * estimates at about 40 s on CI's machine for the reference view (docs/web-architecture.md
 * section 7); 600 s leaves a wide margin above that and is well above the minimum of 60 s.
 */
export const IDLE_LIMIT_MS = 600_000;

/** Extra real time the definitions give a call into the page beyond its own limit, so that the
 *  page's own `busy:` message arrives first; past it the call fails as hung. */
export const CALL_MARGIN_MS = 60_000;

/** STEPS.md 4.1: the default window, clock, zone, terrain and text size. */
export const DEFAULTS = {
  window: { width: 400, height: 850 },
  start: { y: 2025, m: 12, d: 21, h: 12, min: 0, s: 0 },
  zone: 'Europe/Zurich',
  plainM: 500,
  language: 'English (United States)',
} as const;

/** STEPS.md step 4: how long S may advance until a request is sent (1 h). */
export const AWAIT_REQUEST_MAX_MS = 3_600_000;

/** STEPS.md 5.3: the settle second. */
export const SIGMA_MS = 1000;

/** The browser's default font sizes at 100 % (Chromium's and Firefox's defaults), which step 46
 *  scales: the proportional and the monospace font. */
export const DEFAULT_FONT_PX = { standard: 16, fixed: 13 } as const;

/**
 * Real-time pacing of pointer gestures (the input contract, `INPUT` in src/e2e/test-api.ts):
 * a drag moves in steps of at most `dragStepPt` every `moveIntervalMs` and holds still
 * `holdBeforeReleaseMs` before the release, so it is no fling; a fling moves `flingStepPt` per
 * interval (over 2000 pt/s) and releases at once after its last move.
 */
export const GESTURE = {
  moveIntervalMs: 8,
  dragStepPt: 4,
  holdBeforeReleaseMs: 150,
  flingStepPt: 40,
  flingMoves: 6,
  /** A double tap's two taps, real time apart (both at the same S). */
  doubleTapGapMs: 60,
  /** Step 70 and 76: the first move of a held drag. */
  heldDragFirstMovePt: 10,
} as const;

/** Repetitions of the timing works (STEPS.md 6.16): enough samples for a stable median. */
export const TIMING = {
  warmups: 3,
  repetitions: 15,
  /** Sub-millisecond works run in batches (architecture D11). */
  batchFor: { sun: 100, altitude: 1000 } as Record<string, number>,
} as const;
