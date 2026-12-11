/** The parsers of STEPS.md 3.2 and 3.3 (support/params.ts) and the expansion of patterns
 *  (support/expand.ts). */
import { describe, expect, test } from 'vitest';
import { escapeLiteral, expand } from '../support/expand';
import {
  absoluteTolerance,
  countHolds,
  paramType,
  parseAccuracy,
  parseAngle,
  parseColour,
  parseCount,
  parseDate,
  parseDefect,
  parseDistance,
  parseDuration,
  parseInsets,
  parseInstant,
  parseKey,
  parseN,
  parsePoint,
  parsePosition,
  parseRequest,
  parseRequestKind,
  parseRequests,
  parseTarget,
  parseTextTolerance,
  parseTime,
  parseTolerance,
  parseZooms,
  splitList,
} from '../support/params';

describe('numbers and quantities', () => {
  test('numbers take a minus sign of either kind and decimals', () => {
    expect(parseN('-1.5')).toBe(-1.5);
    expect(parseN('−2')).toBe(-2);
    expect(() => parseN('1e3')).toThrow();
  });
  test('distances, angles and durations', () => {
    expect(parseDistance('1.2 km')).toBe(1200);
    expect(parseAngle('−0.5°')).toBe(-0.5);
    expect(parseDuration('2 min')).toBe(120_000);
    expect(parseDuration('1 day')).toBe(86_400_000);
    expect(parseDuration('250 ms')).toBe(250);
  });
  test('tolerances keep their unit', () => {
    expect(parseTolerance('(±0.0002°)')).toMatchObject({ value: 0.0002, unit: '°' });
    expect(parseTolerance('(±8 per channel)')).toMatchObject({ value: 8, unit: 'per channel' });
    expect(parseTolerance('(±0.05)')).toMatchObject({ value: 0.05, unit: '' });
    expect(parseTolerance('(±10 %)')).toMatchObject({ value: 10, unit: '%' });
    expect(() => parseTolerance('(±-1 pt)')).toThrow();
  });
  test('zooms are lists, "to" a range with both ends', () => {
    expect(parseZooms('12')).toEqual([12]);
    expect(parseZooms('13 and 14')).toEqual([13, 14]);
    expect(parseZooms('10 to 12')).toEqual([10, 11, 12]);
    expect(() => parseZooms('14 and 13')).toThrow();
  });
  test('counts', () => {
    expect(countHolds(parseCount('no'), 0)).toBe(true);
    expect(countHolds(parseCount('at most 2'), 3)).toBe(false);
    expect(countHolds(parseCount('at least 2'), 3)).toBe(true);
    expect(countHolds(parseCount('exactly 1'), 1)).toBe(true);
  });
});

describe('texts and targets', () => {
  test('lists split at ", ", " and " and ", and "', () => {
    expect(splitList('`a`, `b` and `c`')).toEqual(['a', 'b', 'c']);
    expect(splitList('`a`, `b`, and `c`')).toEqual(['a', 'b', 'c']);
    expect(splitList('`a`')).toEqual(['a']);
    expect(() => splitList('`a` or `b`')).toThrow();
  });
  test('targets are test ids in kebab case or visible texts', () => {
    expect(parseTarget('`#search-result-1`')).toEqual({ kind: 'id', id: 'search-result-1', raw: '#search-result-1' });
    expect(parseTarget('`Settings`')).toEqual({ kind: 'text', text: 'Settings', raw: 'Settings' });
    expect(() => parseTarget('`#Search`')).toThrow();
  });
  test('text tolerances', () => {
    expect(parseTextTolerance('with each time ±2 min')).toEqual({ kind: 'time', min: 2 });
    expect(parseTextTolerance('with each number ±1')).toEqual({ kind: 'number', abs: 1 });
    expect(parseTextTolerance('with each number ±5 % of its value')).toEqual({ kind: 'percent', pct: 5 });
  });
});

