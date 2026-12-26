import { connect } from '../src/platform/connect';
import type { TileAnswer } from '../src/platform/port';

/*
 * The contract of the port (AD-3). The same page runs on the website and in both shells, against the
 * tests' own tile server, which answers by the tile's zoom: see `tests/tile-server.mjs`.
 */

const port = connect();
const never = new AbortController().signal;

const checks: Record<string, () => Promise<string | undefined>> = {
  'a tile arrives whole': async () => {
    const answer = await port.tile('map', 10, 535, 360, never);
    if (answer.kind !== 'tile') return answer.kind;
    const bytes = new Uint8Array(answer.data);
    const image = await createImageBitmap(new Blob([bytes]));
    return expect([bytes[1], bytes[2], bytes[3], image.width, image.height], [0x50, 0x4e, 0x47, 256, 256]);
  },
  'a 404 means not published': async () => expect((await port.tile('map', 4, 4, 4, never)).kind, 'not published'),
  'a 500 means unavailable': async () => expect((await port.tile('map', 4, 5, 0, never)).kind, 'unavailable'),
  'a dropped request rejects': async () => {
    const controller = new AbortController();
    const answer = port.tile('map', 4, 0, 0, controller.signal).then(
      ({ kind }) => kind,
      () => 'rejected',
    );
    controller.abort();
    return expect(await answer, 'rejected');
  },
  'a worker gets a tile through the port': async () => {
    const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    const answer = await new Promise<unknown>((resolve, reject) => {
      worker.onerror = (event) => reject(new Error(`The worker failed: ${event.message}`));
      worker.onmessage = async ({ data }: MessageEvent<{ want?: [number, number, number]; width?: number }>) => {
        if (!data.want) return resolve(data.width);
        const tile: TileAnswer = await port.tile('map', ...data.want, never);
        worker.postMessage(tile, tile.kind === 'tile' ? [tile.data] : []);
      };
    });
    return expect(answer, 256);
  },
};

function expect(actual: unknown, expected: unknown): string | undefined {
  const [a, b] = [JSON.stringify(actual), JSON.stringify(expected)];
  return a === b ? undefined : `${a} in place of ${b}`;
}

const NO_ANSWER_MS = 8000;

const results: Record<string, string> = {};
for (const [name, check] of Object.entries(checks)) {
  const noAnswer = new Promise<string>((resolve) => setTimeout(resolve, NO_ANSWER_MS, 'no answer'));
  results[name] = (await Promise.race([check().catch(String), noAnswer])) ?? 'pass';
}
document.title = 'done';
document.body.textContent = JSON.stringify(results);
