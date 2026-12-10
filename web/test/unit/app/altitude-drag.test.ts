/**
 * The altitude during a drag (ELEV-7, ELEV-8, NET-4), with the real terrain adapter: a move within
 * the tile that is loading keeps its request; a move to another tile gives the previous one up; the
 * location where the crosshair rests gets its altitude once its tile arrives.
 */
import { computed, signal } from '@preact/signals';
import { describe, expect, it } from 'vitest';
import type { OverlaySelection } from '../../../src/app/app';
import type { CameraLike, SunShadeDayView } from '../../../src/app/point';
import { createPoint } from '../../../src/app/point';
import { createTerrain } from '../../../src/app/terrain';
import type { DemTileKey, DemTileResult } from '../../../src/core/ports/dem-tile-source';
import { sunPosition } from '../../../src/core/sun';
import type { StepMinutes } from '../../../src/core/time';
import { dateAt, dayWindow } from '../../../src/core/time';
import type { DemBytes } from '../../../src/services/tiles/dem-bytes';

const ZH = 'Europe/Zurich';
const NOON = Date.UTC(2025, 11, 21, 11, 0, 0);
const INTERLAKEN: CameraLike = { lat: 46.6863, lon: 7.8632, zoom: 12 };
/** In the same zoom-12 tile as Interlaken (12/2137/1445), 0.001° east. */
const NEARBY: CameraLike = { lat: 46.6863, lon: 7.8642, zoom: 12 };
const BERN: CameraLike = { lat: 46.948, lon: 7.4474, zoom: 12 };

/** A flat Terrarium tile at 568 m (REF-25), whatever the bytes. */
const flat568 = () =>
  Promise.resolve({
    width: 512,
    height: 512,
    data: new Uint8Array(512 * 512 * 4).map((_, i) => [0x82, 0x38, 0, 255][i % 4] as number),
  });

/** Requests by tile key; each waits until answered and records when it is given up. */
function heldDem() {
  const requests: { key: string; aborted: boolean; answer: (r: DemTileResult) => void }[] = [];
  const dem: DemBytes = {
    source: () => (tile: DemTileKey, signal?: AbortSignal) =>
      new Promise<DemTileResult>((resolve, reject) => {
        const request = { key: `${tile.z}/${tile.x}/${tile.y}`, aborted: false, answer: resolve };
        requests.push(request);
        signal?.addEventListener('abort', () => {
          request.aborted = true;
          reject(signal.reason as Error);
        });
      }),
    held: () => undefined,
    networkReturned: () => undefined,
    mark: () => 0,
  };
  return { dem, requests };
}

const settle = () => new Promise((resolve) => setImmediate(resolve));

function setup() {
  const { dem, requests } = heldDem();
  const camera = signal<CameraLike>(INTERLAKEN);
  const moving = signal(false);
  const selected = signal(NOON);
  const day = computed(() => dayWindow(dateAt(ZH, selected.value), ZH));
  const terrain = createTerrain({
    dem,
    decoder: flat568,
    // The horizon is not under test: its jobs never end.
    foreground: { run: () => ({ outcome: new Promise(() => undefined), cancel: () => undefined }) },
    horizonOverride: () => undefined,
    sunOverride: () => null,
  });
  const point = createPoint({
    camera,
    moving,
    online: signal(true),
    time: { day, stepMinutes: signal<StepMinutes>(5) },
    sun: computed(() => sunPosition(selected.value, camera.value.lat, camera.value.lon)),
    overlay: signal<OverlaySelection>('off'),
    sunShadeDay: signal<SunShadeDayView | null>(null),
    terrain,
    probe: { computation: () => undefined },
  });
  return { requests, camera, moving, point };
}

describe('the altitude during a drag (ELEV-8, NET-4)', () => {
  it('keeps the request of a tile that the next location needs too', async () => {
    const { requests, camera, moving, point } = setup();
    expect(requests.map((r) => r.key)).toEqual(['12/2137/1445']);
    moving.value = true;
    camera.value = NEARBY;
    camera.value = INTERLAKEN;
    moving.value = false;
    await settle();
    expect(requests).toHaveLength(1);
    expect(requests[0]?.aborted).toBe(false);
    requests[0]?.answer({ status: 200, bytes: new Uint8Array([1]) });
    await settle();
    expect(point.altitude.value).toEqual({ metres: 568 });
  });

  it('gives up the previous tile at a move to another, and answers where the crosshair rests', async () => {
    const { requests, camera, moving, point } = setup();
    moving.value = true;
    camera.value = BERN;
    moving.value = false;
    await settle();
    expect(requests[0]?.aborted).toBe(true);
    const bern = requests.filter((r) => !r.aborted);
    expect(bern.length).toBeGreaterThanOrEqual(1);
    expect(bern.every((r) => r.key !== '12/2137/1445')).toBe(true);
    for (const r of bern) r.answer({ status: 200, bytes: new Uint8Array([1]) });
    await settle();
    expect(point.altitude.value).toEqual({ metres: 568 });
  });
});
