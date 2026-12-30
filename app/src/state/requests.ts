import { type ReadonlySignal, signal } from '@preact/signals';
import type { Position } from '../core/map';
import type { DemTile } from '../core/terrain';
import type { Port, TileAnswer } from '../platform/port';
import { followLocation } from './location';
import { isSamePosition, mapView } from './view';

/** NETW-4. The gate has the same limit. It is kept here, too, because the gate can't let one request pass another. */
const IN_PROGRESS = 5;
/**
 * So much of the tiles stays as it came, so that places around ask for none of them again. That is about 350 tiles in the
 * Alps. In the plains of the north one horizon needs 250, which are smaller.
 */
const KEPT_BYTES = 48 * 1024 * 1024;
/**
 * In a very large window the worker of the overlay can't hold the heights of one time, and asks for them again at the next
 * one. At zoom 11, the tiles of such a window take up to 14 bytes for each square pt.
 */
const KEPT_BYTES_PER_SQUARE_PT = 20;

export type ElevationAnswer =
  | { readonly kind: 'tile'; readonly from: 'network' | 'storage' | 'memory'; readonly data: ArrayBuffer }
  | Exclude<TileAnswer, { readonly kind: 'tile' }>;

/** Where the tiles came from that something needed (CFG-4). */
export interface TileCounts {
  readonly network: number;
  readonly storage: number;
  readonly memory: number;
  readonly unavailable: number;
}
export const NO_TILES: TileCounts = { network: 0, storage: 0, memory: 0, unavailable: 0 };

export const countOne = (counts: TileCounts, source: keyof TileCounts): TileCounts => ({ ...counts, [source]: counts[source] + 1 });

export const keyOf = ({ z, x, y }: DemTile) => `${z}/${x}/${y}`;

/** What needs a tile, in the order in which it gets it: the overlay is that of the selected time, the day its other times. */
const NEEDS = ['height', 'horizon', 'overlay', 'day'] as const;
export type Need = (typeof NEEDS)[number];

interface Reader {
  readonly need: () => Need;
  readonly resolve: (answer: ElevationAnswer) => void;
  readonly reject: (error: unknown) => void;
}

interface Request {
  readonly tile: DemTile;
  readonly readers: Set<Reader>;
  /** While it is in progress. */
  controller: AbortController | null;
}

/** Every request for an elevation tile. One that several need at the same time is sent once (NETW-3). */
export class ElevationRequests {
  private readonly port: Pick<Port, 'tile'>;
  /** The longest unused first. */
  private readonly kept = new Map<string, Exclude<TileAnswer, { kind: 'unavailable' }>>();
  /** Nobody asks for these again, until the map rests at another location or the network returns (NETW-8). */
  private readonly failed = new Set<string>();
  private readonly open = new Map<string, Request>();
  private readonly bytes = signal(0);

  constructor(port: Pick<Port, 'tile' | 'isOnline'>) {
    this.port = port;
    port.isOnline.subscribe((isOnline) => {
      if (isOnline) this.startAgain();
    });
    clearAtRestElsewhere(this.failed);
  }

  /** What the kept tiles take. */
  get keptBytes(): ReadonlySignal<number> {
    return this.bytes;
  }

  /** Reads a tile. What needs it can change while it waits. `signal` drops the request, unless another needs it. */
  read(tile: DemTile, need: Need | (() => Need), signal: AbortSignal): Promise<ElevationAnswer> {
    const key = keyOf(tile);
    const kept = this.kept.get(key);
    if (kept) {
      this.keep(key, kept);
      return Promise.resolve(copyOf(kept, 'memory'));
    }
    if (this.failed.has(key)) return Promise.resolve({ kind: 'unavailable' });
    return new Promise((resolve, reject) => {
      signal.throwIfAborted();
      const request = this.open.get(key) ?? { tile, readers: new Set(), controller: null };
      this.open.set(key, request);
      const drop = () => {
        reject(signal.reason);
        request.readers.delete(reader);
        if (request.readers.size > 0 || this.open.get(key) !== request) return;
        this.open.delete(key);
        request.controller?.abort();
        // After the other requests of the same signal are dropped, too.
        queueMicrotask(() => this.sendNext());
      };
      /** With the tile, the signal lets go of the reader: one signal may ask for thousands of tiles before it ends. */
      const answer = (tile: ElevationAnswer) => {
        signal.removeEventListener('abort', drop);
        resolve(tile);
      };
      const reader: Reader = { need: typeof need === 'string' ? () => need : need, resolve: answer, reject };
      request.readers.add(reader);
      signal.addEventListener('abort', drop, { once: true });
      this.sendNext();
    });
  }

