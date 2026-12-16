import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type CaseFile, Fields, MalformedCase } from './case-file.ts';
import {
  compareAtLeast,
  compareExact,
  compareNumber,
  compareSet,
  compareSets,
  compareTime,
  expects,
  type Finding,
  fieldOf,
  ownFinding,
} from './compare.ts';

function caseOf(
  expected: Record<string, unknown>,
  tolerance: Record<string, unknown> = {},
  input: Record<string, unknown> = {},
): CaseFile {
  return {
    name: 'x',
    dir: '/x',
    ref: '',
    description: 'x',
    rules: [],
    kind: 'x',
    dem: [],
    platforms: ['web'],
    input: new Fields(input, 'input'),
    expected,
    tolerance,
  };
}

const oks = (findings: Finding[]): boolean[] => findings.map((f) => f.ok);
const passes = (findings: Finding[]): boolean => findings.length > 0 && findings.every((f) => f.ok);
const malformed = (run: () => unknown, why: RegExp): void => {
  assert.throws(run, (e: unknown) => e instanceof MalformedCase && why.test(e.message), `${why}`);
};

test('a field that the case does not expect gives no finding', () => {
  const c = caseOf({ a: 1 });
  assert.equal(expects(c, 'a'), true);
  assert.equal(expects(c, 'b'), false);
  assert.equal(expects(c, 'toString'), false);
  assert.deepEqual(compareNumber(c, 'b', 1), []);
  assert.deepEqual(compareExact(c, 'b', 1), []);
  assert.deepEqual(compareSet(c, 'b', []), []);
  assert.deepEqual(compareSets(c, 'b', []), []);
  assert.deepEqual(compareTime(c, 'b', 0, { tolerance: 'event_minutes' }), []);
  assert.deepEqual(compareAtLeast(c, 'b', 1), []);
  assert.throws(() => ownFinding(c, 'b', true, 1), /does not expect b/);
});

test('a number without a tolerance is compared exactly, but for the 1e-9 of binary floating point', () => {
  const c = caseOf({ h: 0.3, n: 568 });
  assert.deepEqual(compareNumber(c, 'h', 0.3), [
    { value: 'h', expected: 0.3, actual: 0.3, tolerance: 'exact', ok: true },
  ]);
  // README 2.7: "e.g. 0.1 + 0.2 against 0.3"
  assert.notEqual(0.1 + 0.2, 0.3);
  assert.equal(passes(compareNumber(c, 'h', 0.1 + 0.2)), true);
  assert.equal(passes(compareNumber(c, 'h', 0.3 + 0.9e-9)), true);
  assert.equal(passes(compareNumber(c, 'h', 0.3 + 1.2e-9)), false);
  assert.equal(passes(compareNumber(c, 'h', 0.3 - 1.2e-9)), false);
  assert.equal(passes(compareNumber(c, 'n', 568)), true);
  assert.equal(passes(compareNumber(c, 'n', 568.00390625)), false);
  assert.deepEqual(compareNumber(c, 'n', 567.5), [
    { value: 'n', expected: 568, actual: 567.5, tolerance: 'exact', ok: false },
  ]);
});

test('an absolute tolerance: |computed - expected| <= t, both ends included', () => {
  const c = caseOf({ elevation_m: 568 }, { elevation_m: 0.5 });
  assert.equal(passes(compareNumber(c, 'elevation_m', 568.5)), true);
  assert.equal(passes(compareNumber(c, 'elevation_m', 567.5)), true);
  assert.equal(passes(compareNumber(c, 'elevation_m', 568.5000001)), false);
  assert.equal(passes(compareNumber(c, 'elevation_m', 567.4999999)), false);
  assert.equal(compareNumber(c, 'elevation_m', 570)[0]!.tolerance, 0.5);
  // a tolerance of 0 is exact
  const zero = caseOf({ a: 1 }, { a: 0 });
  assert.equal(passes(compareNumber(zero, 'a', 1)), true);
  assert.equal(passes(compareNumber(zero, 'a', 1.00000001)), false);
});

