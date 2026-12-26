import type { Heights } from '../core/terrain';
import type { HeightsAnswer, HeightsJob } from './heights-worker';

/** Reads the heights out of an elevation tile. Null when TERR-1 doesn't accept it as a tile. */
export type ReadHeights = (data: ArrayBuffer) => Promise<Heights | null>;

/** Starts the worker that reads elevation tiles (AD-8). */
export function startReadingHeights(): ReadHeights {
  const worker = new Worker(new URL('./heights-worker.ts', import.meta.url), { type: 'module' });
  const open = new Map<number, (heights: Heights | null) => void>();
  let lastId = 0;
  worker.onmessage = ({ data: { id, heights } }: MessageEvent<HeightsAnswer>) => {
    open.get(id)?.(heights);
    open.delete(id);
  };
  return (data) =>
    new Promise((resolve) => {
      const job: HeightsJob = { id: ++lastId, data };
      open.set(job.id, resolve);
      worker.postMessage(job, [data]);
    });
}
