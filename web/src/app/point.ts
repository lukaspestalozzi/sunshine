// The values of the selected location (the crosshair): the sun's position and events (SUN-1 to
// SUN-5, SUN-10), the altitude (ELEV-5 to ELEV-11), the horizon profile computed once the camera
// rests (HOR-10), the sunshine state, the sun periods and the strip from the profile (PSUN-2 to
// PSUN-10, TIME-14 to TIME-17).

import { sunEvents, sunPosition, upperEdge, apparentElevation, type SunEvents } from '../core/sun';
import { stateFor, sunPeriods, stripStates, type SunPeriods, type SunshineState } from '../core/sunshine';
import type { HorizonProfile } from '../core/horizon';
import type { Day } from '../core/time';
import { altitude, altitudeIfHeld } from '../engine/altitude';
import type { Elevation } from '../engine/elevation';
import type { HorizonResult, HorizonService } from '../engine/horizon-service';
import { countReads, elevationReadLog, type DebugRecords } from './debug';
import type { StepState } from '../ui/overlay-contract';

export type AltitudeState = { kind: 'loading' } | { kind: 'known'; m: number } | { kind: 'unknown' };

/** Two locations closer than this (degrees) are the same location (a zoom about the centre). */
const SAME = 1e-7;

export function sameLocation(a: { lat: number; lon: number } | null, b: { lat: number; lon: number } | null): boolean {
  return !!a && !!b && Math.abs(a.lat - b.lat) < SAME && Math.abs(a.lon - b.lon) < SAME;
}

/** A replacement of the horizon computation (STEPS.md test seams of the horizon). */
export type HorizonOverride = (lat: number, lon: number) => HorizonProfile | null | undefined;

export interface PointHost {
  changed(): void;
  online(): boolean;
}

export class PointModel {
  lat = 0;
  lon = 0;
  /** The location whose profile is known or being computed. */
  horizonAt: { lat: number; lon: number } | null = null;
  horizonStatus: 'none' | 'computing' | 'done' = 'none';
  profile: HorizonProfile | null = null;
  altitude: AltitudeState = { kind: 'loading' };
  private altitudeFor: { lat: number; lon: number } | null = null;
  private altitudeBusy = false;
  private horizonCtrl: AbortController | null = null;
  private eventsCache: { key: string; events: SunEvents } | null = null;
  private periodsCache: { key: string; periods: SunPeriods } | null = null;
  private stripCache: { key: string; states: StepState[] } | null = null;
  /** The strip kept while the camera moves (TIME-16). */
  private keptStrip: StepState[] | null = null;
  horizonOverride: HorizonOverride | null = null;

  constructor(
    private readonly host: PointHost,
    private readonly elevation: Elevation | null,
    private readonly horizons: HorizonService | null,
    private readonly debug: DebugRecords,
  ) {}

  /** The crosshair moved (every frame of a camera move, DOM-12). */
  setLocation(lat: number, lon: number): void {
    if (lat === this.lat && lon === this.lon) return;
    this.lat = lat;
    this.lon = lon;
    this.updateAltitude(false);
  }

  /** Whether the profile shown belongs to the crosshair (PSUN-10). */
  get profileHere(): boolean {
    return this.horizonStatus === 'done' && sameLocation(this.horizonAt, this);
  }

  // ------------------------------------------------------------------ sun

  sun(instant: number): { azimuth: number; elevation: number; apparent: number; edge: number } {
    const s = sunPosition(this.lat, this.lon, instant);
    const apparent = apparentElevation(s.elevation);
    return { azimuth: s.azimuth, elevation: s.elevation, apparent, edge: upperEdge(s.elevation) };
  }

  events(day: Day): SunEvents {
    const key = `${this.lat},${this.lon},${day.start}`;
    if (this.eventsCache?.key !== key) this.eventsCache = { key, events: sunEvents(this.lat, this.lon, day) };
    return this.eventsCache.events;
  }

  /** The sunshine state at an instant (PSUN-2), or null while not computed yet. */
  state(instant: number): SunshineState | null {
    if (!this.profileHere) return null;
    const s = sunPosition(this.lat, this.lon, instant);
    return stateFor(this.profile, s.azimuth, upperEdge(s.elevation));
  }

  /** The sun periods of the day (PSUN-6, PSUN-7), or null while the horizon is computed. */
  periods(day: Day): SunPeriods | null {
    if (!this.profileHere) return null;
    const key = `${this.lat},${this.lon},${day.start}`;
    if (this.periodsCache?.key !== key) {
      const t0 = performance.now();
      const periods = sunPeriods(this.profile, this.lat, this.lon, day);
      this.debug.set('sunPeriodsMs', performance.now() - t0);
      this.periodsCache = { key, periods };
    }
    return this.periodsCache.periods;
  }