test('an asymmetric tolerance: expected - below <= computed <= expected + above', () => {
  // the summits of TERR-3: between 10 m below and 1 m above the reference
  const c = caseOf({ elevation_m: 4158 }, { elevation_m_below: 10, elevation_m_above: 1 });
  assert.equal(passes(compareNumber(c, 'elevation_m', 4148)), true);
  assert.equal(passes(compareNumber(c, 'elevation_m', 4159)), true);
  assert.equal(passes(compareNumber(c, 'elevation_m', 4155.2)), true);
  assert.equal(passes(compareNumber(c, 'elevation_m', 4147.99)), false);
  assert.equal(passes(compareNumber(c, 'elevation_m', 4159.01)), false);
  assert.deepEqual(compareNumber(c, 'elevation_m', 4160)[0]!.tolerance, {
    elevation_m_below: 10,
    elevation_m_above: 1,
  });
  // a side that the case does not give is exact
  const below = caseOf({ a: 10 }, { a_below: 2 });
  assert.equal(passes(compareNumber(below, 'a', 8)), true);
  assert.equal(passes(compareNumber(below, 'a', 10)), true);
  assert.equal(passes(compareNumber(below, 'a', 10.001)), false);
  const above = caseOf({ a: 10 }, { a_above: 2 });
  assert.equal(passes(compareNumber(above, 'a', 12)), true);
  assert.equal(passes(compareNumber(above, 'a', 9.999)), false);
});

test('a relative tolerance: |computed - expected| <= |expected| * p / 100', () => {
  const c = caseOf({ width_km: 5.25, m_per_pt: -200 }, { width_km_percent: 1, m_per_pt_percent: 0.5 });
  assert.equal(passes(compareNumber(c, 'width_km', 5.3025)), true);
  assert.equal(passes(compareNumber(c, 'width_km', 5.1975)), true);
  assert.equal(passes(compareNumber(c, 'width_km', 5.3026)), false);
  assert.equal(passes(compareNumber(c, 'width_km', 5.1974)), false);
  // of the expected value's size, also where it is negative
  assert.equal(passes(compareNumber(c, 'm_per_pt', -201)), true);
  assert.equal(passes(compareNumber(c, 'm_per_pt', -199)), true);
  assert.equal(passes(compareNumber(c, 'm_per_pt', -201.01)), false);
  assert.deepEqual(compareNumber(c, 'width_km', 6)[0]!.tolerance, { width_km_percent: 1 });
});

test('a tolerance that the kind names for the field is the one used, and is shown by its name', () => {
  const c = caseOf({ day_length_minutes: 500, other: 1 }, { length_minutes: 2 });
  assert.equal(passes(compareNumber(c, 'day_length_minutes', 502)), false);
  assert.equal(passes(compareNumber(c, 'day_length_minutes', 502, { tolerance: 'length_minutes' })), true);
  assert.equal(passes(compareNumber(c, 'day_length_minutes', 502.1, { tolerance: 'length_minutes' })), false);
  assert.deepEqual(compareNumber(c, 'day_length_minutes', 0, { tolerance: 'length_minutes' })[0]!.tolerance, {
    length_minutes: 2,
  });
});

test('a tolerance that is no number, or given in two forms, makes the case malformed', () => {
  malformed(() => compareNumber(caseOf({ a: 1 }, { a: '0.1' }), 'a', 1), /tolerance\.a must be a number/);
  malformed(() => compareNumber(caseOf({ a: 1 }, { a: -0.1 }), 'a', 1), /0 or more/);
  malformed(() => compareNumber(caseOf({ a: 1 }, { a: Number.NaN }), 'a', 1), /must be a number/);
  malformed(() => compareNumber(caseOf({ a: 1 }, { a: 0.1, a_percent: 1 }), 'a', 1), /more than one form/);
  malformed(() => compareNumber(caseOf({ a: 1 }, { a: 0.1, a_above: 1 }), 'a', 1), /more than one form/);
  malformed(() => compareNumber(caseOf({ a: 1 }, { a_below: 0.1, a_percent: 1 }), 'a', 1), /more than one form/);
  malformed(() => compareNumber(caseOf({ a: 'one' }), 'a', 1), /expected\.a must be a number/);
  malformed(() => compareNumber(caseOf({ a: [1, 'two'] }), 'a', [1, 2]), /expected\.a\[1\] must be a number/);
  malformed(() => compareNumber(caseOf({ a: Number.POSITIVE_INFINITY }), 'a', 1), /must be a number/);
});

