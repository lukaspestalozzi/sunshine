/**
 * The terrain behind the crosshair's results (`PointTerrain` of ./point.ts), on the terrain core:
 *
 * - the altitude (ELEV-5 at DEM zoom 12) on the main thread, with its own decoded tiles, so that it
 *   is known in the same frame where its tiles are held (ELEV-7; architecture section 6);
 * - the horizon (HOR-1 to HOR-8) in the engine worker F, its tiles fetched here (tile RPC);
 * - the state and the periods from the profile alone (PSUN-2, PSUN-6, PSUN-7; HOR-10: no tile read).
 *
 * Every tile goes through the DEM byte source, by need (purpose and epoch, NET-10).
 *
 * A horizon injected by the tests (STEPS.md 4.3) replaces the traced profile. Its ground is the
 * altitude's: with the ground height unknown the horizon is unknown (HOR-8), and no tile is read
 * for it but the altitude's (architecture §11 G3).
 */
import { ElevationService, decodingSource } from '../core/elevation/elevation';
import type { HorizonProfile } from '../core/horizon/profile';
import { AZIMUTH_COUNT, AZIMUTH_STEP_DEG, emptyProfile, setAzimuth } from '../core/horizon/profile';
import type { DemTileKey, DemTileResult } from '../core/ports/dem-tile-source';
import type { WebpDecoder } from '../core/ports/webp-decoder';
import { sunPosition } from '../core/sun';
import { sunPeriods } from '../core/sunshine/periods';
import { pointSunshine } from '../core/sunshine/state';
import type { HorizonOverride, HorizonOverrideRow, SunOverride } from '../ports/overrides';
import type { DemBytes } from '../services/tiles/dem-bytes';
import type { HorizonJobArgs } from '../services/workers/jobs';
import type { WorkerHost } from '../services/workers/host';
import type { HorizonOutcome, PointTerrain } from './point';

/** ELEV-5: the altitude's DEM zoom. */
export const ALTITUDE_ZOOM = 12;
/** The main thread's decoded zoom-12 tiles (≤ 4 per location). */
const ALTITUDE_CAPACITY = 16;
/** Among the elevation server's waiting requests: the altitude first, then the horizon. */
const ALTITUDE_PRIORITY = 2;
const HORIZON_PRIORITY = 1;

export interface TerrainDeps {
  readonly dem: DemBytes;
  readonly decoder: WebpDecoder;
  /** Engine worker F, whose tile source is `hostTiles(dem)`. */
  readonly foreground: Pick<WorkerHost, 'run'>;
  readonly horizonOverride: HorizonOverride;
  /** A test's synthetic sun (STEPS.md step 202): while it is active, horizons are traced in full. */
  readonly sunOverride: SunOverride;
}

/** The job's need as the host passes it to its tile source: `<purpose>#<epoch>`. */
export function needOf(purpose: 'horizon' | 'overlay', epoch: number): string {
  return `${purpose}#${epoch}`;
}

/** The host's tile source over the DEM byte source, reading the need from the job's purpose. */
export function hostTiles(dem: DemBytes) {
  return (key: DemTileKey, need: string, signal: AbortSignal): Promise<DemTileResult> => {
    const [purpose, epoch] = need.split('#');
    const overlay = purpose === 'overlay';
    return dem.source(overlay ? 'overlay' : 'horizon', Number(epoch ?? 0), overlay ? 0 : HORIZON_PRIORITY)(key, signal);
  };
}

/** STEPS.md 4.3: an injected profile on HOR-1's grid; later rows override earlier ones. */
export function profileFromRows(rows: readonly HorizonOverrideRow[], groundM: number): HorizonProfile {
  const profile = emptyProfile(groundM, NaN, NaN);
  for (let i = 0; i < AZIMUTH_COUNT; i++) {
    const a = i * AZIMUTH_STEP_DEG;
    let row: HorizonOverrideRow | undefined;
    for (const r of rows) {
      const [from, to] = r.azimuths;
      const span = (((to - from) % 360) + 360) % 360;
      if ((((a - from) % 360) + 360) % 360 <= span) row = r;
    }
    if (row === undefined) continue;
    const complete = row.upperDeg === null || row.upperDeg <= row.angleDeg;
    setAzimuth(profile, i, {
      angleDeg: row.angleDeg,
      lowerDeg: row.angleDeg,
      upperDeg: complete ? row.angleDeg : (row.upperDeg as number),
      complete,
    });
  }
  return profile;
}

/** HOR-10: complete at every grid azimuth. */
export function isComplete(profile: HorizonProfile): boolean {
  return profile.complete.every((c) => c === 1);
}

export function createTerrain(deps: TerrainDeps): PointTerrain<HorizonProfile> {
  // The altitude's need, read by its tile source when a load starts.
  let altitudeEpoch = 0;
  const elevation = new ElevationService({
    source: decodingSource(
      (key, signal) => deps.dem.source('altitude', altitudeEpoch, ALTITUDE_PRIORITY)(key, signal),
      deps.decoder,
    ),
    capacity: ALTITUDE_CAPACITY,
  });

  function altitude(
    at: { lat: number; lon: number },
    epoch: number,
    signal: AbortSignal,
  ): number | 'unknown' | Promise<number | 'unknown'> {
    const held = elevation.heightAtHeld(at.lat, at.lon, ALTITUDE_ZOOM);
    if (held !== undefined) return Number.isNaN(held) ? 'unknown' : held;
    altitudeEpoch = epoch;
    return elevation
      .heightAt(at.lat, at.lon, ALTITUDE_ZOOM, signal)
      .then((h): number | 'unknown' => (Number.isNaN(h) ? 'unknown' : h));
  }

  async function horizon(
    at: { lat: number; lon: number },
    epoch: number,
    signal: AbortSignal,
  ): Promise<HorizonOutcome<HorizonProfile>> {
    const rows = deps.horizonOverride(at);
    if (rows !== undefined) {
      const ground = await altitude(at, epoch, signal);
      signal.throwIfAborted();
      if (ground === 'unknown') return { ground: 'unknown' };
      const profile = profileFromRows(rows, ground);
      return { ground: 'known', profile, complete: isComplete(profile) };
    }
    // HOR-5's early stop keeps every state of the app's own sun only (core/horizon/horizon.ts).
    const args: HorizonJobArgs = { lat: at.lat, lon: at.lon, yearClamp: deps.sunOverride() === null };
    const job = deps.foreground.run<HorizonProfile | null>('horizon', args, {
      priority: 1,
      purpose: needOf('horizon', epoch),
      signal,
    });
    const outcome = await job.outcome;
    if (outcome.status === 'cancelled') throw (signal.reason as Error | undefined) ?? new Error('horizon cancelled');
    if (outcome.status === 'failed') throw new Error(`horizon: ${outcome.message}`);
    const profile = outcome.value;
    if (profile === null) return { ground: 'unknown' };
    return { ground: 'known', profile, complete: isComplete(profile) };
  }

  return {
    altitude,
    horizon,
    networkReturned: () => deps.dem.networkReturned(),
    state: (profile, sun) => pointSunshine(profile, sun),
    periods(profile, day, at) {
      const periods = sunPeriods(profile, (t) => sunPosition(t, at.lat, at.lon), day.start, day.end);
      return periods === 'unknown' ? 'unknown' : periods.map(([start, end]) => ({ start, end }));
    },
  };
}
