import assert from 'node:assert/strict';
import { test } from 'node:test';
import { choiceOptionTestId, isoInstant } from './context.ts';

test('an instant of a readable state is ISO 8601 in UTC with seconds', () => {
  assert.equal(isoInstant(Date.UTC(2025, 11, 21, 11, 0, 0)), '2025-12-21T11:00:00Z');
  assert.equal(isoInstant(Date.UTC(2025, 2, 30, 0, 59, 59)), '2025-03-30T00:59:59Z');
  assert.equal(isoInstant(Date.UTC(2025, 11, 21, 11, 0, 0) + 999), '2025-12-21T11:00:00Z');
  assert.equal(isoInstant(0), '1970-01-01T00:00:00Z');
  assert.equal(isoInstant(-1), '1969-12-31T23:59:59Z');
});

test('the test id of a choice option, as 10.1 writes it', () => {
  assert.equal(choiceOptionTestId('Degrees, minutes, seconds'), 'choice-option-degrees-minutes-seconds');
  assert.equal(choiceOptionTestId('512 MiB'), 'choice-option-512-mib');
  assert.equal(choiceOptionTestId('Swiss grid LV95'), 'choice-option-swiss-grid-lv95');
  assert.equal(choiceOptionTestId('Decimal'), 'choice-option-decimal');
  assert.equal(choiceOptionTestId('30 days'), 'choice-option-30-days');
  assert.equal(choiceOptionTestId(' (My location) '), 'choice-option-my-location');
  assert.equal(choiceOptionTestId('Sun & shade'), 'choice-option-sun-shade');
});
