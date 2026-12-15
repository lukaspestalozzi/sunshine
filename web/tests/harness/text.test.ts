import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  column,
  debugTileCount,
  fileLines,
  lineMatches,
  linesDifference,
  matchWhere,
  patternParts,
  placeholderValue,
  readWhereTable,
} from './text.ts';

const where = (rows: string[][]) => readWhereTable([['placeholder', 'value', 'tolerance'], ...rows]);

test('step 103: a pattern is split into texts and placeholders', () => {
  assert.deepEqual(patternParts('Sunshine <from>–<to>'), [
    { literal: 'Sunshine ' },
    { name: 'from' },
    { literal: '–' },
    { name: 'to' },
  ]);
  assert.deepEqual(patternParts('<h>:<m>'), [{ name: 'h' }, { literal: ':' }, { name: 'm' }]);
});

test('step 103: the kinds of values of a row', () => {
  assert.deepEqual(placeholderValue('any time', ''), { kind: 'any', what: 'time' });
  assert.deepEqual(placeholderValue('at least 12', ''), { kind: 'bound', bound: 'at least', n: 12 });
  assert.deepEqual(placeholderValue('09:33', '±1 min'), { kind: 'time', minutes: 573, written: '09:33', tolerance: 1 });
  assert.deepEqual(placeholderValue('1937', '±2 %'), {
    kind: 'number',
    n: 1937,
    written: '1937',
    tolerance: 2,
    percent: true,
  });
  assert.deepEqual(placeholderValue('-60.1', ''), {
    kind: 'number',
    n: -60.1,
    written: '-60.1',
    tolerance: 0,
    percent: false,
  });
  assert.deepEqual(placeholderValue('S', ''), { kind: 'text', text: 'S' });
  assert.throws(() => placeholderValue('any time', '±1 min'), /takes no tolerance/);
  assert.throws(() => placeholderValue('09:33', '±1'), /±\{n\} min/);
  assert.throws(() => placeholderValue('S', '±1'), /takes no tolerance/);
});

test('step 103: any time, number, whole number, duration and text', () => {
  const values = where([
    ['from', 'any time', ''],
    ['to', 'any time', ''],
  ]);
  assert.equal(matchWhere('Sunshine 10:09–14:51', 'Sunshine <from>–<to>', values), null);
  assert.notEqual(matchWhere('Sunshine 10:09–none', 'Sunshine <from>–<to>', values), null);
  assert.notEqual(matchWhere('Sunshine 10:9–14:51', 'Sunshine <from>–<to>', values), null);
  const day = where([
    ['h', 'any whole number', ''],
    ['m', 'any whole number', ''],
  ]);
  assert.equal(matchWhere('Day length 8 h 25 min', 'Day length <h> h <m> min', day), null);
  assert.notEqual(matchWhere('Day length 8.5 h 25 min', 'Day length <h> h <m> min', day), null);
  assert.equal(matchWhere('Elevation −12.5°', 'Elevation <e>°', where([['e', 'any number', '']])), null);
  assert.equal(matchWhere('took 8 h 25 min', 'took <d>', where([['d', 'any duration', '']])), null);
  assert.equal(matchWhere('took 120 ms', 'took <d>', where([['d', 'any duration', '']])), null);
  assert.notEqual(matchWhere('took soon', 'took <d>', where([['d', 'any duration', '']])), null);
  assert.equal(matchWhere('Eigerstrasse 12', 'Eigerstrasse<s>12', where([['s', 'any text', '']])), null);
  assert.equal(matchWhere('Eigerstrasse12', 'Eigerstrasse<s>12', where([['s', 'any text', '']])), null);
});

