// The kind `overlay` (spec/cases/README.md 3.10): the `Sun & shade` overlay of one instant (OVL-3),
// by the app's `overlayGrid` and `computeOverlayStep`, for a map view of the given centre, zoom and
// size with the cell size of the given resolution (OVL-9), afresh and for this instant only.
//
// - The cell states are LIGHT-1's: night is shade (`CELL_NIGHT`).
// - `centre_cell`: every cell that contains the map centre (one, or two or four on shared edges).
// - `known_cells`: every cell but those whose own ground height (zoom 14, TERR-4) is unknown, which
//   the app's `elevation` tells after the overlay; at night every cell.
// - `regions`: the northward distance of a sample point from the centre's parallel is (latitude −
//   latitude of the centre) × 111 194.93 m (README 2.5); `edge_cells` leaves out the cells within
//   that many cell sides (the cell in pt × `metresPerPt` at the centre) of a bound.
// - `min_point_agreement_percent`: each cell's state against `pointState` at its sample point, with the
//   overlay's sun, from `computeHorizon` traced at the two grid azimuths around the sun's azimuth
//   (D6.1), one row of cells at a time so that memory stays flat.
// - `shade5_tiles_only`: no tile read by the overlay, neither in the app's record nor from the runner.

import type { LatLon } from '../../../src/core/types.ts';
import { type CaseFile, MalformedCase } from '../case-file.ts';
import { caseInstant } from '../case-time.ts';
import { compareAtLeast, compareExact, expects, type Finding, ownFinding } from '../compare.ts';
import type { CaseContext } from '../context.ts';
import { gridAround, lightState } from './point-state.ts';

type Core = typeof import('../../../src/core/overlay.ts') &
  typeof import('../../../src/core/horizon.ts') &
  typeof import('../../../src/core/sunshine.ts') &
  typeof import('../../../src/core/sun.ts') &
  typeof import('../../../src/core/earth.ts') &
  typeof import('../../../src/core/terrain.ts');
type SunPosition = import('../../../src/core/sun.ts').SunPosition;

/** README 2.5. */
const METRES_PER_DEGREE = 111_194.93;
const STATES = ['sun', 'shade', 'unknown', 'shade'] as const;

/** How many cells have each state. */
function tally(states: readonly string[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const s of states) out[s] = (out[s] ?? 0) + 1;
  return out;
}

