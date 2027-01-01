import { northing, type Position } from './map';
import { INLAND, OUTLINES } from './winter-area';

/** The winter map's tiles are shown one tile zoom finer than those of OpenTopoMap (EARTH-4). */
export const WINTER_TILE_PT = 128;
/** The tile zooms of the winter map. Up to `sheets` it reaches beyond the border, from the next one on it ends there (VIEW-15). */
export const WINTER_ZOOMS = { first: 7, sheets: 16, last: 19 } as const;

/** A point of the world's square map, from 0 to 1 eastward and southward. */
type Point = readonly [x: number, y: number];

const pointAt = ({ lat, lon }: Position): Point => [(lon + 180) / 360, (1 - northing(lat) / Math.PI) / 2];

const outlines = OUTLINES.map(({ z, corners }) => ({
  z,
  corners: corners.split(', ').map((corner) => {
    const [lon, lat] = corner.split(' ').map(Number) as [number, number];
    return pointAt({ lat, lon });
  }),
}));
/** In some rows lies no tile. */
const inland = INLAND.rows.split(',').map((row) => (row ? row.split(' ').map(Number) : []));

/** The outline of the winter map at a tile zoom up to `WINTER_ZOOMS.sheets`. */
function outlineAt(z: number): readonly Point[] {
  const found = outlines.findLast((outline) => outline.z <= z);
  if (!found) throw new Error(`The winter map has no tile zoom ${z}`);
  return found.corners;
}

function isInside([x, y]: Point, corners: readonly Point[]): boolean {
  let isIn = false;
  let [beforeX, beforeY] = corners.at(-1) as Point;
  for (const [cornerX, cornerY] of corners) {
    if (cornerY > y !== beforeY > y && x < cornerX + ((beforeX - cornerX) * (y - cornerY)) / (beforeY - cornerY)) isIn = !isIn;
    [beforeX, beforeY] = [cornerX, cornerY];
  }
  return isIn;
}

/** Whether a line between two points touches the square from 0 to 1. */
function touchesTile([x0, y0]: Point, [x1, y1]: Point): boolean {
  let [from, to] = [0, 1];
  for (const [start, step] of [
    [x0, x1 - x0],
    [y0, y1 - y0],
  ] as const) {
    if (step === 0) {
      if (start < 0 || start > 1) return false;
      continue;
    }
    const [one, other] = [-start / step, (1 - start) / step];
    from = Math.max(from, Math.min(one, other));
    to = Math.min(to, Math.max(one, other));
  }
  return from <= to;
}

/**
 * What a tile of the winter map has a picture of: all of its area, nothing, or the part within an outline, whose corners are
 * parts of the tile's width and height.
 */
export function pictureOf(z: number, x: number, y: number): 'all' | 'nothing' | readonly Point[] {
  if (z > WINTER_ZOOMS.sheets) {
    const scale = 2 ** (z - INLAND.z);
    const [column, row] = [Math.floor(x / scale) - INLAND.x, Math.floor(y / scale) - INLAND.y];
    const passed = inland[row]?.filter((end) => end <= column).length ?? 0;
    return passed % 2 === 1 ? 'all' : 'nothing';
  }
  const corners = outlineAt(z).map(([cornerX, cornerY]): Point => [cornerX * 2 ** z - x, cornerY * 2 ** z - y]);
  if (corners.some((corner, i) => touchesTile(corners.at(i - 1) as Point, corner))) return corners;
  return isInside([0.5, 0.5], corners) ? 'all' : 'nothing';
}

/** Whether the winter map has a picture of a place at a map zoom (VIEW-15). */
export function hasWinterMap(position: Position, zoom: number): boolean {
  const z = Math.min(WINTER_ZOOMS.sheets, Math.floor(zoom + 2.5));
  return isInside(pointAt(position), outlineAt(z));
}
