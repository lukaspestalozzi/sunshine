import { beforeEach, expect, test, vi } from 'vitest';
import { dayOf, instantOf, timeText } from '../../src/core/time';
import { FIRST_DATE, LAST_DATE, selectClock, selectDate, selectedTime, selectNearest, selectNeighbour, selectNow } from '../../src/state/time';

const ZURICH = 'Europe/Zurich';
const WINTER = dayOf({ year: 2025, month: 12, day: 21 }, ZURICH);
const noonAnd = (minutes: number) => instantOf(WINTER.date, 720 + minutes, ZURICH);

beforeEach(() => {
  selectedTime.value = noonAnd(3);
});

test('E03-REQ-06: `Now` selects the current time to the minute', () => {
  vi.useFakeTimers({ now: Date.UTC(2026, 11, 27, 21, 38, 59, 999) });
  selectNow();
  expect(selectedTime.value).toBe(Date.UTC(2026, 11, 27, 21, 38));
  vi.useRealTimers();
});

test('E03-REQ-24: the nearest step, and never one outside the picture', () => {
  const span = { start: noonAnd(-250), end: noonAnd(280) };
  selectNearest(WINTER, span, noonAnd(202.4));
  expect(timeText(WINTER, selectedTime.value)).toBe('15:20');
  selectNearest(WINTER, span, noonAnd(-1000));
  expect(selectedTime.value).toBe(span.start);
  selectNearest(WINTER, span, noonAnd(1000));
  expect(selectedTime.value).toBe(span.end);
  // Where the picture shows the whole day, its last step is still in it.
  selectNearest(WINTER, WINTER, WINTER.end);
  expect(timeText(WINTER, selectedTime.value)).toBe('23:55');
});

test('E03-REQ-32: one step after the other to the ends of the day', () => {
  selectNeighbour(WINTER, 'later');
  expect(timeText(WINTER, selectedTime.value)).toBe('12:05');
  for (let i = 0; i < 300; i++) selectNeighbour(WINTER, 'later');
  expect(timeText(WINTER, selectedTime.value)).toBe('23:55');
  for (let i = 0; i < 300; i++) selectNeighbour(WINTER, 'earlier');
  expect(selectedTime.value).toBe(WINTER.start);
});

test('E03-REQ-26: another date keeps the wall-clock time, and the same date the minute', () => {
  selectDate(WINTER, { ...WINTER.date });
  expect(selectedTime.value).toBe(noonAnd(3));
  selectDate(WINTER, { year: 2026, month: 6, day: 21 });
  expect(selectedTime.value).toBe(Date.UTC(2026, 5, 21, 10, 3));
  for (const date of [FIRST_DATE, LAST_DATE]) {
    selectedTime.value = noonAnd(3);
    selectDate(WINTER, date);
    expect(timeText(dayOf(date, ZURICH), selectedTime.value)).toBe('12:03');
  }
});

test('E03-REQ-27, E03-REQ-30: a wall-clock time of the day, and the second 02:30 stays when it is chosen again', () => {
  selectClock(WINTER, 15 * 60 + 30);
  expect(selectedTime.value).toBe(noonAnd(210));
  const autumn = dayOf({ year: 2026, month: 10, day: 25 }, ZURICH);
  const second = Date.UTC(2026, 9, 25, 1, 30);
  selectedTime.value = second;
  selectClock(autumn, 150);
  expect(selectedTime.value).toBe(second);
  selectClock(autumn, 151);
  expect(selectedTime.value).toBe(Date.UTC(2026, 9, 25, 0, 31));
});