test('step 103: bounds, and numbers and times with their tolerances, both ends included', () => {
  const h = (value: string, tolerance = '') => where([['h', value, tolerance]]);
  assert.equal(matchWhere('12:30', '<h>:30', h('at least 12')), null);
  assert.notEqual(matchWhere('11:30', '<h>:30', h('at least 12')), null);
  assert.equal(matchWhere('99 %', '<h> %', h('at most 99')), null);
  assert.notEqual(matchWhere('100 %', '<h> %', h('at most 99')), null);
  assert.equal(matchWhere('m 35', 'm <h>', h('33', '±2')), null);
  assert.notEqual(matchWhere('m 36', 'm <h>', h('33', '±2')), null);
  assert.equal(matchWhere('m 1975', 'm <h>', h('1937', '±2 %')), null);
  assert.notEqual(matchWhere('m 1976', 'm <h>', h('1937', '±2 %')), null);
  assert.equal(matchWhere('m 8', 'm <h>', h('8')), null);
  assert.equal(matchWhere('m 8.0', 'm <h>', h('8')), null);
  assert.notEqual(matchWhere('m 9', 'm <h>', h('8')), null);
  assert.equal(matchWhere('at 09:34', 'at <h>', h('09:33', '±1 min')), null);
  assert.notEqual(matchWhere('at 09:35', 'at <h>', h('09:33', '±1 min')), null);
  assert.equal(matchWhere('at 00:00', 'at <h>', h('23:59', '±1 min')), null);
  assert.equal(matchWhere('dir S', 'dir <h>', h('S')), null);
  assert.notEqual(matchWhere('dir SW', 'dir <h>', h('S')), null);
});

test('step 103: a placeholder not in the table matches any text; every split is tried', () => {
  assert.equal(matchWhere('Sunrise 08:12 Sunset 16:40', 'Sunrise <a> Sunset <b>', where([['b', '16:40', '']])), null);
  assert.equal(matchWhere('Sunrise  Sunset 16:40', 'Sunrise <a> Sunset 16:40', new Map()), null);
  // `<a>` could take `1` or `12`; only `1` leaves `2:30` for the rest.
  assert.equal(matchWhere('12:30', '<a><b>:30', where([['b', 'at least 2', '']])), null);
  assert.throws(() => matchWhere('x', '<a>', where([['b', 'any text', '']])), /does not hold/);
});

test('step 103: the table needs its columns', () => {
  assert.throws(() => readWhereTable([['placeholder', 'tolerance']]), /`placeholder` and `value`/);
  assert.throws(() => readWhereTable([['placeholder', 'value', 'other']]), /no column `other`/);
  assert.throws(() => readWhereTable(null), /no table/);
  assert.equal(
    readWhereTable([
      ['placeholder', 'value'],
      ['h', 'any time'],
    ]).size,
    1,
  );
});

test('steps 104, 105, 123: lines are compared in order and no others', () => {
  assert.deepEqual(column([['line'], ['a'], ['b']], 'line'), ['a', 'b']);
  assert.throws(() => column([['lines'], ['a']], 'line'), /no column `line`/);
  const exact = (line: string, row: string) => (line === row ? null : 'differs');
  assert.equal(linesDifference(['a', 'b'], ['a', 'b'], exact), null);
  assert.match(linesDifference(['a'], ['a', 'b'], exact) ?? '', /found 1 line\(s\): `a`; expected 2/);
  assert.match(linesDifference(['a', 'c'], ['a', 'b'], exact) ?? '', /line 2: differs/);
  assert.ok(lineMatches('Horizon 120 ms', 'Horizon <t>'));
  assert.ok(!lineMatches('Overlay 120 ms', 'Horizon <t>'));
});

test('step 123: the lines of a file', () => {
  assert.deepEqual(fileLines('User-agent: *\nDisallow: /\n'), ['User-agent: *', 'Disallow: /']);
  assert.deepEqual(fileLines('User-agent: *\r\nDisallow: /'), ['User-agent: *', 'Disallow: /']);
  assert.deepEqual(fileLines('a\n\nb\n'), ['a', '', 'b']);
  assert.deepEqual(fileLines(''), ['']);
});

test("step 225: the debug box's Tiles lines", () => {
  const box =
    'Overlay tiles: network 0, storage 2, memory 31, unavailable 4 Horizon tiles: memory 7, network 207 Memory used: 12 MiB';
  assert.equal(debugTileCount(box, 'overlay', 'memory'), 31);
  assert.equal(debugTileCount(box, 'overlay', 'unavailable'), 4);
  assert.equal(debugTileCount(box, 'horizon', 'network'), 207);
  assert.equal(debugTileCount(box, 'horizon', 'memory'), 7);
  assert.equal(debugTileCount(box, 'horizon', 'unavailable'), 0);
  assert.equal(debugTileCount('Timings: horizon 12 ms', 'overlay', 'network'), 0);
  assert.throws(
    () => debugTileCount('Horizon tiles: network 1 Horizon tiles: network 2', 'horizon', 'network'),
    /2 times/,
  );
});
