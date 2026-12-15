// The camera, its rest, its motions, the start view and the last view (VIEW-6 to VIEW-9, EARTH-2,
// EARTH-4; D4.10). A typed stub: package 21 writes it.
// biome-ignore-all lint/correctness/noUnusedFunctionParameters: a stub names its parameters as D4 does

import { type ReadonlySignal, signal } from '@preact/signals';
import type { AppContext } from '../app/context.ts';
import type { LatLon } from '../core/types.ts';

export interface Camera {
  readonly centre: LatLon;
  readonly zoom: number;
}

export interface CameraController {
  /** Every change. */
  readonly camera: ReadonlySignal<Camera>;
  /** VIEW-8: null while it moves. */
  readonly resting: ReadonlySignal<Camera | null>;
  readonly viewSize: ReadonlySignal<{ widthPt: number; heightPt: number }>;
  setViewSize(widthPt: number, heightPt: number): void;
  /** No motion. */
  jumpTo(to: Partial<Camera>): void;
  /** With the motion of LOOK-4, or at once with reduced motion. `aboutPt` keeps that screen point fixed. */
  moveTo(to: Partial<Camera>, opts?: { aboutPt?: { x: number; y: number } }): void;
  /** FIND-7 */
  fit(extent: readonly [west: number, north: number, east: number, south: number]): void;
  /** Gestures: the camera moves from the first call to `gestureEnd`; a fling goes on after it. */
  gestureMove(to: Camera): void;
  gestureEnd(fling?: { vxPtPerS: number; vyPtPerS: number }): void;
  screenToLatLon(xPt: number, yPt: number): LatLon;
  latLonToScreen(p: LatLon): { x: number; y: number };
  metresPerPt(): number;
}

/** The Alps overview (VIEW-9). */
const ALPS_OVERVIEW: Camera = { centre: { lat: 46.8182, lon: 8.2275 }, zoom: 10 };

/** Inert: the camera rests at the Alps overview, in a view without a size, and nothing moves it. */
export function createCameraController(ctx: AppContext): CameraController {
  const camera = signal<Camera>(ALPS_OVERVIEW);
  return {
    camera,
    resting: signal<Camera | null>(ALPS_OVERVIEW),
    viewSize: signal({ widthPt: 0, heightPt: 0 }),
    setViewSize(): void {},
    jumpTo(): void {},
    moveTo(): void {},
    fit(): void {},
    gestureMove(): void {},
    gestureEnd(): void {},
    screenToLatLon: () => camera.value.centre,
    latLonToScreen: () => ({ x: 0, y: 0 }),
    metresPerPt: () => Number.NaN,
  };
}
