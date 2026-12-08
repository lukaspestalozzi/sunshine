// The contract between the map screen and the `Sun & shade` overlay (SHADE-*; step 6). The map
// screen builds the toggle, the status card (notice and legend), the strip and the progress; the
// overlay implementation computes and draws the overlay and tells the map screen what to show.
// `StubOverlay` is the placeholder until the overlay implementation replaces it: it computes
// nothing, so at map zoom 11 or more it keeps `Computing sun and shade …` and every step not
// computed yet.

import type { Map as MapLibreMap } from 'maplibre-gl';
import type { StripState } from '../core/sunshine';
import type { Elevation } from '../engine/elevation';
import type { DebugRecords } from '../app/debug';

/** A step's state as the strip shows it (TIME-14): the overlay's state or not computed yet. */
export type StepState = StripState | 'not computed';

/** What the overlay reads from the map screen. */
export interface OverlayHost {
  readonly map: MapLibreMap;
  /** The device's time zone (DOM-15). */
  readonly zone: string;
  readonly elevation: Elevation;
  readonly debug: DebugRecords;
  /** The selected instant (DOM-16), epoch ms. */
  selectedTime(): number;
  /** The `Sun & shade` cell (pt) and step (min) of the shade resolution (SHADE-15). */
  resolution(): { cell: number; step: number };
  /** `Overlay opacity` in percent (SET-9). */
  opacity(): number;
  /** Online as the browser reports it (DOM-29). */
  online(): boolean;
  /** The map's size in pt (DOM-13: the visible area is the whole map). */
  mapSize(): { width: number; height: number };
  /** Hardware concurrency the browser reports (SHADE-12, WEB-8). */
  cores(): number;
  /** Called by the overlay whenever what it shows changed: the notice, the strip, the progress. */
  changed(): void;
  /** Whether the `Agreement check` debug switch is on (DEBUG-1, DEBUG-7). */
  agreementCheckOn?(): boolean;
  /** Elevation requests to Mapterhorn waiting or in progress on the page (SEAMS.md 3). */
  elevationRequests?(): number;
  /** Records elevation tiles read by an overlay computation (DEBUG-5; the tests count them). */
  recordReads(reads: { key: string; source: string }[]): void;
}

/** The overlay as the map screen drives it. */
export interface OverlayController {
  /** `Sun & shade` selected (true) or `Off` (false) (SHADE-9). */
  setActive(active: boolean): void;
  /** The camera started moving (DOM-12). */
  cameraMoving(): void;
  /** The camera came to rest (DOM-12), also after a change of the map's size (UI-6). */
  cameraRested(): void;
  /** The selected time or date changed (SHADE-11). */
  timeChanged(): void;
  /** The shade resolution changed (SHADE-15). */
  resolutionChanged(): void;
  /** `Overlay opacity` changed (SHADE-8, PERF-17: no computation). */
  opacityChanged(): void;
  /** The network returned (DOM-29, SHADE-11). */
  networkReturned(): void;
  /** The map screen is shown again after a page, or the page became visible (UI-3, SHADE-12). */
  visibilityChanged(visible: boolean): void;
  /** The `Agreement check` switch changed (DEBUG-7: off cancels a running check at once). */
  agreementSwitched?(on: boolean): void;
  /** The tests' CI timings of the overlay (SEAMS.md `timed`). */
  timed?(name: string): Promise<number>;
  /** The status card's notice (SHADE-7, SHADE-11), or null for none. */
  notice(): string | null;
  /**
   * The strip's source while `Sun & shade` is selected at map zoom 11 or more (TIME-15): the state of
   * the cell under the crosshair at each step time, or `not computed`. Null when the overlay is not
   * the strip's source (off, or zoom below 11).
   */
  stripStates(stepTimes: number[]): StepState[] | null;
  /** The share of the `Sun & shade` day computed, 0 … 100, rounded down (TIME-17); null when not the source. */
  progress(): number | null;
  /** Work for the tests' `the app settles` (SEAMS.md): the overlay of the selected time computing. */
  computing(): boolean;
  /** The background part of the `Sun & shade` day running (SHADE-12). */
  backgroundDay(): boolean;
  /** The agreement check running or due (DEBUG-7). */
  agreementCheck(): boolean;
}

export const ZOOM_IN_NOTICE = 'Zoom in to see sun and shade';
export const COMPUTING_NOTICE = 'Computing sun and shade …';

/** Placeholder overlay: computes nothing (see the file comment). */
export class StubOverlay implements OverlayController {
  private active = false;

  constructor(private readonly host: OverlayHost) {}

  private source(): boolean {
    return this.active && this.host.map.getZoom() >= 11;
  }

  setActive(active: boolean): void {
    this.active = active;
    this.host.changed();
  }
  cameraMoving(): void {}
  cameraRested(): void {
    this.host.changed();
  }
  timeChanged(): void {}
  resolutionChanged(): void {}
  opacityChanged(): void {}
  networkReturned(): void {}
  visibilityChanged(): void {}
  notice(): string | null {
    if (!this.active) return null;
    return this.host.map.getZoom() < 11 ? ZOOM_IN_NOTICE : COMPUTING_NOTICE;
  }
  stripStates(stepTimes: number[]): StepState[] | null {
    return this.source() ? stepTimes.map(() => 'not computed') : null;
  }
  progress(): number | null {
    return this.source() ? 0 : null;
  }
  computing(): boolean {
    return false;
  }
  backgroundDay(): boolean {
    return false;
  }
  agreementCheck(): boolean {
    return false;
  }
}

/** Factory the overlay implementation provides; the map screen calls it once. */
export type OverlayFactory = (host: OverlayHost) => OverlayController;