export async function check(c: CaseFile, ctx: CaseContext<Core>): Promise<Finding[]> {
  const calc = ctx.calc;
  const centre: LatLon = { lat: c.input.number('lat'), lon: c.input.number('lon') };
  const zoom = c.input.number('zoom');
  const widthPt = c.input.number('width_pt');
  const heightPt = c.input.number('height_pt');
  const resolution = c.input.string('resolution');
  if (!Object.hasOwn(calc.RESOLUTIONS, resolution))
    throw new MalformedCase(
      `input.resolution must be "Fast", "Normal" or "Detailed", found ${JSON.stringify(resolution)}`,
    );
  const cellPt = calc.RESOLUTIONS[resolution as keyof Core['RESOLUTIONS']].cellPt;

  const synthetic = c.input.has('terrain');
  if (synthetic && c.dem.length > 0) throw new MalformedCase('a case on synthetic terrain has dem = [] (README 2.5)');
  const terrain = synthetic ? ctx.synthetic(centre, c.input.table('terrain')) : ctx.terrain(c.dem);

  let t = 0;
  let stated: (SunPosition & { upperEdge: number }) | undefined;
  if (c.input.has('sun_azimuth_deg') || c.input.has('upper_edge_deg')) {
    if (c.input.has('date') || c.input.has('time'))
      throw new MalformedCase('a case has either a synthetic sun or a date, time and zone (README 2.6)');
    const edge = c.input.number('upper_edge_deg');
    stated = { azimuth: c.input.number('sun_azimuth_deg'), elevation: edge - calc.SUN_SEMI_DIAMETER, upperEdge: edge };
  } else t = caseInstant(c.input.string('date'), c.input.string('time'), c.input.string('zone'));

  const grid = calc.overlayGrid({ centre, zoom, widthPt, heightPt }, cellPt);
  const cells = await calc.computeOverlayStep(terrain, grid, t, stated === undefined ? undefined : { sun: stated });
  const noTileRead = terrain.tilesRead.size === 0 && ctx.tileRequests().length === 0;
  const sun: SunPosition = stated ?? calc.overlaySun(grid, t);
  const state = (i: number): string => STATES[cells[i] as number] ?? `byte ${cells[i]}`;
  const at = (col: number, row: number): number => row * grid.cols + col;
  const all = Array.from(cells, (_, i) => state(i));

  const findings: Finding[] = [];
  findings.push(...compareExact(c, 'shade5_tiles_only', noTileRead));

  if (expects(c, 'centre_cell')) {
    const w = calc.project(centre, zoom);
    const span = (v: number): number[] => {
      const f = v / cellPt;
      return Number.isInteger(f) ? [f - 1, f] : [Math.floor(f)];
    };
    const found: string[] = [];
    for (const r of span(w.y)) for (const col of span(w.x)) found.push(state(at(col - grid.c0, r - grid.r0)));
    const ok = found.every((s) => s === c.expected.centre_cell);
    findings.push(ownFinding(c, 'centre_cell', ok, found.length === 1 ? found[0] : found));
  }

  if (expects(c, 'all_cells')) {
    const ok = all.length > 0 && all.every((s) => s === c.expected.all_cells);
    findings.push(ownFinding(c, 'all_cells', ok, tally(all)));
  }

  if (expects(c, 'known_cells')) {
    // A cell is left out only where its own ground height was needed and unknown: never at night.
    const known: string[] = [];
    for (let row = 0; row < grid.rows; row++)
      for (let col = 0; col < grid.cols; col++) {
        const i = at(col, row);
        if (cells[i] === calc.CELL_UNKNOWN) {
          const p = calc.cellPoint(grid, col, row);
          await terrain.ensure(calc.elevationTiles(p, 14));
          if (Number.isNaN(calc.elevation(terrain, p, 14))) continue;
        }
        known.push(state(i));
      }
    const ok = known.length > 0 && known.every((s) => s === c.expected.known_cells);
    findings.push(ownFinding(c, 'known_cells', ok, tally(known)));
  }

  if (expects(c, 'regions')) {
    const regions = c.expected.regions;
    if (!Array.isArray(regions)) throw new MalformedCase('expected.regions must be an array of tables');
    const edgeCells = Object.hasOwn(c.tolerance, 'edge_cells') ? c.tolerance.edge_cells : 0;
    if (typeof edgeCells !== 'number' || !Number.isInteger(edgeCells) || edgeCells < 0)
      throw new MalformedCase('tolerance.edge_cells must be a whole number, 0 or more');
    const margin = edgeCells * cellPt * calc.metresPerPt(centre.lat, zoom);
    const north = new Float64Array(cells.length);
    for (let row = 0; row < grid.rows; row++)
      for (let col = 0; col < grid.cols; col++)
        north[at(col, row)] = (calc.cellPoint(grid, col, row).lat - centre.lat) * METRES_PER_DEGREE;
    regions.forEach((region, r) => {
      const reg = region as Record<string, unknown>;
      const from = reg.north_from_m;
      const to = reg.north_to_m;
      const want = reg.state;
      if (
        (from !== undefined && typeof from !== 'number') ||
        (to !== undefined && typeof to !== 'number') ||
        typeof want !== 'string'
      )
        throw new MalformedCase(`expected.regions[${r}] needs a state and numeric bounds`);
      const lo = (from as number | undefined) ?? Number.NEGATIVE_INFINITY;
      const hi = (to as number | undefined) ?? Number.POSITIVE_INFINITY;
      const found: string[] = [];
      for (let i = 0; i < cells.length; i++) {
        const v = north[i] as number;
        if (!(v >= lo && v < hi)) continue;
        if (Math.abs(v - lo) <= margin || Math.abs(v - hi) <= margin) continue;
        found.push(state(i));
      }
      const ok = found.length > 0 && found.every((s) => s === want);
      findings.push(
        ownFinding(c, 'regions', ok, tally(found), {
          at: `regions[${r}]`,
          expected: region,
          tolerance: ['edge_cells'],
        }),
      );
    });
  }

  if (expects(c, 'min_point_agreement_percent')) {
    const indices = gridAround(sun.azimuth, calc.HORIZON_AZIMUTHS);
    let agree = 0;
    for (let row = 0; row < grid.rows; row++) {
      for (let col = 0; col < grid.cols; col++) {
        const p = calc.cellPoint(grid, col, row);
        const horizon = await calc.computeHorizon(terrain, p, { azimuthIndices: indices });
        if (lightState(calc.pointState(t, p, horizon, sun)) === state(at(col, row))) agree++;
      }
    }
    findings.push(
      ...compareAtLeast(
        c,
        'min_point_agreement_percent',
        cells.length === 0 ? Number.NaN : (100 * agree) / cells.length,
      ),
    );
  }
  return findings;
}
