import { type ReadonlySignal, signal } from '@preact/signals';
import type { Horizon } from '../core/horizon';
import type { Position } from '../core/map';
import { ALTITUDE_ZOOM, type DemTile, spotAt } from '../core/terrain';
import type { HorizonAnswer, HorizonMessage } from '../work/horizon-worker';
import { TileWorker } from '../work/worker';
import { countOne, type ElevationRequests, NO_TILES, type TileCounts } from './requests';
import { type Result, UNAVAILABLE } from './result';

/** How long a calculation with terrain took, and which part of it went into its tiles (CFG-4). */
export interface WorkTime {
  readonly ms: number;
  readonly tilesMs: number;
}

interface Search {
  readonly id: number;
  readonly position: Position;
  readonly start: number;
  /** Drops the requests that it still needs. */
  readonly requests: AbortController;
}

/** Finds the horizon of one position after the other in a worker (AD-8). */
export class HorizonFinder {
  private readonly requests: ElevationRequests;
  private readonly onFound: (position: Position, horizon: Result<Horizon>) => void;
  private readonly worker = new TileWorker<HorizonMessage, HorizonAnswer>(
    () => new Worker(new URL('../work/horizon-worker.ts', import.meta.url), { type: 'module' }),
    (answer) => this.hear(answer),
    () => this.end(UNAVAILABLE),
  );
  private search: Search | null = null;
  private lastId = 0;
  private readonly counted = signal<TileCounts>(NO_TILES);
  private readonly took = signal<WorkTime | null>(null);
  private readonly bytes = signal(0);

  constructor(requests: ElevationRequests, onFound: (position: Position, horizon: Result<Horizon>) => void) {
    this.requests = requests;
    this.onFound = onFound;
  }

  /** The tiles read for horizons since the start. */
  get counts(): ReadonlySignal<TileCounts> {
    return this.counted;
  }

  /** How long the last one took. */
  get time(): ReadonlySignal<WorkTime | null> {
    return this.took;
  }

  /** What the worker's heights take. */
  get usedBytes(): ReadonlySignal<number> {
    return this.bytes;
  }

  /** Looks for the horizon of a position. An earlier search that hasn't ended yet never will. */
  find(position: Position): void {
    this.stop();
    if (!spotAt(position, ALTITUDE_ZOOM)) {
      this.onFound(position, { kind: 'unknown', reason: 'beyond the map' });
      return;
    }
    const id = ++this.lastId;
    this.search = { id, position, start: performance.now(), requests: new AbortController() };
    this.worker.post({ id, position });
  }

  stop(): void {
    this.search?.requests.abort();
    this.search = null;
  }

  private hear(answer: HorizonAnswer): void {
    if (answer.id !== this.search?.id) return;
    if ('wanted' in answer) for (const tile of answer.wanted) this.get(tile, this.search.requests.signal);
    else if ('spoilt' in answer) this.requests.forget(answer.spoilt);
    else {
      const { horizon, ms, fromMemory, bytes } = answer;
      const total = performance.now() - this.search.start;
      this.took.value = { ms: total, tilesMs: Math.max(0, total - ms) };
      this.bytes.value = bytes;
      const counts = this.counted.peek();
      this.counted.value = { ...counts, memory: counts.memory + fromMemory };
      this.end(horizon === 'no horizon' ? UNAVAILABLE : { kind: 'known', value: horizon });
    }
  }

  private async get(tile: DemTile, signal: AbortSignal): Promise<void> {
    try {
      const answer = await this.requests.read(tile, 'horizon', signal);
      if (signal.aborted) return;
      if (answer.kind !== 'not published') {
        this.counted.value = countOne(this.counted.peek(), answer.kind === 'tile' ? answer.from : answer.kind);
      }
      if (answer.kind === 'tile') this.worker.post({ tile, content: answer.data }, [answer.data]);
      else this.worker.post({ tile, content: answer.kind });
    } catch (error) {
      if (!signal.aborted) throw error;
    }
  }

  private end(horizon: Result<Horizon>): void {
    const { search } = this;
    if (!search) return;
    this.stop();
    this.onFound(search.position, horizon);
  }
}
