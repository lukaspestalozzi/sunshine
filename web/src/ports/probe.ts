/**
 * What the app tells the tests about its own work and drawing (STEPS.md 4.6 items 3, 6, 8–11),
 * and the handles through which the test seam reads the app (architecture section 5).
 *
 * Production: `INACTIVE_PROBE`, which keeps nothing and costs nothing; code that would compute
 * something only for a record (a frame's colour histogram) checks `active` first. e2e build: the
 * records of the current page load, read through `window.__sunshineTest`.
 */
import type { Camera, ComputationEvent, LatLon, MapFrame, Point, WorkMeasurement, WorkRequest } from '../e2e/test-api';

/** The handles that a feature registers when it exists; the seam answers neutrally until then. */
export interface ProbeHandles {
  /** STEPS.md 4.6 item 3. */
  camera(): Camera;
  project(at: LatLon): Point;
  unproject(p: Point): LatLon;
  metresPerPt(lat: number): number;
  /** Where the instant `t` of the selected day lies on the strip, page px; null outside the day. */
  tapePointAt(t: number): Point | null;
  /** The `Overlay opacity` in effect now, 0–1. */
  overlayOpacity(): number;
  /** STEPS.md 6.16: the works, run by the app's own code. */
  measureWork(request: WorkRequest): Promise<WorkMeasurement>;
}

export interface Probe {
  /** Whether anybody records: false in production. */
  readonly active: boolean;
  /** The map screen is mounted and the launch's own work has started (or, in mode `works`, the
   *  works can run). */
  ready(): void;
  /** A frame the map drew (steps 238–240); S is taken by the probe. */
  frame(frame: Omit<MapFrame, 'seq' | 'launch' | 'at'>): void;
  /** A start, end or abandonment of a computation (steps 241, 242); S is taken by the probe. */
  computation(event: Omit<ComputationEvent, 'seq' | 'launch' | 'at'>): void;
  /** A change of the selected time (step 249). */
  selectedTime(time: number): void;
  /** A position that the app took from its request for positions and used (step 206). */
  positionTaken(position: LatLon, accuracyM: number): void;
  /** Registers handles; later registrations replace earlier ones of the same name. */
  provide(handles: Partial<ProbeHandles>): void;
}

export const INACTIVE_PROBE: Probe = Object.freeze({
  active: false,
  ready: () => undefined,
  frame: () => undefined,
  computation: () => undefined,
  selectedTime: () => undefined,
  positionTaken: () => undefined,
  provide: () => undefined,
});
