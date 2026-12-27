import { type Horizon, HorizonSearch } from '../core/horizon';
import type { Position } from '../core/map';
import type { DemTile } from '../core/terrain';
import { readTile, reportRejections, startDecoder } from './decoder';
import { HorizonTiles } from './horizon-tiles';

/** What the page sends: a position whose horizon it wants, which ends the search before, and the tiles that this asks for. */
export type HorizonMessage =
  | { readonly id: number; readonly position: Position }
  | { readonly tile: DemTile; readonly content: ArrayBuffer | 'not published' | 'unavailable' };

/** What the page gets for a search: the tiles that it needs next, and in the end the horizon. */
export type HorizonAnswer =
  | { readonly id: number; readonly wanted: readonly DemTile[] }
  /** The content was no tile (TERR-1). */
  | { readonly id: number; readonly spoilt: DemTile }
  | {
      readonly id: number;
      readonly horizon: Horizon | 'no horizon';
      /** How long the calculation took, without the tiles. */
      readonly ms: number;
      /** So many tiles were here from an earlier search. */
      readonly fromMemory: number;
      /** What the heights here take. */
      readonly bytes: number;
    };

const tiles = new HorizonTiles();
let search: { readonly id: number; readonly steps: HorizonSearch; ms: number } | null = null;

const send = (answer: HorizonAnswer) => self.postMessage(answer);

self.onmessage = async ({ data: message }: MessageEvent<WebAssembly.Module | HorizonMessage>) => {
  if (message instanceof WebAssembly.Module) {
    startDecoder(message);
    return;
  }
  if ('position' in message) {
    const steps = new HorizonSearch(message.position, tiles.begin());
    search = { id: message.id, steps, ms: 0 };
    tiles.prepare(steps.nearTiles());
  } else {
    const { tile, content } = message;
    const heights = typeof content === 'string' ? content : await readTile(content);
    tiles.give(tile, heights ?? 'unavailable');
    if (!heights && search) send({ id: search.id, spoilt: tile });
  }
  goOn();
};

function goOn(): void {
  if (!search) return;
  const { id, steps } = search;
  const start = performance.now();
  const horizon = steps.advance();
  search.ms += performance.now() - start;
  const wanted = tiles.takeWanted();
  if (!horizon) {
    if (wanted.length > 0) send({ id, wanted });
    return;
  }
  send({ id, horizon, ms: search.ms, fromMemory: tiles.foundCount, bytes: tiles.bytes });
  search = null;
}

reportRejections();
