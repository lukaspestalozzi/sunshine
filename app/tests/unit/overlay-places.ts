import { describe, expect, test } from 'vitest';
import { cellsOf } from '../../src/core/cells';
import type { Position } from '../../src/core/map';
import { overlaySun } from '../../src/core/overlay';
import { agreement, findCells, reliefTiles, viewAt } from './cells';
import { pinnedTile } from './terrain-tiles';

const HOUR_MS = 3_600_000;
const DAYS = ['2025-12-21', '2025-03-21', '2025-06-21'];

/** The cells of a real place against the horizons of their own points. Each place has its own file, so that they run at once. */
export function checkPlace(name: string, place: Position): void {
  describe(`E04-REQ-06, OVL-4, E04-REQ-19: ${name}`, () => {
    test.each([12, 13.5, 17])('at zoom %f, every hour of three days', async (zoom) => {
      const tiles = reliefTiles();
      const area = cellsOf(viewAt(place, zoom), 4);
      const wrong: string[] = [];
      let [suns, mostTiles] = [0, 0];
      for (const day of DAYS) {
        for (let hour = 0; hour < 24; hour++) {
          const sun = overlaySun(Date.parse(`${day}T00:20Z`) + hour * HOUR_MS, place);
          if (!sun) continue;
          suns++;
          const found = await findCells(area, sun, pinnedTile, tiles);
          mostTiles = Math.max(mostTiles, found.tiles.size);
          const share = await agreement(found, 800, pinnedTile, tiles);
          if (share < 0.995) wrong.push(`${day}, ${hour}:20: ${share}`);
        }
      }
      expect(suns).toBeGreaterThan(30);
      expect(wrong).toEqual([]);
      expect(mostTiles).toBeGreaterThan(5);
      expect(mostTiles).toBeLessThanOrEqual(70);
    }, 60_000);
  });
}