describe('places, times and requests', () => {
  test('positions in degrees and the places of DOM-4', () => {
    expect(parsePosition('46.6863° N, 7.8632° E')).toMatchObject({ lat: 46.6863, lon: 7.8632 });
    expect(parsePosition('1° S, 2° W')).toMatchObject({ lat: -1, lon: -2 });
    expect(parsePosition('Interlaken').lat).toBeGreaterThan(46);
  });
  test('dates, times and offsets of DOM-18', () => {
    expect(parseDate('2025-12-21')).toMatchObject({ y: 2025, m: 12, d: 21 });
    expect(() => parseDate('2025-02-30')).toThrow();
    expect(parseTime('07:05')).toMatchObject({ h: 7, min: 5, s: 0 });
    expect(parseTime('23:59:30 UTC+5:30')).toMatchObject({ s: 30, offsetMin: 330 });
    expect(parseTime('12:00 UTC-5').offsetMin).toBe(-300);
    expect(() => parseTime('24:00')).toThrow();
  });
  test('instants', () => {
    expect(parseInstant('30 s')).toMatchObject({ kind: 'elapsed', ms: 30_000 });
    expect(parseInstant('2025-12-21 12:00')).toMatchObject({ kind: 'datetime' });
    expect(parseInstant('5 s after the first request to `photon.komoot.io`')).toMatchObject({
      kind: 'after',
      ms: 5000,
      request: { which: 'first', to: 'photon.komoot.io' },
    });
  });
  test('requests, request kinds and rules', () => {
    expect(parseRequest('the last request for the map tile `12/2140/1447`')).toEqual({
      which: 'last',
      mapTile: '12/2140/1447',
    });
    expect(parseRequestKind('elevation tile requests of zoom 12 and 13')).toEqual({ tiles: 'dem', zooms: [12, 13] });
    expect(parseRequestKind('different map tiles')).toEqual({ different: 'map' });
    expect(parseRequestKind('requests for the search `Bern`')).toEqual({ search: 'Bern' });
    expect(parseRequests('the next 3 requests to `tiles.mapterhorn.com`')).toEqual({
      next: 'tiles.mapterhorn.com',
      count: 3,
    });
    expect(parseRequests('every map tile of zoom 10 to 11')).toEqual({ mapTiles: true, zooms: [10, 11] });
    expect(parseKey('`12/2140/1447`').key).toBe('12/2140/1447');
  });
  test('points of 3.5', () => {
    expect(parsePoint('the crosshair')).toEqual({ kind: 'crosshair' });
    expect(parsePoint('40 pt left of the crosshair')).toEqual({ kind: 'offset', dx: -40, dy: 0 });
    expect(parsePoint('(8, −8) pt from the crosshair')).toEqual({ kind: 'offset', dx: 8, dy: -8 });
    expect(parsePoint("10 pt right of the time tape's needle")).toEqual({ kind: 'needle', dx: 10 });
    expect(parsePoint('the centre of `#map`')).toMatchObject({ kind: 'centre' });
  });
  test('colours, insets, accuracies and defects', () => {
    expect(parseColour('#3A6496')).toEqual([0x3a, 0x64, 0x96]);
    expect(() => parseColour('#3a6496')).toThrow();
    expect(parseInsets('T 47 pt and B 34 pt')).toEqual({ top: 47, bottom: 34, left: 0, right: 0 });
    expect(parseAccuracy('without an accuracy')).toBeNull();
    expect(parseAccuracy('with an accuracy of 25 m')).toBe(25);
    expect(parseDefect('an image of 256 × 256 px')).toEqual({ imagePx: [256, 256] });
  });
  test('each type matches its examples whole', () => {
    const whole = (name: string, s: string): boolean => new RegExp(`^(?:${paramType(name).regexp})$`).test(s);
    expect(whole('position', '46.6863° N, 7.8632° E')).toBe(true);
    expect(whole('time', '12:00 UTC+1')).toBe(true);
    expect(whole('zooms', '5 to 7')).toBe(true);
    expect(whole('count', 'at least 3')).toBe(true);
    expect(whole('target', '``')).toBe(false);
  });
});

describe('expansion of patterns (STEPS.md 3.1)', () => {
  test('optional parts and alternatives give one expression each', () => {
    const ex = expand('{target} is( not) shown');
    expect(ex.map((e) => e.expression)).toEqual(['{target} is shown', '{target} is not shown']);
    expect(ex.map((e) => e.optionals)).toEqual([[false], [true]]);
    const alt = expand('the device goes online/offline');
    expect(alt.map((e) => e.alternatives)).toEqual([['online'], ['offline']]);
  });
  test('a parameter in an optional part is absent or present', () => {
    const ex = expand('the map centre is {position}( {tolerance})');
    expect(ex.map((e) => e.paramsPresent)).toEqual([
      [true, false],
      [true, true],
    ]);
  });
  test('what Cucumber expressions treat specially in literal text is escaped', () => {
    expect(escapeLiteral('a (b) {c} d/e \\')).toBe('a \\(b\\) \\{c\\} d\\/e \\\\');
  });
  test('words of an alternative in an absent optional part do not repeat an expression', () => {
    const ex = expand('{count} {request-kind} has/have been sent( between {instant} and {instant})');
    expect(ex).toHaveLength(4);
  });
});

describe('{tolerance} of a step (STEPS.md 3.2)', () => {
  const tol = (t: string) => parseTolerance(t);
  test('the unit of the value, or % of the expected value, or the default', () => {
    expect(absoluteTolerance(undefined, 256, 'pt', 0.5, 'a width')).toBe(0.5);
    expect(absoluteTolerance(tol('(±2 pt)'), 256, 'pt', 0.5, 'a width')).toBe(2);
    expect(absoluteTolerance(tol('(±1 %)'), 256, 'pt', 0.5, 'a width')).toBeCloseTo(2.56, 12);
    expect(absoluteTolerance(tol('(±1 %)'), 512, 'pt', 0.5, 'a width')).toBeCloseTo(5.12, 12);
    expect(absoluteTolerance(tol('(±10 %)'), -50, '°', 1, 'an angle')).toBe(5);
    expect(absoluteTolerance(tol('(±0.05)'), 12.5, '', 0.01, 'a map zoom')).toBe(0.05);
    expect(absoluteTolerance(tol('(±1 %)'), 12.5, '', 0.01, 'a map zoom')).toBeCloseTo(0.125, 12);
  });
  test('another unit is rejected with the reason', () => {
    expect(() => absoluteTolerance(tol('(±1 m)'), 256, 'pt', 0.5, 'a width')).toThrow(
      /a width takes a tolerance in pt or %/,
    );
    expect(() => absoluteTolerance(tol('(±1 pt)'), 12, '', 0.01, 'a map zoom')).toThrow(/no unit or %/);
    expect(() => absoluteTolerance(tol('(±2 per channel)'), 12, '°', 1, 'an angle')).toThrow(/°/);
  });
});
