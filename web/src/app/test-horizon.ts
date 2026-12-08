// The tests' replacement of the horizon computation (STEPS.md "Steps: test seams of the horizon";
// TEST-4 allows replacing the horizon profile): a uniform complete or incomplete profile on the grid
// of HOR-1, with complete sectors of another angle. Only used when the page's test configuration
// asks for it (SEAMS.md); the app computes horizons from terrain otherwise.

import { heightBound } from '../core/geo';
import { GRID, GRID_STEP, type HorizonProfile } from '../core/horizon';

type Override =
  | { kind: 'complete'; angle: number; sectors?: { from: number; to: number; angle: number }[] }
  | { kind: 'incomplete'; lower: number; upper: number };

function inSector(a: number, from: number, to: number): boolean {
  const span = (((to - from) % 360) + 360) % 360;
  const off = (((a - from) % 360) + 360) % 360;
  return off <= span + 1e-9;
}

export function HORIZON_TEST_PROFILE(raw: unknown, lat: number, lon: number): HorizonProfile | null {
  const o = raw as Override;
  const angle = new Float32Array(GRID);
  const upper = new Float32Array(GRID);
  const complete = new Uint8Array(GRID);
  for (let i = 0; i < GRID; i++) {
    const az = i * GRID_STEP;
    if (o.kind === 'incomplete') {
      angle[i] = o.lower;
      upper[i] = o.upper;
      complete[i] = o.upper <= o.lower ? 1 : 0;
    } else {
      let a = o.angle;
      for (const s of o.sectors ?? []) if (inSector(az, s.from, s.to)) a = s.angle;
      angle[i] = a;
      upper[i] = a;
      complete[i] = 1;
    }
  }
  return { lat, lon, ground: 0, eye: 1.7, heightBound: heightBound(lat, lon), angle, upper, complete };
}
