/** The comparisons of visible text (support/text.ts, STEPS.md 3.4, steps 102–105). */
import { describe, expect, test } from 'vitest';
import { compareLines, compareWithTolerance, joinParts, matchPattern } from '../support/text';

describe('step 102', () => {
  test('visible text joins its parts with one space', () => {
    expect(joinParts(['  Sunshine ', '\n 08:12–16:40 ', ''])).toBe('Sunshine 08:12–16:40');
  });
  test('times differ by at most the tolerance, around midnight too', () => {
    expect(compareWithTolerance('Sunrise 08:14', 'Sunrise 08:12', { kind: 'time', min: 2 })).toBeNull();
    expect(compareWithTolerance('Sunrise 08:15', 'Sunrise 08:12', { kind: 'time', min: 2 })).toMatch(/more than 2 min/);
    expect(compareWithTolerance('23:59', '00:01', { kind: 'time', min: 2 })).toBeNull();
    expect(compareWithTolerance('Sunset 08:12', 'Sunrise 08:12', { kind: 'time', min: 2 })).toMatch(/differs/);
  });
  test('numbers differ by at most the tolerance; a dash is no minus sign', () => {
    expect(compareWithTolerance('Altitude 12.4°', 'Altitude 12.5°', { kind: 'number', abs: 0.1 })).toBeNull();
    expect(compareWithTolerance('Altitude 12.7°', 'Altitude 12.5°', { kind: 'number', abs: 0.1 })).not.toBeNull();
    expect(compareWithTolerance('-5 m', '5 m', { kind: 'number', abs: 1 })).not.toBeNull();
    expect(compareWithTolerance('08:12–16:40', '08:12–16:41', { kind: 'number', abs: 1 })).toBeNull();
    expect(compareWithTolerance('105 m', '100 m', { kind: 'percent', pct: 5 })).toBeNull();
    expect(compareWithTolerance('106 m', '100 m', { kind: 'percent', pct: 5 })).not.toBeNull();
  });
});

describe('step 103', () => {
  test('placeholders with rules', () => {
    expect(
      matchPattern('Sunshine 08:12–16:40', 'Sunshine <start>–<end>', [
        { placeholder: 'start', value: 'any time' },
        { placeholder: 'end', value: 'any time' },
      ]),
    ).toBeNull();
    expect(
      matchPattern('Sunshine 8:12–16:40', 'Sunshine <start>–<end>', [{ placeholder: 'start', value: 'any time' }]),
    ).not.toBeNull();
    expect(
      matchPattern('Altitude 1203 m', 'Altitude <h> m', [{ placeholder: 'h', value: 'at least 1200' }]),
    ).toBeNull();
    expect(
      matchPattern('Altitude 1199 m', 'Altitude <h> m', [{ placeholder: 'h', value: 'at least 1200' }]),
    ).not.toBeNull();
    expect(matchPattern('Day 9 h 30 min', 'Day <d>', [{ placeholder: 'd', value: 'any duration' }])).toBeNull();
    expect(matchPattern('at 12:03', 'at <t>', [{ placeholder: 't', value: '12:00', tolerance: '±3 min' }])).toBeNull();
    expect(
      matchPattern('at 12:04', 'at <t>', [{ placeholder: 't', value: '12:00', tolerance: '±3 min' }]),
    ).not.toBeNull();
    expect(matchPattern('43 %', '<p> %', [{ placeholder: 'p', value: '40', tolerance: '±5 %' }])).not.toBeNull();
  });
  test('a placeholder without a row matches any text; fixed ones are replaced', () => {
    expect(matchPattern('Sunshine 1.2.3 (abc)', 'Sunshine <version> (<x>)', [], { version: '1.2.3' })).toBeNull();
    expect(matchPattern('Sunshine 1.2.4 (abc)', 'Sunshine <version> (<x>)', [], { version: '1.2.3' })).not.toBeNull();
  });
  test('a row for a placeholder that the text has not is an error', () => {
    expect(() => matchPattern('a', 'a', [{ placeholder: 'x', value: 'any text' }])).toThrow();
  });
});

describe('step 104', () => {
  test('lines in order and no others', () => {
    expect(compareLines(['Grid tiles 4', 'Horizon tiles 2'], ['Grid tiles <n>', 'Horizon tiles 2'])).toBeNull();
    expect(compareLines(['Grid tiles 4'], ['Grid tiles <n>', 'Horizon tiles 2'])).not.toBeNull();
  });
});
