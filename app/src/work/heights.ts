import type { Heights } from '../core/terrain';
import type { HeightsAnswer, HeightsJob } from './heights-worker';
import { TileWorker } from './worker';

/** Reads the heights out of an elevation tile. Null when TERR-1 doesn't accept it as a tile, or when nothing can be read now. */
export type ReadHeights = (data: ArrayBuffer) => Promise<Heights | null>;

/** Starts the worker that reads elevation tiles. */
export function startReadingHeights(): ReadHeights {
  const open = new Map<number, (heights: Heights | null) => void>();
  let lastId = 0;
  const worker = new TileWorker<HeightsJob, HeightsAnswer>(
    () => new Worker(new URL('./heights-worker.ts', import.meta.url), { type: 'module' }),
    ({ id, heights }) => {
      open.get(id)?.(heights);
      open.delete(id);
    },
    () => {
      for (const answerNow of open.values()) answerNow(null);
      open.clear();
    },
  );
  return (data) =>
    new Promise((resolve) => {
      const job: HeightsJob = { id: ++lastId, data };
      open.set(job.id, resolve);
      worker.post(job, [data]);
    });
}
