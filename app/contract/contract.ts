import { connect } from '../src/platform/connect';
import type { TileAnswer } from '../src/platform/port';
import { startReadingHeights } from '../src/work/heights';

/*
 * The contract of the port (AD-3). The same page runs on the website and in both shells, against the
 * tests' own tile server, which answers by the tile's zoom: see `tests/tile-server.ts`.
 */

const port = connect();
const readHeights = startReadingHeights();
const never = new AbortController().signal;

const checks: Record<string, () => Promise<string | undefined>> = {
  'a tile arrives whole': async () => {
    const answer = await port.tile('map', 10, 535, 360, never);
    if (answer.kind !== 'tile') return answer.kind;
    const bytes = new Uint8Array(answer.data);
    const image = await createImageBitmap(new Blob([bytes]));
    return expect([bytes[1], bytes[2], bytes[3], image.width, image.height], [0x50, 0x4e, 0x47, 256, 256]);
  },
  'an elevation tile arrives whole': async () => {
    const answer = await port.tile('elevation', 12, 2138, 1448, never);
    if (answer.kind !== 'tile') return answer.kind;
    const heights = await readHeights(answer.data);
    // Two of the pixels around the summit of the Jungfrau (REF-42).
    return expect([heights?.[186 * 512 + 304], heights?.[187 * 512 + 305]], [4142, 4154.5]);
  },
  'a tile says where it came from': async () => {
    const { keptTiles } = port;
    const from = async () => {
      const answers = [await port.tile('map', 10, 535, 360, never), await port.tile('elevation', 12, 2138, 1448, never)];
      return answers.map((answer) => (answer.kind === 'tile' ? answer.from : answer.kind));
    };
    const [network, storage] = [['network', 'network'], ['storage', 'storage']];
    if (!keptTiles) return expect([await from(), await from()], [network, network]);
    const seen: unknown[] = [await keptTiles.clear(), await from(), await from()];
    keptTiles.limit(0);
    // The shell doesn't say when it has done that.
    await new Promise((resolve) => setTimeout(resolve, 500));
    seen.push(await from());
    keptTiles.limit(512);
    seen.push(await from(), await keptTiles.clear(), await from());
    return expect(seen, [true, network, storage, network, storage, true, network]);
  },
  'a 404 means not published': async () => expect((await port.tile('map', 4, 4, 4, never)).kind, 'not published'),
  'a 500 means unavailable': async () => expect((await port.tile('map', 4, 5, 0, never)).kind, 'unavailable'),
  'both answers for an elevation tile': async () =>
    expect(
      [(await port.tile('elevation', 4, 4, 4, never)).kind, (await port.tile('elevation', 4, 5, 0, never)).kind],
      ['not published', 'unavailable'],
    ),
  'the start, the network, the time zone and the state': async () => {
    const { start, isOnline, isSlowed, timeZone } = port;
    port.keep(start.kept ?? '{}');
    // The shell and the web view may have two names for one zone, such as GMT and UTC.
    const now = new Date();
    const clock = (zone?: string) => now.toLocaleString('en', { timeZone: zone });
    return expect(
      [typeof start.isLaunch, start.kept === null || typeof start.kept, isOnline.value, isSlowed.value, clock(timeZone.value)],
      ['boolean', start.kept === null || 'string', true, false, clock()],
    );
  },
  'the settings': async () => {
    const { settings } = port;
    port.keepSettings(settings ?? '{}');
    port.keepScreenOn?.(true);
    port.keepScreenOn?.(false);
    return expect(settings === null || typeof settings, settings === null || 'string');
  },
  'pages open and close': async () => {
    const { trail } = port;
    const seen: unknown[] = [trail.steps.value];
    const closed = () =>
      new Promise<void>((resolve) => {
        const count = trail.steps.peek().length;
        trail.steps.subscribe((steps) => steps.length < count && resolve());
      });
    trail.open('settings');
    trail.open('sources');
    seen.push(trail.steps.value);
    for (let i = 0; i < 2; i++) {
      const isClosed = closed();
      trail.back();
      await isClosed;
      seen.push(trail.steps.value);
    }
    trail.back();
    return expect([...seen, trail.steps.value], [[], ['settings', 'sources'], ['settings'], [], []]);
  },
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

/** Longer than a gate waits for a server that says nothing (NETW-6), so that a slow one fails with its own answer. */
const NO_ANSWER_MS = 35_000;

const results: Record<string, string> = {};
for (const [name, check] of Object.entries(checks)) {
  const noAnswer = new Promise<string>((resolve) => setTimeout(resolve, NO_ANSWER_MS, 'no answer'));
  results[name] = (await Promise.race([check().catch(String), noAnswer])) ?? 'pass';
}
document.title = 'done';
document.body.textContent = JSON.stringify(results);
