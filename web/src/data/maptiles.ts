// The map tiles of the view: loading, blank tiles, retries (NETW-6, NETW-8, VIEW-6; D4.7). A typed
// stub: package 17 writes it.
// biome-ignore-all lint/correctness/noUnusedFunctionParameters: a stub names its parameters as D4 does

import { type ReadonlySignal, signal } from '@preact/signals';
import type { AppContext } from '../app/context.ts';
import type { TileKey } from '../core/types.ts';

export type MapTile =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly image: ImageBitmap }
  | { readonly status: 'blank' };

export interface MapTileLoader {
  /** The tiles that the view needs now; requests for others are cancelled or dropped. */
  want(keys: readonly TileKey[]): void;
  get(key: TileKey): MapTile;
  /** Bumps when a wanted tile changes its status. */
  readonly version: ReadonlySignal<number>;
}

/** Inert: no tile is requested; each one is loading for ever. */
export function createMapTileLoader(ctx: AppContext): MapTileLoader {
  return {
    want(): void {},
    get: () => ({ status: 'loading' }),
    version: signal(0),
  };
}
