/** The B.9 smoke test's reading of SETS.md, its pass rule and its report. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { b9Passes, readB9, renderB9, type B9Result } from '../../acceptance/b9';

const SETS = readFileSync(new URL('../../../../spec/testdata/SETS.md', import.meta.url), 'utf8');

describe('readB9', () => {
  const places = readB9(SETS);

  it('reads the five observers of B.9 with their centres and grounds', () => {
    expect(places.map((p) => [p.name, p.set, p.lat, p.lon, p.groundM])).toEqual([
      ['Interlaken', 'T-INT', 46.6863, 7.8632, 568.1],
      ['Lauterbrunnen', 'T-LAU', 46.5935, 7.9091, 785.6],
      ['Grindelwald', 'T-GRI', 46.6242, 8.0414, 1048.6],
      ['Mürren', 'T-MUE', 46.559, 7.892, 1634.1],
      ['Kleine Scheidegg', 'T-KS', 46.5853, 7.961, 2061.3],
    ]);
  });

  it('reads every 10° of azimuth with its value as written', () => {
    for (const p of places) expect([...p.reference.keys()]).toEqual(Array.from({ length: 36 }, (_, i) => i * 10));
    expect(places[0]!.reference.get(0)).toEqual({ deg: 24.49, text: '24.49' });
    expect(places[0]!.reference.get(20)).toEqual({ deg: 18, text: '18.0' });
    expect(places[4]!.reference.get(50)).toEqual({ deg: 0.7, text: '0.7' });
  });

  it('fails on a file without the table', () => {
    expect(() => readB9(SETS.replace('| Azimuth |', '| Bearing |'))).toThrow(/no table/);
  });
});

describe('b9Passes', () => {
  it('takes ±1.0° from 3° up', () => {
    expect(b9Passes(5, 6)).toBe(true);
    expect(b9Passes(5, 4)).toBe(true);
    expect(b9Passes(5, 6.01)).toBe(false);
    expect(b9Passes(5, 3.99)).toBe(false);
    expect(b9Passes(3, 4.01)).toBe(false);
    expect(b9Passes(3, 2)).toBe(true);
  });

  it('takes at most 1.0° under, and anything above, below 3°', () => {
    expect(b9Passes(2.25, 1.25)).toBe(true);
    expect(b9Passes(2.25, 1.24)).toBe(false);
    expect(b9Passes(2.25, 30)).toBe(true);
    expect(b9Passes(0.7, -0.3)).toBe(true);
  });
});

describe('renderB9', () => {
  it('counts and marks the misses', () => {
    const place = readB9(SETS)[0]!;
    const row = (azimuthDeg: number, appDeg: number, stoppedEarly = false) => ({
      azimuthDeg,
      referenceText: place.reference.get(azimuthDeg)!.text,
      referenceDeg: place.reference.get(azimuthDeg)!.deg,
      appDeg,
      complete: true,
      crosshair: { deg: stoppedEarly ? -2 : appDeg, complete: true, stoppedEarly },
    });
    const result: B9Result = { place, groundM: 568.04, rows: [row(0, 24.5, true), row(10, 23)] };
    const md = renderB9([result], ['How.']);
    expect(md).toContain('1 of 2 azimuths pass, 1 miss.');
    expect(md).toContain('| Interlaken | T-INT | 1 | 1 | 568.0 m | 568.1 m | 1 of 2 |');
    expect(md).toContain('| 0° | 24.49° | 24.50° | +0.01° | pass (±1.0°) | stopped early at -2.00° (HOR-5) |');
    expect(md).toContain('| 10° | 21.1° | 23.00° | +1.90° | **miss** (±1.0°) | same |');
  });
});
