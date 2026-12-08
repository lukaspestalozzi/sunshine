import { describe, expect, it } from 'vitest';
import { dayOf, instantOfWall, offsetMinutes, offsetText, parseDate, roundToStep, stepCount, STEP_SIZES, steps, wallOf } from './time';

const Z = 'Europe/Zurich';
const H = 3_600_000;

describe('selected day (DOM-17, REF-22)', () => {
  it('is 23 h, 25 h and 24 h long', () => {
    for (const [date, hours] of [['2025-03-30', 23], ['2025-10-26', 25], ['2025-12-21', 24]] as const) {
      const d = dayOf(parseDate(date), Z);
      expect((d.end - d.start) / H).toBe(hours);
    }
  });

  it('starts at local midnight', () => {
    const d = dayOf(parseDate('2025-12-21'), Z);
    expect(d.start).toBe(Date.UTC(2025, 11, 20, 23, 0));
  });

  it('starts at local midnight to the second where the offset has seconds (Monrovia, −0:44:30 until 1972)', () => {
    const zone = 'Africa/Monrovia';
    const d = dayOf(parseDate('1960-01-01'), zone);
    expect(d.start).toBe(Date.UTC(1960, 0, 1, 0, 44, 30));
    expect(d.end - d.start).toBe(24 * H);
    const w = wallOf(d.start, zone);
    expect([w.year, w.month, w.day, w.hour, w.minute, w.second]).toEqual([1960, 1, 1, 0, 0, 0]);
  });

  it('has the step counts of DOM-19 for every step size', () => {
    const table: Record<number, [number, number, number]> = {
      5: [288, 276, 300], 10: [144, 138, 150], 15: [96, 92, 100], 20: [72, 69, 75], 30: [48, 46, 50],
    };
    const days = ['2025-12-21', '2025-03-30', '2025-10-26'].map((d) => dayOf(parseDate(d), Z));
    for (const s of STEP_SIZES) {
      days.forEach((d, i) => {
        expect(stepCount(d, s)).toBe(table[s][i]);
        const st = steps(d, s);
        expect(st.length).toBe(table[s][i]);
        expect(st[st.length - 1]).toBe(d.end - s * 60_000);
      });
    }
  });
});

describe('wall clock and instants (DOM-16)', () => {
  it('moves a time in the spring-forward gap forward by the gap', () => {
    const t = instantOfWall(parseDate('2025-03-30'), 2, 30, 0, Z);
    const w = wallOf(t, Z);
    expect([w.hour, w.minute]).toEqual([3, 30]);
    expect(offsetMinutes(t, Z)).toBe(120);
  });

  it('takes the first occurrence of a repeated time', () => {
    const t = instantOfWall(parseDate('2025-10-26'), 2, 30, 0, Z);
    expect(offsetMinutes(t, Z)).toBe(120);
    expect(t).toBe(Date.UTC(2025, 9, 26, 0, 30));
  });

  it('round-trips every wall time of ordinary days (property)', () => {
    for (const zone of [Z, 'Asia/Tokyo', 'America/New_York', 'Australia/Lord_Howe', 'Asia/Kolkata']) {
      const d = parseDate('2025-07-14');
      for (let m = 0; m < 1440; m += 37) {
        const t = instantOfWall(d, Math.floor(m / 60), m % 60, 0, zone);
        const w = wallOf(t, zone);
        expect([w.year, w.month, w.day, w.hour, w.minute]).toEqual([2025, 7, 14, Math.floor(m / 60), m % 60]);
      }
    }
  });
});

describe('rounding to a step (DOM-19)', () => {
  it('rounds 03:04 UTC+2 to 03:00 on the spring-forward day with 10-min steps', () => {
    const day = dayOf(parseDate('2025-03-30'), Z);
    const t = instantOfWall(parseDate('2025-03-30'), 3, 4, 0, Z);
    const r = roundToStep(t, day, 10);
    expect(wallOf(r, Z).hour).toBe(3);
    expect(wallOf(r, Z).minute).toBe(0);
    // After 01:50 UTC+1 comes 03:00 UTC+2.
    const s = steps(day, 10);
    const i = s.findIndex((x) => wallOf(x, Z).hour === 1 && wallOf(x, Z).minute === 50);
    expect(wallOf(s[i + 1], Z).hour).toBe(3);
  });

  it('rounds halfway to the later step and after the last step to the last', () => {
    const day = dayOf(parseDate('2025-12-21'), Z);
    expect(roundToStep(day.start + 150_000, day, 5)).toBe(day.start + 300_000);
    expect(roundToStep(day.start + 149_999, day, 5)).toBe(day.start);
    expect(roundToStep(day.end - 1, day, 5)).toBe(day.end - 300_000);
  });
});

describe('offset texts (DOM-18)', () => {
  it('writes offsets', () => {
    expect(offsetText(0)).toBe('UTC');
    expect(offsetText(60)).toBe('UTC+1');
    expect(offsetText(-300)).toBe('UTC-5');
    expect(offsetText(330)).toBe('UTC+5:30');
    expect(offsetText(-570)).toBe('UTC-9:30');
  });
});
