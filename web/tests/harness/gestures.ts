// Pointer gestures on the map and the tape, and the points of 3.5 (openspec/STEPS.md 6.7 and 6.8,
// D5.5). A tap on an element is `world.tapAt`. Package 02 wrote the interface; package 09 owns the
// file.

import type { PointSpec } from './params.ts';
import { unwritten } from './unwritten.ts';
import type { World, WorldPart } from './world.ts';

/** A point of the window in pt, from its top left corner. */
export interface ScreenPoint {
  readonly x: number;
  readonly y: number;
}

export interface Gestures extends WorldPart {
  /** The point of the window that a `{point}` names now (3.5). */
  resolve(point: PointSpec): Promise<ScreenPoint>;
  /** A drag with one pointer along the points, moved in steps of at most 20 pt. */
  drag(path: readonly ScreenPoint[], options?: { readonly release?: boolean }): Promise<void>;
  /** A pinch with two pointers about a centre, by a factor of the distance between them. */
  pinch(centre: ScreenPoint, factor: number): Promise<void>;
  /** Two taps at one point. */
  doubleTap(at: ScreenPoint): Promise<void>;
  /** A touch that stays down for a duration of S. */
  longPress(at: ScreenPoint, ms: number): Promise<void>;
}

export function createGestures(_world: World): Gestures {
  const later = unwritten('gestures', '09');
  return { resolve: later, drag: later, pinch: later, doubleTap: later, longPress: later };
}
