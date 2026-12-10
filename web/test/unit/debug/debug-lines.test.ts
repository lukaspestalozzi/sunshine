/** The debug box's lines (DEBUG-2 to DEBUG-7) and their formats. */
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { DebugValues } from '../../../src/core/text/debug';
import { agreementLine, debugLines, durationText, mibText } from '../../../src/core/text/debug';
import { createDebugRecords, readDebugValues } from '../../../src/services/debug/records';

const NONE = readDebugValues(createDebugRecords());
const ALL = { timings: true, tiles: true, dayState: true, agreement: true };
const MIB = 1_048_576;

const VALUES: DebugValues = {
  horizon: { totalMs: 231.7, tilesMs: 4.25 },
  sunPeriods: { ms: 0.43 },
  grid: { gridMs: 1234, imageMs: 12.9 },
  dayTiming: { steps: 48, nightSteps: 31, ms: 42_049 },
  gridTiles: { total: 12, network: 3, memory: 8, unavailable: 1 },
  horizonTiles: { total: 9, network: 0, memory: 9, unavailable: 0 },
  tileMemoryBytes: 37.5 * MIB,
  day: { ready: 12, steps: 48, cellPt: 8, stepMin: 30 },
  area: { widthPt: 820, heightPt: 1180.4, zoom: 11.35 },
  reused: 0.125,
  cache: { days: 1, bytes: 2.4 * MIB },
  agreement: { kind: 'done', agree: 49, compared: 50 },
};

describe('the lines of the debug box', () => {
  it('show a dash for every value not computed yet (DEBUG-3)', () => {
    expect(debugLines(ALL, NONE)).toEqual([
      'Horizon –',
      'Sun periods –',
      'Grid –',
      'Day –',
      'Grid tiles –',
      'Horizon tiles –',
      'Memory –',
      'Day –',
      'Area –',
      'Reused –',
      'Cache –',
      'Agreement –',
    ]);
  });

  it('follow the groups switched on, in their order (DEBUG-2)', () => {
    expect(debugLines({ timings: false, tiles: false, dayState: false, agreement: false }, VALUES)).toEqual([]);
    expect(debugLines({ timings: false, tiles: false, dayState: false, agreement: true }, NONE)).toEqual([
      'Agreement –',
    ]);
    expect(debugLines(ALL, VALUES)).toEqual([
      'Horizon 231 ms (tiles 4.2 ms)',
      'Sun periods 0.4 ms',
      'Grid 1.2 s, image 12 ms',
      'Day 48 steps (31 night) 42.0 s',
      'Grid tiles 12 (3 network, 8 memory, 1 unavailable)',
      'Horizon tiles 9 (0 network, 9 memory, 0 unavailable)',
      'Memory 38 MiB',
      'Day 12/48 steps, 8 pt / 30 min',
      'Area 820×1180 pt, zoom 11.4',
      'Reused 13 %',
      'Cache 1 day, 2 MiB',
      'Agreement 49 of 50 cells (98 %)',
    ]);
  });

  it('write the day cache without its memory where it is not known', () => {
    const lines = debugLines(
      { timings: false, tiles: false, dayState: true, agreement: false },
      { ...VALUES, cache: { days: 3, bytes: null }, reused: 0 },
    );
    expect(lines.slice(2)).toEqual(['Reused 0 %', 'Cache 3 days']);
  });

  it('write the agreement check as DEBUG-7 says', () => {
    expect(agreementLine({ kind: 'checking' })).toBe('Agreement …');
    expect(agreementLine({ kind: 'done', agree: 0, compared: 0 })).toBe('Agreement 0 of 0 cells (0 %)');
    expect(agreementLine({ kind: 'done', agree: 2, compared: 3 })).toBe('Agreement 2 of 3 cells (66 %)');
    expect(agreementLine({ kind: 'done', agree: 50, compared: 50 })).toBe('Agreement 50 of 50 cells (100 %)');
  });

  it('write durations in ms or s, readable at a glance', () => {
    expect(durationText(0)).toBe('0.0 ms');
    expect(durationText(9.99)).toBe('9.9 ms');
    expect(durationText(10)).toBe('10 ms');
    expect(durationText(999.9)).toBe('999 ms');
    expect(durationText(1000)).toBe('1.0 s');
    expect(durationText(1049)).toBe('1.0 s');
    expect(durationText(1050)).toBe('1.1 s');
    expect(durationText(Number.NaN)).toBe('0.0 ms');
    fc.assert(
      fc.property(fc.double({ min: 0, max: 1e7, noNaN: true }), (ms) => {
        expect(durationText(ms)).toMatch(/^\d+(?:\.\d+)? (?:ms|s)$/);
      }),
    );
  });

  it('write memory in whole MiB, half up', () => {
    expect(mibText(0)).toBe('0 MiB');
    expect(mibText(MIB / 2)).toBe('1 MiB');
    expect(mibText(MIB / 2 - 1)).toBe('0 MiB');
  });
});
