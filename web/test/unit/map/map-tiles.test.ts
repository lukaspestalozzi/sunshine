/**
 * The map tiles service (MAP-11, MAP-12, NET-9, NET-10, WEB-22) on the simulated clock: what it
 * requests, what it drops unsent, how failed tiles are retried and what the map is told to draw.
 */
import { describe, expect, it } from 'vitest';
import { createNetworkService } from '../../../src/services/net/network';
import type { NeededTile } from '../../../src/services/tiles/map-tiles';
import { createMapTiles } from '../../../src/services/tiles/map-tiles';
import type { Reply } from '../helpers';
import { FakeTransport, START, simTime } from '../helpers';

const tile = (x: number, priority = 0): NeededTile => ({ key: `13/${x}/2891`, n: 13, x, y: 2891, priority });

function setup(reply?: (url: string, index: number) => Reply) {
  const t = simTime();
  const transport = new FakeTransport(t.clock, reply ?? (() => ({ body: 'png' })));
  const network = createNetworkService({ clock: t.clock, transport });
  let changes = 0;
  const released: string[] = [];
  const tiles = createMapTiles<string>({
    network,
    clock: t.clock,
    decode: (bytes) => Promise.resolve(new TextDecoder().decode(bytes) === 'png' ? 'image' : null),
    release: (image) => released.push(image),
    onChange: () => changes++,
  });
  return { ...t, transport, tiles, released, changes: () => changes };
}

describe('loading', () => {
  it('requests each needed tile once from OpenTopoMap and keeps its image', async () => {
    const { tiles, transport, idle, changes } = setup();
    tiles.setNeeded([tile(1), tile(2)]);
    tiles.setNeeded([tile(1), tile(2)]);
    await idle();
    expect(transport.sent.map((s) => s.url)).toEqual([
      'https://tile.opentopomap.org/13/1/2891.png',
      'https://tile.opentopomap.org/13/2/2891.png',
    ]);
    expect(tiles.state('13/1/2891')).toEqual({ state: 'loaded', image: 'image' });
    expect(changes()).toBe(2);
  });

  it('drops the waiting requests of tiles that left the view unsent (WEB-22)', async () => {
    const { tiles, transport, advance } = setup(() => ({ delayMs: 2000, body: 'png' }));
    tiles.setNeeded(Array.from({ length: 25 }, (_, i) => tile(i)));
    await advance(0);
    // NET-5: 20 in progress; five wait.
    expect(transport.sent).toHaveLength(20);
    tiles.setNeeded(Array.from({ length: 20 }, (_, i) => tile(i)));
    await advance(10_000);
    expect(transport.sent).toHaveLength(20);
    expect(tiles.state('13/22/2891')).toBeUndefined();
    expect(tiles.state('13/19/2891')).toEqual({ state: 'loaded', image: 'image' });
  });
});

describe('failures (MAP-11, NET-9, NET-10)', () => {
  it('leaves a failed tile blank, also while it is requested again after 1 s, 2 s, …', async () => {
    const { tiles, transport, advance } = setup(() => ({ status: 500 }));
    tiles.setNeeded([tile(1)]);
    await advance(0);
    expect(tiles.state('13/1/2891')).toEqual({ state: 'failed' });
    await advance(1000);
    expect(transport.sent).toHaveLength(2);
    expect(tiles.state('13/1/2891')).toEqual({ state: 'failed' });
    await advance(2000);
    expect(transport.sent.map((s) => s.sentAt - START)).toEqual([0, 1000, 3000]);
  });

  it('marks a retry of a failed tile as failed before, so that no stand-in replaces the blank', async () => {
    const { tiles, transport, advance } = setup((_, i) => (i === 0 ? { status: 503 } : 'hold'));
    tiles.setNeeded([tile(1)]);
    await advance(1000);
    expect(transport.sent).toHaveLength(2);
    expect(tiles.state('13/1/2891')).toEqual({ state: 'loading', failedBefore: true });
  });

  it('takes an undecodable body as a failure', async () => {
    const { tiles, advance } = setup(() => ({ body: 'not an image' }));
    tiles.setNeeded([tile(1)]);
    await advance(0);
    expect(tiles.state('13/1/2891')).toEqual({ state: 'failed' });
  });

  it('does not request an unpublished tile (404) again', async () => {
    const { tiles, transport, advance } = setup(() => ({ status: 404 }));
    tiles.setNeeded([tile(1)]);
    await advance(120_000);
    expect(transport.sent).toHaveLength(1);
    expect(tiles.state('13/1/2891')).toEqual({ state: 'missing' });
  });

  it('requests every needed failed tile again at once when the network returns (MAP-12)', async () => {
    const { tiles, transport, advance } = setup((_, i) => (i === 0 ? 'network-error' : { body: 'png' }));
    tiles.setNeeded([tile(1)]);
    await advance(0);
    expect(tiles.state('13/1/2891')).toEqual({ state: 'failed' });
    await advance(500);
    tiles.networkReturned();
    await advance(0);
    expect(transport.sent.map((s) => s.sentAt - START)).toEqual([0, 500]);
    expect(tiles.state('13/1/2891')).toEqual({ state: 'loaded', image: 'image' });
  });

  it('requests a failed tile at once when it is needed again after leaving the view', async () => {
    const { tiles, transport, advance } = setup((_, i) => (i === 0 ? { status: 500 } : { body: 'png' }));
    tiles.setNeeded([tile(1)]);
    await advance(100);
    tiles.setNeeded([tile(2)]);
    await advance(100);
    tiles.setNeeded([tile(1)]);
    await advance(0);
    expect(
      transport
        .sentTo('tile.opentopomap.org')
        .filter((s) => s.url.includes('/13/1/'))
        .map((s) => s.sentAt - START),
    ).toEqual([0, 200]);
  });
});

describe('memory', () => {
  it('keeps at most the needed tiles and the spare ones, releasing the least recently used', async () => {
    const t = simTime();
    const transport = new FakeTransport(t.clock, () => ({ body: 'png' }));
    const network = createNetworkService({ clock: t.clock, transport });
    const released: string[] = [];
    let n = 0;
    const tiles = createMapTiles<string>({
      network,
      clock: t.clock,
      decode: () => Promise.resolve(`image ${n++}`),
      release: (image) => released.push(image),
      onChange: () => undefined,
      spare: 2,
    });
    for (let x = 0; x < 5; x++) {
      tiles.setNeeded([tile(x)]);
      await t.idle();
    }
    expect(released).toEqual(['image 0', 'image 1']);
    expect(tiles.state('13/4/2891')).toEqual({ state: 'loaded', image: 'image 4' });
  });
});
