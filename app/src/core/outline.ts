import { northing, type Position } from './map';

/** A point of the world's square map, from 0 to 1 eastward and southward. */
export type Point = readonly [x: number, y: number];
/** The corners of an area. */
export type Outline = readonly Point[];

const pointAt = ({ lat, lon }: Position): Point => [(lon + 180) / 360, (1 - northing(lat) / Math.PI) / 2];

/** Reads an outline that is written as `longitude latitude` of each corner. */
export const outlineOf = (corners: string): Outline =>
  corners.split(', ').map((corner) => {
    const [lon, lat] = corner.split(' ').map(Number) as [number, number];
    return pointAt({ lat, lon });
  });

/** Whether a place lies in an area. */
export const isWithinOutline = (outline: Outline, position: Position) => isInside(pointAt(position), outline);

function isInside([x, y]: Point, corners: Outline): boolean {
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

/** What of a tile lies in an area: all of it, nothing, or the part within corners that are parts of the tile's width and height. */
export type Part = 'all' | 'nothing' | Outline;

export function partWithin(outline: Outline, z: number, x: number, y: number): Part {
  const corners = outline.map(([cornerX, cornerY]): Point => [cornerX * 2 ** z - x, cornerY * 2 ** z - y]);
  if (corners.some((corner, i) => touchesTile(corners.at(i - 1) as Point, corner))) return corners;
  return isInside([0.5, 0.5], corners) ? 'all' : 'nothing';
}
