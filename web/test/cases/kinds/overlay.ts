/**
 * Kind `overlay` (README 3.10): the app's overlay of one instant (SHADE-1 to SHADE-5) for a view,
 * computed afresh, with the sun of SHADE-2's reference point (the map centre) from the app's sun
 * model, or a synthetic sun (README 2.6), on B.6's terrain anchored at the map centre or on the
 * pinned tiles.
 *
 * `min_point_agreement_percent` (SHADE-6, B.7) traces two rays from every cell's sample point; it
 * is computed on pinned tiles only, where B.7 asks for it: on B.6's analytic terrain, where no ray
 * stops early on a plain, it would take minutes per case, and no case asks for it there.
 */
import { EARTH_RADIUS_M, globalPixel } from '../../../src/core/geo';
import { SHADE_RESOLUTIONS } from '../../../src/core/overlay/resolution';
import { CELL_SHADE, CELL_SUN, type OverlayGrid } from '../../../src/core/overlay/step';
import { sunPosition } from '../../../src/core/sun';
import type { SunDirection } from '../../../src/core/sunshine/state';
import type { KindAdapter } from '../engine/adapter';
import { caseEngine } from './terrain-common';

/** README 2.5: metres per degree of latitude for n, the distance north of the map centre. */
const M_PER_DEG_NORTH = 111_194.93;

export const overlay: KindAdapter<'overlay'> = async (input, ctx) => {
  const lat = input.lat as number;
  const lon = input.lon as number;
  const view = {
    lat,
    lon,
    zoom: input.zoom as number,
    widthPt: input.width_pt as number,
    heightPt: input.height_pt as number,
  };
  const sun: SunDirection =
    input.time !== undefined
      ? sunPosition(ctx.instant(input.time), lat, lon)
      : { azimuthDeg: input.sun_azimuth_deg as number, upperEdgeDeg: input.upper_edge_deg as number };
  const cellPt = SHADE_RESOLUTIONS[input.resolution as keyof typeof SHADE_RESOLUTIONS].cellPt;
  const { engine, reads, notPublished } = await caseEngine(ctx, { lat, lon }, input.terrain);
  const grid = await engine.overlayStep({ view, cellPt, sun }, ctx.signal);
  const readKeys = new Set([...reads.map((r) => r.key), ...ctx.tiles.reads.map((r) => r.key)]);
  const all = [...grid.states].map(stateText);
  const { lats } = grid.samplePoints();
  const result = {
    centre_cell: centreCells(grid).map((i) => stateText(grid.states[i] as number)),
    all_cells: all,
    known_cells: all.filter((_, i) => !Number.isNaN(grid.grounds[i] as number)),
    regions: {
      cells: all.map((state, i) => ({ north_m: ((lats[i] as number) - lat) * M_PER_DEG_NORTH, state })),
      cell_side_m: grid.layout.cellM,
    },
    shade5_tiles_only: [...readKeys].every((k) => shade5Allows(grid, k, notPublished)),
  };
  if (input.terrain !== undefined) return result;
  const agreement = await engine.agreementCells(grid, sun, ctx.signal);
  return { ...result, min_point_agreement_percent: agreement.percent };
};

function stateText(code: number): string {
  return code === CELL_SUN ? 'sun' : code === CELL_SHADE ? 'shade' : 'unknown';
}

/** The cells whose square contains the map centre: the frame's origin (s = v = 0). */
function centreCells(grid: OverlayGrid): number[] {
  const { layout } = grid;
  const h = layout.cellM / 2;
  const out: number[] = [];
  for (let l = 0; l < layout.lineCount; l++) {
    const v = (layout.firstLine + l) * layout.cellM;
    if (Math.abs(v) > h) continue;
    for (let k = layout.kMin[l] as number; k <= (layout.kMax[l] as number); k++) {
      if (Math.abs(k * layout.cellM) <= h) out.push((layout.offset[l] as number) + k - (layout.kMin[l] as number));
    }
  }
  return out;
}

/**
 * SHADE-5's allowed tiles: of zoom z_v, covering the computed area grown on every side by one cell
 * side and by one pixel of z_v; or a coarser tile (zoom 13 or 12) that ELEV-4 reads in place of such
 * a tile: one covering the same grown area plus one of its own pixels, read because a tile of the
 * next finer zoom was not published.
 */
function shade5Allows(grid: OverlayGrid, key: string, notPublished: ReadonlySet<string>): boolean {
  const [z, x, y] = key.split('/').map(Number) as [number, number, number];
  if (z > grid.zv || z < Math.min(12, grid.zv)) return false;
  if (z < grid.zv && ![...notPublished].some((k) => k.startsWith(`${z + 1}/`))) return false;
  const { area } = grid;
  const grow = grid.layout.cellM / EARTH_RADIUS_M / (Math.PI / 180);
  const poleward = Math.max(Math.abs(area.north), Math.abs(area.south)) + grow;
  const growLon = grow / Math.cos((Math.min(89, poleward) * Math.PI) / 180);
  const nw = globalPixel(area.north + grow, area.west - growLon, z);
  const se = globalPixel(area.south - grow, area.east + growLon, z);
  const pixelsOfZv = 2 ** (z - grid.zv);
  const margin = pixelsOfZv + (z < grid.zv ? 1 : 0);
  const colMin = Math.floor(nw.x - margin);
  const colMax = Math.ceil(se.x + margin);
  const rowMin = Math.floor(nw.y - margin);
  const rowMax = Math.ceil(se.y + margin);
  const across = 2 ** z;
  for (let tx = Math.floor(colMin / 512); tx <= Math.floor(colMax / 512); tx++) {
    if (((tx % across) + across) % across !== x) continue;
    if (y >= Math.floor(rowMin / 512) && y <= Math.floor(rowMax / 512)) return true;
  }
  return false;
}
