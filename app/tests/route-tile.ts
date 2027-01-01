import { striped } from './tile-picture.ts';

export const ROUTE_COLOUR = [0, 90, 200] as const;

let made: Buffer | undefined;

/**
 * A tile of the ski routes, all of them the same: a route of 32 pixels from west to east through the middle, and clear elsewhere,
 * as the server sends them.
 */
export function routeTile(): Buffer {
  return (made ??= striped((y) => [...ROUTE_COLOUR, y >= 112 && y < 144 ? 255 : 0]));
}