test('a computed value that is no finite number fails', () => {
  const c = caseOf({ a: 1 }, { a: 1e9 });
  for (const actual of [
    Number.NaN,
    Number.POSITIVE_INFINITY,
    Number.NEGATIVE_INFINITY,
    null,
    undefined,
    '1',
    [1],
    true,
    {},
  ]) {
    assert.equal(passes(compareNumber(c, 'a', actual)), false, String(actual));
  }
  assert.equal(compareNumber(c, 'a', undefined)[0]!.actual, null);
  assert.ok(Number.isNaN(compareNumber(c, 'a', Number.NaN)[0]!.actual as number));
});

test('an azimuth is compared around the circle', () => {
  const c = caseOf({ azimuth_deg: 359.9, bearing_deg: 359.9 }, { azimuth_deg: 0.2, bearing_deg: 0.2 });
  // README 2.7: "359.9° and 0.1° are 0.2° apart"
  assert.equal(passes(compareNumber(c, 'azimuth_deg', 0.1)), true);
  assert.equal(passes(compareNumber(c, 'azimuth_deg', 359.7)), true);
  assert.equal(passes(compareNumber(c, 'azimuth_deg', 0.11)), false);
  assert.equal(passes(compareNumber(c, 'azimuth_deg', 359.69)), false);
  assert.equal(passes(compareNumber(c, 'azimuth_deg', 360.05)), true);
  assert.equal(passes(compareNumber(c, 'azimuth_deg', -0.05)), true);
  // only a field named azimuth_deg, or one that the kind calls circular
  assert.equal(passes(compareNumber(c, 'bearing_deg', 0.1)), false);
  assert.equal(passes(compareNumber(c, 'bearing_deg', 0.1, { circular: true })), true);
  assert.equal(passes(compareNumber(c, 'azimuth_deg', 0.1, { circular: false })), false);
  const low = caseOf({ azimuth_deg: [0.1, 180] }, { azimuth_deg: 0.2 });
  assert.deepEqual(oks(compareNumber(low, 'azimuth_deg', [359.95, 180.2])), [true, true]);
  assert.deepEqual(oks(compareNumber(low, 'azimuth_deg', [359.85, 179.7])), [false, false]);
  // asymmetric, around the circle: clockwise is above
  const asym = caseOf({ azimuth_deg: 359 }, { azimuth_deg_below: 1, azimuth_deg_above: 3 });
  assert.equal(passes(compareNumber(asym, 'azimuth_deg', 1.9)), true);
  assert.equal(passes(compareNumber(asym, 'azimuth_deg', 2.1)), false);
  assert.equal(passes(compareNumber(asym, 'azimuth_deg', 358.1)), true);
  assert.equal(passes(compareNumber(asym, 'azimuth_deg', 357.9)), false);
});

