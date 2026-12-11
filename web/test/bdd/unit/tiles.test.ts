/** The simulated elevation tiles (support/terrain.ts, support/tile-bodies.ts): the fast drawing
 *  gives the same pixels as drawing each pixel from its own position, and a kept answer is the
 *  answer made anew (change speed-up-ci-scenarios). */
import { describe, expect, test } from 'vitest';
import type { TerrainSpec, TileBodyRequest } from '../../../src/e2e/test-api';
import { drawTile, heightFunction, positionOfPixel, terrarium, touchesMissing } from '../support/terrain';
import { tileBody } from '../support/tile-bodies';

/** The drawing by definition: each pixel's height at its own centre (DOM-8), Terrarium-encoded. */
function drawEachPixel(t: TerrainSpec, z: number, x: number, y: number, size: number): Uint8Array | null {
  const fn = heightFunction(t);
  if (touchesMissing(t, fn, z, x, y, size)) return null;
  const out = new Uint8Array(size * size * 4);
  for (let j = 0; j < size; j += 1) {
    for (let i = 0; i < size; i += 1) {
      const h = fn(positionOfPixel(x * size + i, y * size + j, z, size));
      if (h === null) return null;
      out.set([...terrarium(h), 255], (j * size + i) * 4);
    }
  }
  return out;
}

// Interlaken's tile at DEM zoom 12 and its neighbours; the anchor lies inside 12/2137/1445.
const anchor = { lat: 46.6863, lon: 7.8632 };
const synthetic: TerrainSpec = {
  synthetic: {
    anchor,
    rows: [
      { part: 'ground', heightM: 600 },
      { part: 'plain', heightM: 550 },
      { part: 'sector', fromM: 200, toM: 900, azimuths: [90, 180], height: { atDeg: 12 } },
      { part: 'sector', fromM: 1000, toM: 2000, azimuths: [270, 20], height: { m: 2100.3 } },
      { part: 'band', northFromM: 3000, northToM: 4000, heightM: 1500 },
    ],
  },
};
const withHole: TerrainSpec = {
  synthetic: {
    anchor,
    rows: [...synthetic.synthetic.rows, { part: 'no-heights', fromM: 3000, toM: 3500, azimuths: [0, 359] }],
  },
};

describe('drawing a tile', () => {
  test.each([
    ['a plain', { plain: 500 } as TerrainSpec, 12, 2137, 1445, 512],
    ['a plain at a fraction of a metre', { plain: 1234.567 } as TerrainSpec, 10, 534, 361, 64],
    ['synthetic terrain', synthetic, 12, 2137, 1445, 128],
    ['synthetic terrain, a neighbour', synthetic, 12, 2138, 1444, 128],
    ['synthetic terrain at zoom 14', synthetic, 14, 8550, 5781, 64],
    ['a tile without heights', withHole, 12, 2137, 1445, 64],
    ['another tile near the part without heights', withHole, 14, 8549, 5781, 64],
  ])('%s: the same pixels as drawn pixel by pixel', (_name, t, z, x, y, size) => {
    expect(drawTile(t, z, x, y, size)).toEqual(drawEachPixel(t, z, x, y, size));
  });
  test('a tile that touches the part without heights is unavailable', () => {
    expect(drawTile(withHole, 12, 2137, 1445, 64)).toBeNull();
  });
});

describe('the answer of a tile', () => {
  const req = (over: Partial<TileBodyRequest>): TileBodyRequest => ({
    kind: 'dem',
    key: '12/2137/1445',
    version: 0,
    terrain: synthetic,
    defect: null,
    fileKiB: null,
    ...over,
  });
  const noViolation = { violation: (m: string): void => expect.fail(m) };

  test('asked again, the same answer', async () => {
    const first = await tileBody(req({}), noViolation);
    expect(first.status).toBe(200);
    expect(await tileBody(req({}), noViolation)).toEqual(first);
  });
  test('another terrain, version, size or defect, another answer', async () => {
    const base = await tileBody(req({}), noViolation);
    const others = await Promise.all([
      tileBody(req({ terrain: { plain: 500 } }), noViolation),
      tileBody(req({ version: 2 }), noViolation),
      tileBody(req({ fileKiB: 64 }), noViolation),
      tileBody(req({ defect: { topLeftHeightM: 9000 } } as Partial<TileBodyRequest>), noViolation),
    ]);
    for (const o of others) expect(o.bodyBase64).not.toBe(base.bodyBase64);
  });
  test('a tile outside the pinned sets is a violation every time it is asked', async () => {
    const seen: string[] = [];
    const ctx = { violation: (m: string): void => void seen.push(m) };
    const outside = req({ terrain: { pinned: ['T-INT'] }, key: '3/1/1' });
    expect((await tileBody(outside, ctx)).status).toBe(500);
    expect((await tileBody(outside, ctx)).status).toBe(500);
    expect(seen).toHaveLength(2);
  });
});
