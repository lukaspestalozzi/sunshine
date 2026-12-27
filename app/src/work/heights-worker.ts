import type { Heights } from '../core/terrain';
import { readTile, reportRejections, startDecoder } from './decoder';

/** Reads elevation tiles, one after the other. */
export interface HeightsJob {
  readonly id: number;
  readonly data: ArrayBuffer;
}

export interface HeightsAnswer {
  readonly id: number;
  /** Null for a tile that TERR-1 doesn't accept. */
  readonly heights: Heights | null;
}

self.onmessage = async ({ data: message }: MessageEvent<WebAssembly.Module | HeightsJob>) => {
  if (message instanceof WebAssembly.Module) {
    startDecoder(message);
    return;
  }
  const heights = await readTile(message.data);
  const answer: HeightsAnswer = { id: message.id, heights };
  self.postMessage(answer, { transfer: heights ? [heights.buffer] : [] });
};

reportRejections();
