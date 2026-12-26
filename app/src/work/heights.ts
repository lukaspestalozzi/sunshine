import decoderUrl from '@jsquash/webp/codec/dec/webp_dec.wasm?url';
import type { Heights } from '../core/terrain';
import type { HeightsAnswer, HeightsJob } from './heights-worker';

/** Reads the heights out of an elevation tile. Null when TERR-1 doesn't accept it as a tile, or when nothing can be read now. */
export type ReadHeights = (data: ArrayBuffer) => Promise<Heights | null>;

/** Starts the worker that reads elevation tiles (AD-8). When that fails, the next tile starts it anew. */
export function startReadingHeights(): ReadHeights {
  const open = new Map<number, (heights: Heights | null) => void>();
  let lastId = 0;
  let worker: Promise<Worker> | null = null;

  const start = async () => {
    // The page gets the decoder, because in Android's web view 124 a worker gets no files of the app.
    const answer = await fetch(decoderUrl);
    if (!answer.ok) throw new Error(`No decoder: ${answer.status}`);
    const decoder = await WebAssembly.compile(await answer.arrayBuffer());
    const started = new Worker(new URL('./heights-worker.ts', import.meta.url), { type: 'module' });
    started.onmessage = ({ data: { id, heights } }: MessageEvent<HeightsAnswer>) => {
      open.get(id)?.(heights);
      open.delete(id);
    };
    started.onerror = () => {
      started.terminate();
      worker = null;
      for (const answerNow of open.values()) answerNow(null);
      open.clear();
    };
    started.postMessage(decoder);
    return started;
  };
  const running = async () => {
    worker ??= start();
    try {
      return await worker;
    } catch (error) {
      console.error(error);
      worker = null;
      return null;
    }
  };

  // Ahead of the first tile.
  running();
  return async (data) => {
    const reader = await running();
    if (!reader) return null;
    return new Promise((resolve) => {
      const job: HeightsJob = { id: ++lastId, data };
      open.set(job.id, resolve);
      reader.postMessage(job, [data]);
    });
  };
}
