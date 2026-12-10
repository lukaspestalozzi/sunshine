/**
 * Kind `elevation` (README 3.6): the app's elevation service (ELEV-5, ELEV-6, DOM-8) at a DEM
 * zoom, reading the case's pinned tiles, one synthetic tile, REF-42's sampled pixels, or answering
 * every request with a tile of 0 m while it records which tiles the elevation needs.
 */
import { packHeights, pixelHeight } from '../../../src/core/elevation/dem-heights';
import { ElevationService, type DecodedTileSource, type TileState } from '../../../src/core/elevation/elevation';
import { heightsFromRgba } from '../../../src/core/elevation/terrarium';
import { globalPixel, tileKeyText } from '../../../src/core/geo';
import type { CaseContext, KindAdapter } from '../engine/adapter';
import type { InputOf } from '../engine/kinds';
import { sampleTilePixels } from '../engine/tiles';
import { caseElevation, positionsOf, shaped } from './terrain-common';

type Input = InputOf<'elevation'>;

export const elevation: KindAdapter<'elevation'> = async (input, ctx) => {
  const zoom = input.zoom as number;
  const { positions, many } = positionsOf(input);
  if (ctx.dem.length > 0) {
    const { service } = await caseElevation(ctx);
    return measure(service, positions, many, zoom, ctx);
  }
  if (input.tile_heights_m !== undefined) {
    const size = input.tile_size_px as number;
    const heights = packHeights(input.tile_heights_m.flat(), size);
    const source = served(ctx, (k) => (k.z === 0 && k.x === 0 && k.y === 0 ? heights : undefined));
    return measure(new ElevationService({ source, tileSize: size }), positions, many, zoom, ctx);
  }
  if (input.samples !== undefined) return fromSamples(input, positions, many, zoom, ctx);
  return recordTiles(positions, many, zoom, ctx);
};

/** A decoded-tile source that answers with what `heightsOf` gives; any other tile fails the case. */
function served(
  ctx: CaseContext,
  heightsOf: (k: { z: number; x: number; y: number }) => ReturnType<typeof packHeights> | undefined,
): DecodedTileSource {
  const serve = ctx.tiles.synthetic<TileState>((k) => {
    const heights = heightsOf(k);
    return heights === undefined ? undefined : { kind: 'heights', heights };
  });
  return (key, signal) => serve(key, signal);
}

async function measure(
  service: ElevationService,
  positions: readonly (readonly [number, number])[],
  many: boolean,
  zoom: number,
  ctx: CaseContext,
) {
  const heights: number[] = [];
  const east: number[] = [];
  const south: number[] = [];
  const tiles: string[][] = [];
  for (const [lat, lon] of positions) {
    heights.push(await service.heightAt(lat, lon, zoom, ctx.signal));
    const p = globalPixel(lat, lon, zoom, service.tileSize);
    east.push(p.x - Math.floor(p.x));
    south.push(p.y - Math.floor(p.y));
    tiles.push(service.tilesFor(lat, lon, zoom).map(tileKeyText));
  }
  return {
    elevation_m: shaped(heights, many),
    known: shaped(
      heights.map((h) => !Number.isNaN(h)),
      many,
    ),
    fraction_east: shaped(east, many),
    fraction_south: shaped(south, many),
    tiles: shaped(tiles, many),
  };
}

async function fromSamples(
  input: Input,
  positions: readonly (readonly [number, number])[],
  many: boolean,
  zoom: number,
  ctx: CaseContext,
) {
  const samples = input.samples ?? [];
  const pixels = sampleTilePixels(samples);
  const source = served(ctx, (k) => {
    const rgba = pixels.get(tileKeyText(k));
    return rgba === undefined ? undefined : heightsFromRgba(rgba, 512, 512);
  });
  const service = new ElevationService({ source });
  const values = await measure(service, positions, many, zoom, ctx);
  const sampleHeights: number[] = [];
  for (const s of samples) {
    const [z, x, y] = s.tile.split('/').map(Number) as [number, number, number];
    const tile = await service.tile({ z, x, y }, ctx.signal);
    sampleHeights.push(tile === null ? NaN : pixelHeight(tile, s.column, s.row));
  }
  return { ...values, sample_heights_m: sampleHeights };
}

/** README 3.6, no data: every request is answered with a 0 m tile and recorded, per position. */
async function recordTiles(
  positions: readonly (readonly [number, number])[],
  many: boolean,
  zoom: number,
  ctx: CaseContext,
) {
  const zero = packHeights(new Float64Array(512 * 512), 512);
  const source = served(ctx, () => zero);
  const tiles: string[][] = [];
  const known: boolean[] = [];
  for (const [lat, lon] of positions) {
    const read = new Set<string>();
    const service = new ElevationService({ source, onRead: (r) => read.add(r.key) });
    known.push(!Number.isNaN(await service.heightAt(lat, lon, zoom, ctx.signal)));
    tiles.push([...read]);
  }
  return { tiles: shaped(tiles, many), known: shaped(known, many) };
}
