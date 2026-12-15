import assert from 'node:assert/strict';
import { test } from 'node:test';
import { countColours, overWhite, tileZoom, viewTiles } from './tiles-canvas.ts';

const INTERLAKEN = { lat: 46.6863, lon: 7.8632 };

test('the tile zoom of EARTH-4: z + 1 rounded half up, 17 at most', () => {
  assert.equal(tileZoom(12), 13);
  assert.equal(tileZoom(12.4), 13);
  assert.equal(tileZoom(12.5), 14);
  assert.equal(tileZoom(5), 6);
  assert.equal(tileZoom(16.4), 17);
  assert.equal(tileZoom(16.5), 17);
  assert.equal(tileZoom(17), 17);
});

test('each tile is drawn 512 · 2^z / 2^t pt wide', () => {
  const at = (zoom: number) => viewTiles({ centre: INTERLAKEN, zoom, widthPt: 400, heightPt: 850 });
  for (const [zoom, z, width] of [
    [12, 13, 256],
    [12.4, 13, 337.79],
    [12.5, 14, 181.02],
    [16.5, 17, 362.04],
    [17, 17, 512],
  ] as const) {
    const tiles = at(zoom);
    assert.ok(tiles.length > 0);
    for (const t of tiles) {
      assert.equal(t.key.z, z);
      assert.ok(Math.abs(t.box[2] - width) < 0.01, `${t.box[2]} at zoom ${zoom}`);
      assert.equal(t.box[2], t.box[3]);
    }
  }
});

test('the tiles cover the view exactly, the one under the centre first', () => {
  const view = { centre: INTERLAKEN, zoom: 12, widthPt: 400, heightPt: 850 };
  const tiles = viewTiles(view);
  // Interlaken lies in 13/4274/2891 (the scenarios of NETW-6 name it).
  assert.deepEqual(tiles[0]!.key, { z: 13, x: 4274, y: 2891 });
  const [x, y, w, h] = tiles[0]!.box;
  assert.ok(x <= 200 && x + w > 200 && y <= 425 && y + h > 425);
  // Every tile meets the view, and every point of the view lies in one tile.
  for (const t of tiles) {
    const [tx, ty, tw, th] = t.box;
    assert.ok(tx < 400 && tx + tw > 0 && ty < 850 && ty + th > 0, `${JSON.stringify(t)}`);
  }
  for (const [px, py] of [
    [0, 0],
    [399.9, 849.9],
    [200, 425],
    [0, 849.9],
  ] as const) {
    const n = tiles.filter(
      (t) => px >= t.box[0] && px < t.box[0] + t.box[2] && py >= t.box[1] && py < t.box[1] + t.box[3],
    );
    assert.equal(n.length, 1, `(${px}, ${py})`);
  }
  const keys = new Set(tiles.map((t) => `${t.key.x}/${t.key.y}`));
  assert.equal(keys.size, tiles.length);
});

test('no tile beyond the latitude limit, and columns wrap round the world (EARTH-2)', () => {
  const polar = viewTiles({ centre: { lat: 85.0511287798, lon: 10 }, zoom: 12, widthPt: 400, heightPt: 850 });
  assert.ok(polar.length > 0);
  for (const t of polar) assert.ok(t.key.y >= 0 && t.box[1] >= -1e-6);
  const dateline = viewTiles({ centre: { lat: 0, lon: 180 }, zoom: 5, widthPt: 400, heightPt: 400 });
  for (const t of dateline) assert.ok(t.key.x >= 0 && t.key.x < 64);
  assert.ok(dateline.some((t) => t.key.x === 0) && dateline.some((t) => t.key.x === 63));
});

test('a view without a size has no tiles', () => {
  assert.deepEqual(viewTiles({ centre: INTERLAKEN, zoom: 12, widthPt: 0, heightPt: 0 }), []);
});

test('the overlay colours: each pixel over white at full strength', () => {
  assert.equal(overWhite(0, 0, 0, 0), 0xffffff);
  assert.equal(overWhite(0x3a, 0x64, 0x96, 255), 0x3a6496);
  assert.equal(overWhite(0, 0, 0, 128), 0x7f7f7f);
  const data = new Uint8ClampedArray([0x3a, 0x64, 0x96, 255, 0, 0, 0, 0, 0x3a, 0x64, 0x96, 255]);
  assert.deepEqual(countColours(data), { '#3A6496': 2, '#FFFFFF': 1 });
});
