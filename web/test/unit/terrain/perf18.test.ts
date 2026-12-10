/**
 * PERF-18's CI check: the elevation tiles that a cold computation reads, counted from the pinned
 * tiles of B.11's point and overlay sets, every read counted once per tile (a tile that the
 * altitude and the horizon share counts once for the location, and is not left out). A count
 * above its limit fails, also where the limit is a SHOULD. Each computation gets a fresh elevation
 * service on the case runner's tile source for its set, so a tile outside the set fails too.
 */
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ElevationService, decodingSource } from '../../../src/core/elevation/elevation';
import { SHADE_RESOLUTIONS } from '../../../src/core/overlay/resolution';
import { sunPosition } from '../../../src/core/sun';
import { parseIsoDate, resolveWallTime } from '../../../src/core/time';
import { createEngine } from '../../../src/engine/engine';
import { createCaseTiles, readManifest } from '../../cases/engine/tiles';
import { nodeWebpDecoder } from '../../support/webp-node';

const manifest = readManifest(join(import.meta.dirname, '../../../../spec/testdata'));

/** A fresh elevation service that may read only the tiles of `set`; the tiles it read. */
async function coldService(set: string) {
  const violations: string[] = [];
  const tiles = createCaseTiles({
    manifest,
    dem: [set],
    allowSynthetic: false,
    onViolation: (m) => violations.push(m),
  });
  const read = new Set<string>();
  const service = new ElevationService({
    source: decodingSource(tiles.source, await nodeWebpDecoder()),
    capacity: 4096,
    onRead: (r) => read.add(r.key),
  });
  return { service, engine: createEngine({ elevation: service }), read, violations };
}

/** B.11's point sets: centre, and whether it lies in the Alps, where PERF-18's limits hold. */
const POINT_SETS = [
  { set: 'T-INT', lat: 46.6863, lon: 7.8632, alps: true },
  { set: 'T-LAU', lat: 46.5935, lon: 7.9091, alps: true },
  { set: 'T-GRI', lat: 46.6242, lon: 8.0414, alps: true },
  { set: 'T-MUE', lat: 46.559, lon: 7.892, alps: true },
  { set: 'T-KS', lat: 46.5853, lon: 7.961, alps: true },
  { set: 'T-VIG', lat: 46.0519, lon: 8.1939, alps: true },
  { set: 'T-BRI', lat: 46.7694, lon: 8.6918, alps: true },
  { set: 'T-VIC', lat: 46.3507, lon: 9.6216, alps: true },
  { set: 'T-RAT', lat: 47.4399, lon: 11.8941, alps: true },
  { set: 'T-RJU', lat: 59.8787, lon: 8.5942, alps: false },
] as const;

const HORIZON_LIMIT = 53;
const OVERLAY_LIMIT = 70;
const ALTITUDE_LIMIT = 4;

describe('PERF-18: tiles read by a location (altitude and horizon), cold', () => {
  it.for(POINT_SETS)('$set', async ({ set, lat, lon, alps }, { annotate }) => {
    const { service, engine, read, violations } = await coldService(set);
    expect(Number.isNaN(await service.heightAt(lat, lon, 12))).toBe(false);
    const altitude = [...read];
    expect(altitude.length).toBeLessThanOrEqual(ALTITUDE_LIMIT);
    expect(altitude.every((k) => k.startsWith('12/'))).toBe(true);
    // The app's horizon of the crosshair: the whole profile, for the app's own sun (HOR-5).
    const profile = await engine.horizon({ lat, lon }, { yearClamp: true });
    expect(profile).toBeDefined();
    expect(violations).toEqual([]);
    await annotate(`${set}: ${read.size} tiles for altitude and horizon (altitude ${altitude.length})`);
    if (alps) expect(read.size).toBeLessThanOrEqual(HORIZON_LIMIT);
  });

  it('REF-30: the altitude at a four-tile corner reads its 4 zoom-12 tiles and no other', async () => {
    const { service, read, violations } = await coldService('T-ELE');
    await service.heightAt(46.55886, 7.91016, 12);
    expect([...read].sort()).toEqual(['12/2137/1447', '12/2137/1448', '12/2138/1447', '12/2138/1448']);
    expect(violations).toEqual([]);
  });
});

/** B.11's overlay sets: the visible area of the reference setup (PERF-1) at the reference places. */
const OVERLAY_SETS = [
  { set: 'T-INT-O', lat: 46.6863, lon: 7.8632 },
  { set: 'T-LAU-O', lat: 46.5935, lon: 7.9091 },
] as const;

/**
 * Instants of the reference dates, local time in Europe/Zurich, from the first step that is not
 * night (SHADE-5) to the last; the most tiles are read in twilight (8:00, 16:45, 5:35), where the
 * sun's upper edge lies just below 0° and the lines reach far upwind.
 */
const INSTANTS = [
  ['2025-12-21', 8, 0],
  ['2025-12-21', 8, 30],
  ['2025-12-21', 10, 0],
  ['2025-12-21', 12, 0],
  ['2025-12-21', 14, 0],
  ['2025-12-21', 16, 15],
  ['2025-12-21', 16, 45],
  ['2025-06-21', 5, 35],
  ['2025-06-21', 7, 30],
  ['2025-06-21', 10, 0],
  ['2025-06-21', 13, 30],
  ['2025-06-21', 17, 0],
  ['2025-06-21', 21, 25],
] as const;

describe("PERF-18: tiles read by a new screen's overlay of one time, cold", () => {
  const cases = OVERLAY_SETS.flatMap((o) => INSTANTS.map(([date, hour, minute]) => ({ ...o, date, hour, minute })));
  it.for(cases)('$set $date $hour:$minute', async ({ set, lat, lon, date, hour, minute }, { annotate }) => {
    const day = parseIsoDate(date);
    if (day === undefined) throw new Error(date);
    const at = resolveWallTime('Europe/Zurich', { ...day, hour, minute, second: 0, millisecond: 0 });
    const { engine, read, violations } = await coldService(set);
    const view = { lat, lon, zoom: 12, widthPt: 400, heightPt: 850 };
    await engine.overlayStep({ view, cellPt: SHADE_RESOLUTIONS.Normal.cellPt, sun: sunPosition(at, lat, lon) });
    expect(violations).toEqual([]);
    await annotate(`${set} ${date} ${hour}:${minute}: ${read.size} tiles`);
    expect(read.size).toBeLessThanOrEqual(OVERLAY_LIMIT);
  });
});
