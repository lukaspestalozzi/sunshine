// The addresses of the tiles (SRC-1). Private to data/: the map tile loader and the elevation store
// build their requests from here. No parameter is ever added (NETW-5: no cache busting).

import type { TileKey } from '../core/types.ts';

/** OpenTopoMap: PNG, 256 px (SRC-1). */
export function mapTileUrl(k: TileKey): string {
  return `https://tile.opentopomap.org/${k.z}/${k.x}/${k.y}.png`;
}

/** Mapterhorn: lossless WebP, 512 px, Terrarium (SRC-1). */
export function elevationTileUrl(k: TileKey): string {
  return `https://tiles.mapterhorn.com/${k.z}/${k.x}/${k.y}.webp`;
}
