// The harness proof of GEN-13 point 2 for the terrain (design D6.5): a wrong decoder fails the
// elevation cases. The cases run through the case runner with the app's calculations, and again
// with the same calculations in which `createWebpDecoder` makes a decoder that swaps the green and
// the blue channel of every pixel. Nothing else of the path differs: the same case files, the same
// kind, the app's terrain and interpolation, the same comparison.

import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import type { WebpDecoder } from '../../src/core/webp.ts';
import { loadCalc } from '../cases/load.mjs';
import { REPOSITORY } from '../cases/pinned-source.ts';
import { type CaseRef, runCase } from '../cases/run.ts';

const ref = (name: string): CaseRef => ({ name, dir: path.join(REPOSITORY, 'spec', 'cases', name) });
const INTERLAKEN_PIXELS = ref('ref-42-interlaken');
const INTERLAKEN_TILES = ref('ref-28');

type MakeDecoder = (wasm: BufferSource | WebAssembly.Module) => Promise<WebpDecoder>;

/** The app's decoder with one mistake: green and blue change places. */
function swapping(make: MakeDecoder): MakeDecoder {
  return async (wasm) => {
    const real = await make(wasm);
    return {
      async decode(bytes) {
        const image = await real.decode(bytes);
        const rgba = image.rgba.slice();
        for (let i = 0; i < rgba.length; i += 4) {
          rgba[i + 1] = image.rgba[i + 2] as number;
          rgba[i + 2] = image.rgba[i + 1] as number;
        }
        return { width: image.width, height: image.height, rgba };
      },
    };
  };
}

test('harness proof (GEN-13 point 2): with the app decoder the cases ref-42-interlaken and ref-28 pass', async () => {
  const pixels = await runCase(INTERLAKEN_PIXELS);
  assert.equal(pixels.result, 'passed', pixels.message);
  assert.equal(pixels.kind, 'elevation');
  assert.deepEqual(
    pixels.findings.map((f) => [f.value, f.ok]),
    [
      ['elevation_m', true],
      ['sample_heights_m[0]', true],
      ['sample_heights_m[1]', true],
      ['sample_heights_m[2]', true],
      ['sample_heights_m[3]', true],
      ['fraction_east', true],
      ['fraction_south', true],
    ],
  );
  const tiles = await runCase(INTERLAKEN_TILES);
  assert.equal(tiles.result, 'passed', tiles.message);
  assert.deepEqual(
    tiles.findings.map((f) => [f.value, f.ok]),
    [['elevation_m', true]],
  );
});

test('harness proof (GEN-13 point 2): a decoder that swaps two channels fails ref-42-interlaken, naming each value', async () => {
  const calc = await loadCalc();
  const result = await runCase(INTERLAKEN_PIXELS, {
    calc: { ...calc, createWebpDecoder: swapping(calc.createWebpDecoder as MakeDecoder) },
  });
  assert.equal(result.result, 'failed');
  // #823800 becomes #820038, and the sentinel #BC1780 becomes #BC8017, 15 488.09 m: above what TERR-1
  // accepts, so the whole tile is unavailable and no height of it is known.
  const failed = result.findings.filter((f) => !f.ok);
  assert.deepEqual(
    failed.map((f) => [f.value, f.expected, f.tolerance]),
    [
      ['elevation_m', 568, 0.01],
      ['sample_heights_m[0]', 568, 'exact'],
      ['sample_heights_m[1]', 568, 'exact'],
      ['sample_heights_m[2]', 568, 'exact'],
      ['sample_heights_m[3]', 568, 'exact'],
    ],
  );
  // a computed NaN is shown as "NaN" (compare.ts)
  for (const f of failed) assert.equal(String(f.actual), 'NaN', f.value);
  // the position's fractions do not depend on the decoder
  assert.ok(result.findings.filter((f) => f.value.startsWith('fraction_')).every((f) => f.ok));
});

test('harness proof (GEN-13 point 2): a decoder that swaps two channels fails ref-28 on the pinned tile', async () => {
  const calc = await loadCalc();
  const result = await runCase(INTERLAKEN_TILES, {
    calc: { ...calc, createWebpDecoder: swapping(calc.createWebpDecoder as MakeDecoder) },
  });
  assert.equal(result.result, 'failed');
  const [finding] = result.findings;
  assert.equal(result.findings.length, 1);
  assert.equal(finding?.value, 'elevation_m');
  assert.equal(finding?.expected, 568);
  assert.equal(finding?.tolerance, 1);
  assert.equal(finding?.ok, false);
  // The pixels of Interlaken are #823800: with green and blue swapped they read 512.22 m.
  assert.ok(Math.abs((finding?.actual as number) - 512.22) < 1, `actual ${finding?.actual}`);
  // The wrong decoder was no part of the app: with the app's decoder the case passes again.
  assert.equal((await runCase(INTERLAKEN_TILES)).result, 'passed');
});
