import { describe, expect, test } from 'vitest';
import {
  addDays, changesOffset, clockMinutes, dateText, type Day, dayAt, dayOf, durationText, hoursOf, instantOf, knownZone, nearestStep,
  neighbourStep, offsetIn, offsetText, stepCount, timeText, weekdayOf,
} from '../../src/core/time';

const HOUR = 3_600_000;
const STEP = HOUR / 12;
const ZURICH = 'Europe/Zurich';
const at = (year: number, month: number, day: number) => ({ year, month, day });
const hours = ({ start, end }: Day) => (end - start) / HOUR;
const labels = (day: Day) => hoursOf(day).map(({ hour }) => hour);
const from = (first: number, last: number) => Array.from({ length: last - first + 1 }, (_, i) => first + i);

describe('E03-REQ-30, CLOCK-3: the day between two midnights', () => {
  test('an ordinary day', () => {
    const day = dayOf(at(2025, 12, 21), ZURICH);
    expect(day.start).toBe(Date.UTC(2025, 11, 20, 23));
    expect(hours(day)).toBe(24);
    expect(day.change).toBeNull();
    expect(labels(day)).toEqual(from(0, 23));
  });

  test('29 March 2026 has 23 hours, and no hour 2', () => {
    const day = dayOf(at(2026, 3, 29), ZURICH);
    expect(hours(day)).toBe(23);
    expect(day.change).toEqual({ at: Date.UTC(2026, 2, 29, 1), offset: 2 * HOUR });
    expect(labels(day)).toEqual([0, 1, ...from(3, 23)]);
    // The labels stand at the real instants, each an hour after the last.
    expect(hoursOf(day).map(({ instant }) => (instant - day.start) / HOUR)).toEqual(from(0, 22));
  });

  test('25 October 2026 has 25 hours, and the hour 2 twice', () => {
    const day = dayOf(at(2026, 10, 25), ZURICH);
    expect(hours(day)).toBe(25);
    expect(labels(day)).toEqual([0, 1, 2, ...from(2, 23)]);
    expect(hoursOf(day).map(({ instant }) => (instant - day.start) / HOUR)).toEqual(from(0, 24));
  });

  test('where midnight is skipped, the day begins after the gap', () => {
    // On 4 November 2018 the clocks of São Paulo went from 00:00 to 01:00.
    const day = dayOf(at(2018, 11, 4), 'America/Sao_Paulo');
    expect(timeText(day, day.start)).toBe('01:00');
    expect(hours(day)).toBe(23);
    expect(hours(dayOf(at(2018, 11, 3), 'America/Sao_Paulo'))).toBe(24);
    expect(dayAt(day.start, day.zone).date).toEqual(at(2018, 11, 4));
    expect(dayAt(day.start - 1, day.zone).date).toEqual(at(2018, 11, 3));
  });

  test('where the clocks go back at midnight, the last hour comes twice and stays in its day', () => {
    // On 18 February 2018 at 00:00 the clocks of São Paulo went back to 23:00 of the 17th.
    const day = dayOf(at(2018, 2, 17), 'America/Sao_Paulo');
    expect(hours(day)).toBe(25);
    expect(labels(day).slice(-3)).toEqual([22, 23, 23]);
    expect(dayAt(day.end - 1, day.zone).date).toEqual(at(2018, 2, 17));
    expect(dayAt(day.end, day.zone).date).toEqual(at(2018, 2, 18));
  });

  test('INFO-4: the offset changes on the day of the change, and not on one that ends or begins with it', () => {
    const changes = (month: number, day: number, zone: string) => changesOffset(dayOf(at(2026, month, day), zone));
    expect([28, 29, 30].map((day) => changes(3, day, ZURICH))).toEqual([false, true, false]);
    // In Cairo the clocks skip the first hour of 24 April.
    expect([23, 24, 25].map((day) => changes(4, day, 'Africa/Cairo'))).toEqual([false, false, false]);
  });

  test('a change of half an hour, and a zone with an odd offset', () => {
    const lordHowe = dayOf(at(2026, 4, 5), 'Australia/Lord_Howe');
    expect(hours(lordHowe)).toBe(24.5);
    expect(labels(lordHowe)).toEqual(from(0, 23));
    const nepal = dayOf(at(2026, 4, 5), 'Asia/Kathmandu');
    expect(offsetText(nepal.offset)).toBe('UTC+5:45');
    expect(labels(nepal)).toEqual(from(0, 23));
    expect((hoursOf(nepal)[1]?.instant ?? 0) - nepal.start).toBe(HOUR);
  });

  test('every instant of two years belongs to the day that holds it', () => {
    for (const zone of [ZURICH, 'America/New_York', 'Pacific/Apia', 'UTC']) {
      let day = dayAt(Date.UTC(2025, 0, 1), zone);
      for (let i = 0; i < 730; i++) {
        const next = dayOf(addDays(day.date, 1), zone);
        expect(next.start).toBe(day.end);
        for (const instant of [next.start, (next.start + next.end) / 2, next.end - 1]) {
          expect(dayAt(instant, zone).date).toEqual(next.date);
        }
        day = next;
      }
    }
  });
});

