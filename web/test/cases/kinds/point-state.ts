/**
 * Kind `point-state` (README 3.9): the sunshine state at the crosshair (PSUN-2, DOM-25, DOM-26),
 * from the horizon of the position and the sun of the app's sun model at each time, or a
 * synthetic sun (README 2.6). On pinned tiles the whole profile is traced, as the app does, with
 * HOR-5's early stop where the sun is the app's own; on synthetic terrain only the grid azimuths
 * around the sun's azimuths.
 */
import { gridAzimuthsAround } from '../../../src/core/horizon/profile';
import { sunPosition } from '../../../src/core/sun';
import { pointSunshine, type SunDirection } from '../../../src/core/sunshine/state';
import type { KindAdapter } from '../engine/adapter';
import { caseEngine } from './terrain-common';

export const pointState: KindAdapter<'point-state'> = async (input, ctx) => {
  const at = { lat: input.lat as number, lon: input.lon as number };
  const suns: SunDirection[] =
    input.times !== undefined
      ? input.times.map((t) => sunPosition(ctx.instant(t), at.lat, at.lon))
      : (input.upper_edge_deg ?? []).map((e) => ({ azimuthDeg: input.sun_azimuth_deg as number, upperEdgeDeg: e }));
  const { engine } = await caseEngine(ctx, at, input.terrain);
  const azimuths =
    input.terrain === undefined ? undefined : [...new Set(suns.flatMap((s) => gridAzimuthsAround(s.azimuthDeg)))];
  const profile = await engine.horizon(
    at,
    azimuths === undefined
      ? { yearClamp: input.times !== undefined, signal: ctx.signal }
      : { azimuths, signal: ctx.signal },
  );
  return { states: suns.map((sun) => pointSunshine(profile, sun)) };
};
