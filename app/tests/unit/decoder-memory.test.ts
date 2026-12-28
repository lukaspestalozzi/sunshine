import { readdirSync } from 'node:fs';
import { expect, test } from 'vitest';
import { limitMemory } from '../../src/work/decoder-memory';
import { decoderFile, pinnedTile } from './terrain-tiles';

const MIB = 2 ** 20;

test('AD-6: the decoder’s memory ends at 32 MiB, because a 32-bit web view sets the whole limit aside', () => {
  const module = new WebAssembly.Module(limitMemory(decoderFile()));
  const imports: WebAssembly.Imports = {};
  for (const { module: from, name } of WebAssembly.Module.imports(module)) (imports[from] ??= {})[name] = () => 0;
  const memory = Object.values(new WebAssembly.Instance(module, imports).exports).find((one) => one instanceof WebAssembly.Memory);
  expect(memory?.buffer.byteLength).toBe(16 * MIB);
  memory?.grow((16 * MIB) / 65_536);
  expect(memory?.buffer.byteLength).toBe(32 * MIB);
  expect(() => memory?.grow(1)).toThrow(RangeError);
});

test('AD-6: a decoder whose memory has no limit is refused', () => {
  const withoutLimit = Uint8Array.of(0, 0x61, 0x73, 0x6d, 1, 0, 0, 0, 5, 3, 1, 0, 1);
  expect(WebAssembly.validate(withoutLimit)).toBe(true);
  expect(() => limitMemory(withoutLimit.buffer)).toThrow('has no limit');
});

test('AD-6: that is enough for every pinned tile', async () => {
  const pinned = readdirSync(new URL('../../../spec/testdata/mapterhorn/', import.meta.url), { recursive: true, encoding: 'utf8' });
  const tiles = pinned.flatMap((path) => {
    const [, z, x, y] = /^(\d+)\/(\d+)\/(\d+)\.webp$/.exec(path) ?? [];
    return y ? [{ z: Number(z), x: Number(x), y: Number(y) }] : [];
  });
  expect(tiles.length).toBeGreaterThan(100);
  for (const tile of tiles) expect(await pinnedTile(tile), JSON.stringify(tile)).toBeInstanceOf(Float32Array);
}, 60_000);