  /** The tile was none (TERR-1), so it has failed. */
  forget(tile: DemTile): void {
    const key = keyOf(tile);
    this.bytes.value -= sizeOf(this.kept.get(key));
    this.kept.delete(key);
    this.failed.add(key);
  }

  /** What failed can be asked for again: the map rests in another area (NETW-8). */
  forgetFailures(): void {
    this.failed.clear();
  }

  /** The network has returned: the requests on their way may hang (STATE-2). */
  private startAgain(): void {
    this.failed.clear();
    for (const request of this.open.values()) {
      request.controller?.abort();
      request.controller = null;
    }
    this.sendNext();
  }

  private sendNext(): void {
    const all = [...this.open.values()];
    const waiting = all.filter(({ controller }) => !controller);
    const rank = ({ readers }: Request) => Math.min(...[...readers].map((reader) => NEEDS.indexOf(reader.need())));
    const inOrder = waiting.map((request) => ({ request, rank: rank(request) })).sort((a, b) => a.rank - b.rank);
    for (const { request } of inOrder.slice(0, Math.max(0, IN_PROGRESS - all.length + waiting.length))) this.send(request);
  }

  private async send(request: Request): Promise<void> {
    const { tile, readers } = request;
    const controller = new AbortController();
    request.controller = controller;
    try {
      const answer = await this.port.tile('elevation', tile.z, tile.x, tile.y, controller.signal);
      if (controller.signal.aborted) {
        // It was dropped or sent again in the very moment in which the tile came. What `open` holds now is another request.
        if (answer.kind !== 'unavailable') this.keep(keyOf(tile), answer);
        return;
      }
      this.open.delete(keyOf(tile));
      if (answer.kind === 'unavailable') this.failed.add(keyOf(tile));
      else this.keep(keyOf(tile), answer);
      for (const [i, reader] of [...readers].entries()) reader.resolve(i === 0 ? copyOf(answer) : copyOf(answer, 'memory'));
      this.sendNext();
    } catch (error) {
      if (!controller.signal.aborted) throw error;
    }
  }

  private keep(key: string, answer: Exclude<TileAnswer, { kind: 'unavailable' }>): void {
    let bytes = this.bytes.peek() - sizeOf(this.kept.get(key)) + sizeOf(answer);
    this.kept.delete(key);
    this.kept.set(key, answer);
    const { width, height } = mapView.peek() ?? { width: 0, height: 0 };
    const limit = Math.max(KEPT_BYTES, KEPT_BYTES_PER_SQUARE_PT * width * height);
    for (const [oldest, one] of this.kept) {
      if (bytes <= limit) break;
      bytes -= sizeOf(one);
      this.kept.delete(oldest);
    }
    this.bytes.value = bytes;
  }
}

function clearAtRestElsewhere(tiles: Set<string>): void {
  let restedAt: Position | null = null;
  followLocation(
    () => {},
    (location) => {
      if (!isSamePosition(location, restedAt)) tiles.clear();
      restedAt = location;
    },
  );
}

const sizeOf = (answer?: TileAnswer) => (answer?.kind === 'tile' ? answer.data.byteLength : 0);

/** A worker takes the bytes away, so each reader gets its own. */
const copyOf = (answer: TileAnswer, from?: 'memory'): ElevationAnswer =>
  answer.kind === 'tile' ? { kind: 'tile', from: from ?? answer.from, data: answer.data.slice(0) } : answer;
