import { describe, expect, test } from 'vitest';
import { ANSWERS, overlayAt, PLACES } from './regions';

describe.each(ANSWERS)('REG-4, TERR-4: a region has every height that the overlay over it reads, %s', (_, answer) => {
  test.each(PLACES.flatMap(([name, place]) => [[name, 11, place], [name, 12.4, place]] as const))(
    '%s, at zoom %d',
    async (_, zoom, place) => {
      const { missing, read } = await overlayAt(place, zoom, answer);
      expect(missing).toEqual([]);
      for (const z of [10, 11, 12, zoom < 12 ? 13 : 14]) expect([...read].some((name) => name.startsWith(`${z}/`))).toBe(true);
    },
    30_000,
  );
});
