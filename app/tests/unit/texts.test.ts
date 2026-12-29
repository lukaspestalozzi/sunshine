import { expect, test } from 'vitest';
import { texts } from '../../src/ui/texts';

test('E05-REQ-13, FIND-4: distances', () => {
  const metres = [0, 4, 5, 174, 994.9, 995, 1049, 9949, 9950, 15_499, 15_500, 16_627_600];
  expect(metres.map(texts.distance)).toEqual([
    '0 m', '0 m', '10 m', '170 m', '990 m', '1.0 km', '1.0 km', '9.9 km', '10 km', '15 km', '16 km', '16628 km',
  ]);
});