test('a list is compared element by element, each with the field tolerance, and each element is named', () => {
  const c = caseOf({ heights_m: [0, 568, -0.5] });
  assert.deepEqual(compareNumber(c, 'heights_m', [0, 568, -0.498]), [
    { value: 'heights_m[0]', expected: 0, actual: 0, tolerance: 'exact', ok: true },
    { value: 'heights_m[1]', expected: 568, actual: 568, tolerance: 'exact', ok: true },
    { value: 'heights_m[2]', expected: -0.5, actual: -0.498, tolerance: 'exact', ok: false },
  ]);
  assert.equal(passes(compareNumber(c, 'heights_m', new Float32Array([0, 568, -0.5]))), true);
  // another length, or no list: one finding for the whole field
  assert.deepEqual(compareNumber(c, 'heights_m', [0, 568]), [
    { value: 'heights_m', expected: [0, 568, -0.5], actual: [0, 568], tolerance: 'exact', ok: false },
  ]);
  assert.deepEqual(oks(compareNumber(c, 'heights_m', [0, 568, -0.5, 1])), [false]);
  assert.deepEqual(oks(compareNumber(c, 'heights_m', 568)), [false]);
  assert.deepEqual(oks(compareNumber(c, 'heights_m', null)), [false]);
  // a list of lists, each element with the tolerance
  const p = caseOf(
    {
      positions: [
        [46.5, 7.5],
        [47, 8],
      ],
    },
    { positions: 0.001 },
  );
  const f = compareNumber(p, 'positions', [
    [46.5005, 7.4995],
    [47.002, 8],
  ]);
  assert.deepEqual(
    f.map((x) => x.value),
    ['positions[0][0]', 'positions[0][1]', 'positions[1][0]', 'positions[1][1]'],
  );
  assert.deepEqual(oks(f), [true, true, false, true]);
  assert.deepEqual(oks(compareNumber(p, 'positions', [[46.5, 7.5], [47]])), [true, true, false]);
  // an empty list is a value too
  const e = caseOf({ periods: [] });
  assert.deepEqual(compareNumber(e, 'periods', []), [
    { value: 'periods', expected: [], actual: [], tolerance: 'exact', ok: true },
  ]);
  assert.deepEqual(oks(compareNumber(e, 'periods', [1])), [false]);
  // a number where a list is computed
  assert.deepEqual(oks(compareNumber(caseOf({ a: 1 }), 'a', [1])), [false]);
});

test('strings, booleans and integers are exactly equal', () => {
  const c = caseOf({
    text: "2'632'600 / 1'170'650",
    known: true,
    count: 96,
    states: ['sun', 'shade', 'unknown'],
    flags: [true, false],
  });
  assert.deepEqual(compareExact(c, 'text', "2'632'600 / 1'170'650"), [
    { value: 'text', expected: "2'632'600 / 1'170'650", actual: "2'632'600 / 1'170'650", tolerance: 'exact', ok: true },
  ]);
  // code point by code point: the typographic apostrophe is another character
  assert.equal(passes(compareExact(c, 'text', '2’632’600 / 1’170’650')), false);
  assert.equal(passes(compareExact(c, 'text', "2'632'600 / 1'170'650 ")), false);
  assert.equal(passes(compareExact(caseOf({ t: 'é' }), 't', 'é')), false);
  assert.equal(passes(compareExact(c, 'known', true)), true);
  assert.equal(passes(compareExact(c, 'known', false)), false);
  assert.equal(passes(compareExact(c, 'known', 'true')), false);
  assert.equal(passes(compareExact(c, 'known', 1)), false);
  assert.equal(passes(compareExact(c, 'count', 96)), true);
  assert.equal(passes(compareExact(c, 'count', 95)), false);
  assert.equal(passes(compareExact(c, 'count', 96.0000000001)), false);
  assert.equal(passes(compareExact(c, 'count', '96')), false);
  assert.deepEqual(oks(compareExact(c, 'states', ['sun', 'shade', 'unknown'])), [true, true, true]);
  const f = compareExact(c, 'states', ['sun', 'sun', 'unknown']);
  assert.deepEqual(oks(f), [true, false, true]);
  assert.deepEqual(f[1], { value: 'states[1]', expected: 'shade', actual: 'sun', tolerance: 'exact', ok: false });
  assert.deepEqual(oks(compareExact(c, 'states', ['sun', 'shade'])), [false]);
  assert.deepEqual(oks(compareExact(c, 'flags', [true, false])), [true, true]);
  assert.deepEqual(oks(compareExact(c, 'flags', [true, undefined])), [true, false]);
  malformed(() => compareExact(caseOf({ a: { b: 1 } }), 'a', { b: 1 }), /must be a string, a boolean or an integer/);
});

