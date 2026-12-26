import type { TileAnswer } from '../src/platform/port';

/** One of the app's own workers: it asks the page for a tile and says how wide it is. */
self.onmessage = async ({ data }: MessageEvent<TileAnswer>) => {
  const image = data.kind === 'tile' ? await createImageBitmap(new Blob([data.data])) : null;
  self.postMessage({ width: image?.width ?? 0 });
};
self.postMessage({ want: [10, 536, 360] });
