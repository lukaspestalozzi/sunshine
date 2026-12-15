// The overlay's days, steps, kept days and reuse (OVL-2, OVL-6 to OVL-9; D4.9). A typed stub:
// package 27 writes it.
// biome-ignore-all lint/correctness/noUnusedFunctionParameters: a stub names its parameters as D4 does

import { type ReadonlySignal, signal } from '@preact/signals';
import type { AppContext } from '../app/context.ts';
import type { OverlayGrid } from '../core/overlay.ts';
import type { Instant } from '../core/types.ts';

export interface OverlayImage {
  readonly grid: OverlayGrid;
  readonly step: Instant;
  readonly cells: Uint8Array;
}

/** The texts are OVL-2's and OVL-6's. */
export type OverlayNotice = 'zoom-in' | 'computing' | 'unavailable' | null;

export interface OverlayEngine {
  /** OVL-1; off at every launch (STATE-3). */
  readonly on: ReadonlySignal<boolean>;
  setOn(on: boolean): void;
  /** What the map draws now: the step of the selected time, or the old overlay until the new one is ready (OVL-6, OVL-9). */
  readonly image: ReadonlySignal<OverlayImage | null>;
  readonly notice: ReadonlySignal<OverlayNotice>;
  /** The states of the selected day's steps for the footer's progress (OVL-7). */
  readonly dayProgress: ReadonlySignal<{ done: number; total: number } | null>;
}

/** Inert: the overlay is off and stays off. */
export function createOverlayEngine(ctx: AppContext): OverlayEngine {
  return {
    on: signal(false),
    setOn(): void {},
    image: signal<OverlayImage | null>(null),
    notice: signal<OverlayNotice>(null),
    dayProgress: signal<{ done: number; total: number } | null>(null),
  };
}