test('a set has the same members in any order', () => {
  const c = caseOf({ tiles: ['12/4095/1445', '12/0/1445'], none: [] });
  assert.equal(passes(compareSet(c, 'tiles', ['12/0/1445', '12/4095/1445'])), true);
  assert.equal(passes(compareSet(c, 'tiles', new Set(['12/4095/1445', '12/0/1445']))), true);
  // read twice is the same set
  assert.equal(passes(compareSet(c, 'tiles', ['12/0/1445', '12/4095/1445', '12/0/1445'])), true);
  assert.equal(passes(compareSet(c, 'tiles', ['12/0/1445'])), false);
  assert.equal(passes(compareSet(c, 'tiles', ['12/0/1445', '12/4095/1445', '12/1/1445'])), false);
  assert.equal(passes(compareSet(c, 'tiles', ['12/0/1445', '12/4095/1446'])), false);
  assert.equal(passes(compareSet(c, 'tiles', null)), false);
  assert.equal(passes(compareSet(c, 'tiles', '12/0/1445')), false);
  assert.deepEqual(compareSet(c, 'tiles', ['12/4095/1445']), [
    {
      value: 'tiles',
      expected: ['12/0/1445', '12/4095/1445'],
      actual: ['12/4095/1445'],
      tolerance: 'exact',
      ok: false,
    },
  ]);
  assert.equal(passes(compareSet(c, 'none', [])), true);
  assert.equal(passes(compareSet(c, 'none', new Set())), true);
  assert.equal(passes(compareSet(c, 'none', ['12/0/0'])), false);
  malformed(() => compareSet(caseOf({ tiles: 'x' }), 'tiles', []), /must be a set/);
});

test('with points, a set-valued field holds one set per point, in the order of the points', () => {
  const c = caseOf({ tiles: [['12/4095/1445', '12/0/1445'], ['12/4095/1445']], none: [[], []] });
  const good = compareSets(c, 'tiles', [['12/0/1445', '12/4095/1445'], ['12/4095/1445']]);
  assert.deepEqual(
    good.map((f) => f.value),
    ['tiles[0]', 'tiles[1]'],
  );
  assert.deepEqual(oks(good), [true, true]);
  // the sets of the points in the other order
  assert.deepEqual(oks(compareSets(c, 'tiles', [['12/4095/1445'], ['12/0/1445', '12/4095/1445']])), [false, false]);
  assert.deepEqual(oks(compareSets(c, 'tiles', [['12/0/1445', '12/4095/1445']])), [false]);
  assert.deepEqual(oks(compareSets(c, 'none', [[], new Set()])), [true, true]);
  assert.deepEqual(oks(compareSets(c, 'none', [[], ['12/0/0']])), [true, false]);
  assert.deepEqual(oks(compareSets(caseOf({ tiles: [] }), 'tiles', [])), [true]);
});

