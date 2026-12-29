import type { TileAnswer } from '../src/platform/port';

/** One of the app's own workers: it asks the page for a tile and reads its width out of the PNG. */
self.onmessage = ({ data }: MessageEvent<TileAnswer>) => {
  if (data.kind !== 'tile') throw new Error(`The worker got: ${data.kind}`);
  self.postMessage({ width: new DataView(data.data).getUint32(16) });
};
self.postMessage({ want: [10, 536, 360] });