describe('E03-REQ-30, CLOCK-2: a wall-clock time and its instant', () => {
  const minutes = 2 * 60 + 30;

  test('02:30 on 29 March 2026 moves on by the gap', () => {
    const day = dayOf(at(2026, 3, 29), ZURICH);
    const instant = instantOf(day.date, minutes, ZURICH);
    expect(timeText(day, instant)).toBe('03:30');
    expect(offsetText(offsetIn(day, instant))).toBe('UTC+2');
  });

  test('02:30 on 25 October 2026 is the first one', () => {
    const day = dayOf(at(2026, 10, 25), ZURICH);
    const instant = instantOf(day.date, minutes, ZURICH);
    expect(instant).toBe(Date.UTC(2026, 9, 25, 0, 30));
    expect(offsetText(offsetIn(day, instant))).toBe('UTC+2');
    // The second one shows the same time an hour later.
    expect(clockMinutes(day, instant + HOUR)).toBe(minutes);
    expect(offsetText(offsetIn(day, instant + HOUR))).toBe('UTC+1');
  });

  test('every other time of a day comes back', () => {
    for (const date of [at(2026, 3, 29), at(2026, 10, 25), at(2026, 7, 1)]) {
      const day = dayOf(date, ZURICH);
      for (let minute = 0; minute < 1440; minute++) {
        if (date.month === 3 && Math.floor(minute / 60) === 2) continue;
        const instant = instantOf(date, minute, ZURICH);
        expect(clockMinutes(day, instant)).toBe(minute);
        expect(instant >= day.start && instant < day.end).toBe(true);
      }
    }
  });
});

describe('CLOCK-1: a time zone that the clocks here know', () => {
  test('the first name that is known, and UTC when none is', () => {
    expect(knownZone(ZURICH, 'Asia/Tokyo')).toBe(ZURICH);
    // What a browser says when the system has no zone.
    expect(knownZone('Etc/Unknown', 'Asia/Tokyo')).toBe('Asia/Tokyo');
    expect(knownZone('Etc/Unknown', 'Etc/Unknown')).toBe('UTC');
    expect(hours(dayOf(at(2025, 12, 21), knownZone('Etc/Unknown')))).toBe(24);
  });
});

describe('INFO-5, CLOCK-4: the steps of a day', () => {
  test.each([[at(2025, 12, 21), 288], [at(2026, 3, 29), 276], [at(2026, 10, 25), 300]])('%o has %i', (date, count) => {
    const day = dayOf(date, ZURICH);
    expect(stepCount(day, STEP)).toBe(count);
    expect(neighbourStep(day, day.start, STEP, 'earlier')).toBe(day.start);
    expect(neighbourStep(day, day.end - STEP, STEP, 'later')).toBe(day.end - STEP);
    expect(nearestStep(day, day.end + HOUR, STEP)).toBe(day.end - STEP);
    expect(nearestStep(day, day.start - HOUR, STEP)).toBe(day.start);
  });

  test('between two steps, a neighbour is the step on that side', () => {
    const day = dayOf(at(2025, 12, 21), ZURICH);
    const between = day.start + 12 * HOUR + 3 * 60_000;
    expect(timeText(day, neighbourStep(day, between, STEP, 'later'))).toBe('12:05');
    expect(timeText(day, neighbourStep(day, between, STEP, 'earlier'))).toBe('12:00');
    expect(timeText(day, nearestStep(day, between, STEP))).toBe('12:05');
  });

  test('after the last step, later stays where it is', () => {
    const day = dayOf(at(2025, 12, 21), ZURICH);
    const late = day.end - 2 * 60_000;
    expect(timeText(day, late)).toBe('23:58');
    expect(neighbourStep(day, late, STEP, 'later')).toBe(late);
    expect(timeText(day, neighbourStep(day, late, STEP, 'earlier'))).toBe('23:55');
  });

  test('over a clock change the steps follow the real time', () => {
    const day = dayOf(at(2026, 3, 29), ZURICH);
    const last = instantOf(day.date, 115, ZURICH);
    expect(timeText(day, last)).toBe('01:55');
    expect(timeText(day, neighbourStep(day, last, STEP, 'later'))).toBe('03:00');
  });
});

describe('INFO-4, INFO-7, INFO-9: the texts', () => {
  test('a date has its year when that is not the current one', () => {
    expect(dateText(at(2026, 12, 27), 2026)).toBe('Sun 27 Dec');
    expect(dateText(at(2026, 12, 27), 2027)).toBe('Sun 27 Dec 2026');
    expect(dateText(at(2100, 12, 31), 2026)).toBe('Fri 31 Dec 2100');
    expect(dateText(at(2000, 1, 1), 2026)).toBe('Sat 1 Jan 2000');
    expect(weekdayOf(at(2028, 2, 29))).toBe(1);
  });

  test('a time is rounded to the minute, and says its offset where the selected time has another', () => {
    const day = dayOf(at(2026, 3, 29), ZURICH);
    const [before, after] = [day.start + HOUR, day.start + 12 * HOUR];
    expect(timeText(day, after + 29_999)).toBe('13:00');
    expect(timeText(day, after + 30_000)).toBe('13:01');
    expect(timeText(day, after, before)).toBe('13:00 UTC+2');
    expect(timeText(day, before, after)).toBe('01:00 UTC+1');
    expect(timeText(day, before, before)).toBe('01:00');
    // A period that runs to the end of the day.
    expect(timeText(day, day.end, after)).toBe('00:00');
  });

  test('offsets and durations', () => {
    expect([0, 1, -3.5, 5.75, 14].map((offset) => offsetText(offset * HOUR))).toEqual([
      'UTC', 'UTC+1', 'UTC-3:30', 'UTC+5:45', 'UTC+14',
    ]);
    expect([0, 29_999, 59.5 * 60_000, 8 * HOUR + 26 * 60_000, 24 * HOUR].map(durationText)).toEqual([
      '0 h 0 min', '0 h 0 min', '1 h 0 min', '8 h 26 min', '24 h 0 min',
    ]);
  });
});