  /**
   * The strip from the point horizon (TIME-14, TIME-15): night at once; while the horizon is being
   * computed every other step is not computed yet; while the camera moves the previous strip stays.
   */
  strip(stepTimes: number[], moving: boolean): StepState[] {
    if (moving && this.keptStrip && this.keptStrip.length === stepTimes.length) return this.keptStrip;
    let states: StepState[];
    if (this.profileHere) {
      const key = `${this.lat},${this.lon},${stepTimes[0]},${stepTimes.length},${stepTimes[1] ?? 0}`;
      if (this.stripCache?.key !== key) {
        this.stripCache = { key, states: stripStates(this.profile, this.lat, this.lon, stepTimes) };
      }
      states = this.stripCache.states;
    } else {
      states = stepTimes.map((t) => (upperEdge(sunPosition(this.lat, this.lon, t).elevation) <= 0 ? 'night' : 'not computed'));
    }
    this.keptStrip = states;
    return states;
  }

  /** Keeps a strip while the camera moves (TIME-16), also one from another source. */
  keepStrip(states: StepState[]): void {
    this.keptStrip = states;
  }

  // ------------------------------------------------------------------ altitude

  /** Evaluates the altitude of the crosshair (ELEV-7, ELEV-8, ELEV-11). */
  updateAltitude(force: boolean): void {
    const here = { lat: this.lat, lon: this.lon };
    if (!force && sameLocation(this.altitudeFor, here)) return;
    if (!this.elevation) {
      this.altitude = { kind: 'unknown' };
      return;
    }
    const client = this.elevation.client;
    if (!force) {
      const held = altitudeIfHeld(client, here.lat, here.lon);
      if (held !== undefined) {
        this.altitudeFor = here;
        this.altitude = held === null ? { kind: 'unknown' } : { kind: 'known', m: held };
        this.host.changed();
        return;
      }
    }
    this.altitudeFor = here;
    this.altitude = { kind: 'loading' };
    this.host.changed();
    if (this.altitudeBusy) return; // the running evaluation asks again for the latest location
    void this.runAltitude(force);
  }

  private async runAltitude(force: boolean): Promise<void> {
    if (!this.elevation) return;
    this.altitudeBusy = true;
    try {
      for (;;) {
        const target = this.altitudeFor!;
        const client = this.elevation.client;
        // A new location asks again for tiles that failed before (NET-10).
        const record = client.beginComputation();
        let v: number | null;
        try {
          v = await altitude(client, target.lat, target.lon);
        } finally {
          client.endComputation();
          elevationReadLog.push(...record);
        }
        if (this.altitudeFor === target || sameLocation(this.altitudeFor, target)) {
          this.altitude = v === null ? { kind: 'unknown' } : { kind: 'known', m: v };
          this.host.changed();
          break;
        }
        force = false;
        // The crosshair moved on: its tiles may be held now.
        const held = altitudeIfHeld(client, this.altitudeFor!.lat, this.altitudeFor!.lon);
        if (held !== undefined) {
          this.altitude = held === null ? { kind: 'unknown' } : { kind: 'known', m: held };
          this.host.changed();
          break;
        }
      }
    } finally {
      this.altitudeBusy = false;
    }
    void force;
  }

  // ------------------------------------------------------------------ horizon

  /** The camera came to rest (HOR-10): computes the horizon of a new location. */
  rested(): void {
    if (this.horizonStatus !== 'none' && sameLocation(this.horizonAt, this)) return;
    this.computeHorizon();
  }

  /** The network returned (HOR-10, ELEV-11): computes again what is incomplete or unknown. */
  networkReturned(): void {
    if (this.altitude.kind === 'unknown') this.updateAltitude(true);
    if (this.horizonStatus === 'done' && sameLocation(this.horizonAt, this)) {
      const p = this.profile;
      if (!p || p.complete.some((c) => c !== 1)) this.computeHorizon();
    }
  }

  private computeHorizon(): void {
    this.horizonCtrl?.abort();
    const at = { lat: this.lat, lon: this.lon };
    this.horizonAt = at;
    this.horizonStatus = 'computing';
    this.profile = null;
    this.periodsCache = null;
    this.stripCache = null;
    this.keptStrip = null;
    this.host.changed();
    const replaced = this.horizonOverride?.(at.lat, at.lon);
    if (replaced !== undefined) {
      this.finish(at, { profile: replaced, reads: [], totalMs: 0, tilesMs: 0, samples: 0 });
      return;
    }
    if (!this.horizons) return;
    const recent = this.horizons.recent(at.lat, at.lon);
    if (recent) {
      this.finish(at, recent);
      return;
    }
    const ctrl = new AbortController();
    this.horizonCtrl = ctrl;
    this.horizons.compute(at.lat, at.lon, ctrl.signal).then(
      (r) => {
        if (ctrl.signal.aborted) return;
        this.debug.set('horizon', { totalMs: r.totalMs, tilesMs: r.tilesMs });
        this.debug.set('horizonTiles', countReads(r.reads));
        elevationReadLog.push(...r.reads);
        this.finish(at, r);
      },
      () => {},
    );
  }

  private finish(at: { lat: number; lon: number }, r: HorizonResult): void {
    if (this.horizonAt !== at) return;
    this.profile = r.profile;
    this.horizonStatus = 'done';
    this.periodsCache = null;
    this.stripCache = null;
    this.host.changed();
  }
}