test('a time is compared as an instant, with the tolerance in the unit that its name gives', () => {
  const input = { date: '2025-12-21', zone: 'Europe/Zurich' };
  const at = (iso: string): number => Date.parse(iso);
  const c = caseOf({ sunrise: '08:11 UTC+1' }, { event_minutes: 2 }, input);
  const options = { tolerance: 'event_minutes' };
  assert.equal(passes(compareTime(c, 'sunrise', at('2025-12-21T07:11:00Z'), options)), true);
  assert.equal(passes(compareTime(c, 'sunrise', at('2025-12-21T07:13:00Z'), options)), true);
  assert.equal(passes(compareTime(c, 'sunrise', at('2025-12-21T07:09:00Z'), options)), true);
  assert.equal(passes(compareTime(c, 'sunrise', at('2025-12-21T07:13:01Z'), options)), false);
  assert.equal(passes(compareTime(c, 'sunrise', at('2025-12-21T07:08:59Z'), options)), false);
  // "an event of the wrong day, or the wrong offset, fails even when its clock time looks close"
  assert.equal(passes(compareTime(c, 'sunrise', at('2025-12-22T07:11:00Z'), options)), false);
  assert.equal(passes(compareTime(c, 'sunrise', at('2025-12-21T08:11:00Z'), options)), false);
  assert.deepEqual(compareTime(c, 'sunrise', at('2025-12-21T07:16:03Z'), options), [
    {
      value: 'sunrise',
      expected: '08:11 UTC+1',
      actual: '2025-12-21 08:16:03 UTC+1',
      tolerance: { event_minutes: 2 },
      ok: false,
    },
  ]);
  // an event that was not computed
  assert.deepEqual(compareTime(c, 'sunrise', null, options), [
    { value: 'sunrise', expected: '08:11 UTC+1', actual: null, tolerance: { event_minutes: 2 }, ok: false },
  ]);
  assert.equal(passes(compareTime(c, 'sunrise', Number.NaN, options)), false);
  // seconds
  const s = caseOf({ periods: [['09:32:52 UTC+1', '15:20:40 UTC+1']] }, { boundary_seconds: 10 }, input);
  const both = { tolerance: ['boundary_minutes', 'boundary_seconds'] };
  assert.deepEqual(oks(compareTime(s, 'periods', [[at('2025-12-21T08:33:02Z'), at('2025-12-21T14:20:30Z')]], both)), [
    true,
    true,
  ]);
  const late = compareTime(s, 'periods', [[at('2025-12-21T08:33:03Z'), at('2025-12-21T14:20:40Z')]], both);
  assert.deepEqual(oks(late), [false, true]);
  assert.equal(late[0]!.value, 'periods[0][0]');
  assert.deepEqual(late[0]!.tolerance, { boundary_seconds: 10 });
  // minutes, by the other name
  const m = caseOf(
    {
      periods: [
        ['10:09', '14:51'],
        ['15:11', '15:52'],
      ],
    },
    { boundary_minutes: 5, sliver_minutes: 5 },
    input,
  );
  const computed = [
    [at('2025-12-21T09:14:00Z'), at('2025-12-21T13:46:00Z')],
    [at('2025-12-21T14:16:01Z'), at('2025-12-21T14:52:00Z')],
  ];
  assert.deepEqual(oks(compareTime(m, 'periods', computed, both)), [true, true, false, true]);
  // another number of periods
  assert.deepEqual(oks(compareTime(m, 'periods', [computed[0]], both)), [false]);
  // no periods expected and none computed
  assert.deepEqual(oks(compareTime(caseOf({ periods: [] }, {}, input), 'periods', [], both)), [true]);
  assert.deepEqual(oks(compareTime(caseOf({ periods: [] }, {}, input), 'periods', [[1, 2]], both)), [false]);
  // 24:00 is the end of the day
  const end = caseOf({ end: '24:00' }, {}, input);
  assert.equal(passes(compareTime(end, 'end', at('2025-12-21T23:00:00Z'), { tolerance: 'boundary_seconds' })), true);
  assert.equal(passes(compareTime(end, 'end', at('2025-12-21T23:00:01Z'), { tolerance: 'boundary_seconds' })), false);
  assert.deepEqual(compareTime(end, 'end', 0, { tolerance: 'boundary_seconds' })[0]!.tolerance, 'exact');
});

