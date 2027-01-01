import type { Position } from './map';
import { isWithinOutline, type Outline, outlineOf, type Part, partWithin } from './outline';
import { INLAND, OUTLINES } from './winter-area';

/** The winter map's tiles are shown one tile zoom finer than those of OpenTopoMap (EARTH-4). */
export const WINTER_TILE_PT = 128;
/** The tile zooms of the winter map. Up to `sheets` it reaches beyond the border, from the next one on it ends there (VIEW-15). */
export const WINTER_ZOOMS = { first: 7, sheets: 16, last: 19 } as const;

const outlines = OUTLINES.map(({ z, corners }) => ({ z, corners: outlineOf(corners) }));
/** In some rows lies no tile. */
const inland = INLAND.rows.split(',').map((row) => (row ? row.split(' ').map(Number) : []));

/** The outline of the winter map at a tile zoom up to `WINTER_ZOOMS.sheets`. */
function outlineAt(z: number): Outline {
  const found = outlines.findLast((outline) => outline.z <= z);
  if (!found) throw new Error(`The winter map has no tile zoom ${z}`);
  return found.corners;
}

/** What a tile of the winter map has a picture of. */
export function pictureOf(z: number, x: number, y: number): Part {
  if (z > WINTER_ZOOMS.sheets) {
    const scale = 2 ** (z - INLAND.z);
    const [column, row] = [Math.floor(x / scale) - INLAND.x, Math.floor(y / scale) - INLAND.y];
    const passed = inland[row]?.filter((end) => end <= column).length ?? 0;
    return passed % 2 === 1 ? 'all' : 'nothing';
  }
  return partWithin(outlineAt(z), z, x, y);
}

/** Whether the winter map has a picture of a place at a map zoom (VIEW-15). */
export function hasWinterMap(position: Position, zoom: number): boolean {
  const z = Math.min(WINTER_ZOOMS.sheets, Math.floor(zoom + 2.5));
  return isWithinOutline(outlineAt(z), position);
}
