/**
 * Kind `horizon` (README 3.7): the app's horizon (HOR-1 to HOR-7) at the case's azimuths, from
 * B.6's synthetic terrain or the pinned tiles, and the eye height (HOR-2). Only the grid azimuths
 * that DOM-25 uses at those azimuths are traced; each is the profile's own value.
 */
import { gridAzimuthsAround, horizonAt } from '../../../src/core/horizon/profile';
import type { KindAdapter } from '../engine/adapter';
import { caseEngine } from './terrain-common';

export const horizon: KindAdapter<'horizon'> = async (input, ctx) => {
  const at = { lat: input.lat as number, lon: input.lon as number };
  const many = Array.isArray(input.azimuth_deg);
  const azimuths: readonly number[] =
    input.azimuth_deg === undefined ? [] : Array.isArray(input.azimuth_deg) ? input.azimuth_deg : [input.azimuth_deg];
  const { engine } = await caseEngine(ctx, at, input.terrain);
  const grid = [...new Set(azimuths.flatMap(gridAzimuthsAround))];
  const profile = await engine.horizon(at, { azimuths: grid, signal: ctx.signal });
  // HOR-8: without a ground height there is no profile, so no field can be computed.
  if (profile === undefined) return {};
  const values = azimuths.map((a) => horizonAt(profile, a));
  const each = <T>(f: (v: (typeof values)[number]) => T): T | readonly T[] =>
    many ? values.map(f) : (values.map(f)[0] as T);
  return {
    eye_m: profile.eyeM,
    ...(azimuths.length === 0
      ? {}
      : {
          angle_deg: each((v) => v.angleDeg),
          complete: each((v) => v.complete),
          lower_deg: each((v) => v.lowerDeg),
          upper_deg: each((v) => v.upperDeg),
        }),
  };
};
