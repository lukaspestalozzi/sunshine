import decode, { init } from '@jsquash/webp/decode';
import { type Heights, heightsOf } from '../core/terrain';

/** Reads elevation tiles, one after the other, with a decoder of our own (AD-6), which is the first message. */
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
    init(message);
    return;
  }
  const { id, data } = message;
  const picture = await decode(data).catch((error: Error) => {
    if (error.message === 'Decoding error') return null;
    throw error;
  });
  const heights = picture && heightsOf(picture.data, picture.width, picture.height);
  const answer: HeightsAnswer = { id, heights };
  self.postMessage(answer, { transfer: heights ? [heights.buffer] : [] });
};

// A rejection would stay in here, while an error reaches the page.
self.onunhandledrejection = ({ reason }) => {
  throw reason;
};