test('a time that the case cannot mean, or a tolerance in two units, makes the case malformed', () => {
  const input = { date: '2025-03-30', zone: 'Europe/Zurich' };
  const options = { tolerance: ['boundary_minutes', 'boundary_seconds'] };
  malformed(() => compareTime(caseOf({ t: '02:30' }, {}, input), 't', 0, options), /does not exist/);
  malformed(() => compareTime(caseOf({ t: 830 }, {}, input), 't', 0, options), /must be a time/);
  malformed(
    () => compareTime(caseOf({ t: '08:30' }, { boundary_minutes: 1, boundary_seconds: 10 }, input), 't', 0, options),
    /one of them/,
  );
  malformed(
    () => compareTime(caseOf({ t: '08:30' }, { boundary_minutes: '1' }, input), 't', 0, options),
    /must be a number/,
  );
  malformed(
    () => compareTime(caseOf({ t: '08:30' }, {}, { date: '2025-03-30' }), 't', 0, options),
    /input\.zone is missing/,
  );
  assert.throws(
    () => compareTime(caseOf({ t: '08:30' }, { t: 1 }, input), 't', 0, { tolerance: 't' }),
    /_seconds, _minutes or _hours/,
  );
});

test('a field with a floor passes when the computed value is at least the expected one', () => {
  const c = caseOf({ min_period_count: 2, min_point_agreement_percent: 99.5 });
  assert.equal(passes(compareAtLeast(c, 'min_period_count', 2)), true);
  assert.equal(passes(compareAtLeast(c, 'min_period_count', 3)), true);
  assert.equal(passes(compareAtLeast(c, 'min_period_count', 1)), false);
  assert.equal(passes(compareAtLeast(c, 'min_point_agreement_percent', 99.5)), true);
  assert.equal(passes(compareAtLeast(c, 'min_point_agreement_percent', 100)), true);
  assert.equal(passes(compareAtLeast(c, 'min_point_agreement_percent', 99.49)), false);
  assert.equal(passes(compareAtLeast(c, 'min_point_agreement_percent', Number.NaN)), false);
  assert.equal(passes(compareAtLeast(c, 'min_point_agreement_percent', null)), false);
  assert.deepEqual(compareAtLeast(c, 'min_period_count', 1), [
    { value: 'min_period_count', expected: 2, actual: 1, tolerance: 'at least', ok: false },
  ]);
  malformed(() => compareAtLeast(caseOf({ a: 'x' }), 'a', 1), /must be a number/);
});

test("a kind's own comparison still shows the case's expected value and tolerance", () => {
  const c = caseOf(
    {
      regions: [
        { north_from_m: 0, north_to_m: 2741, state: 'shade' },
        { north_from_m: 2741, state: 'sun' },
      ],
      order: ['sunset', 'sunrise'],
    },
    { edge_cells: 1, sliver_minutes: 5 },
  );
  assert.deepEqual(ownFinding(c, 'order', false, ['sunrise', 'sunset']), {
    value: 'order',
    expected: ['sunset', 'sunrise'],
    actual: ['sunrise', 'sunset'],
    tolerance: 'exact',
    ok: false,
  });
  assert.deepEqual(
    ownFinding(
      c,
      'regions',
      false,
      { cells: 12, state: 'sun' },
      {
        at: 'regions[0]',
        expected: { north_from_m: 0, north_to_m: 2741, state: 'shade' },
        tolerance: ['edge_cells', 'boundary_minutes'],
      },
    ),
    {
      value: 'regions[0]',
      expected: { north_from_m: 0, north_to_m: 2741, state: 'shade' },
      actual: { cells: 12, state: 'sun' },
      tolerance: { edge_cells: 1 },
      ok: false,
    },
  );
  assert.equal(ownFinding(c, 'order', true, undefined).actual, null);
  assert.throws(() => ownFinding(c, 'regions', true, 1, { at: 'order[0]' }), /no value of the field regions/);
  assert.throws(() => ownFinding(c, 'regions', true, 1, { at: 'regionsX' }), /no value of the field regions/);
});

test('a finding belongs to the field that its value names', () => {
  const f = (value: string): Finding => ({ value, expected: 0, actual: 0, tolerance: 'exact', ok: true });
  assert.equal(fieldOf(f('heights_m')), 'heights_m');
  assert.equal(fieldOf(f('heights_m[2]')), 'heights_m');
  assert.equal(fieldOf(f('periods[0][1]')), 'periods');
});
