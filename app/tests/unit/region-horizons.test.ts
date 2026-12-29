import { describe, expect, test } from 'vitest';
import { ANSWERS, horizonsAt, PLACES } from './regions';

describe.each(ANSWERS)('REG-4, TERR-4: a region has every height that the horizons at its corners read, %s', (_, answer) => {
  test.each(PLACES)('%s', async (_, place) => {
    const { missing, read } = await horizonsAt(place, answer);
    expect(missing).toEqual([]);
    for (const z of [10, 11, 12, 14]) expect([...read].some((name) => name.startsWith(`${z}/`))).toBe(true);
  }, 30_000);
});
