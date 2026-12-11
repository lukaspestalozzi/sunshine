/**
 * Self-tests of the case engine (SPEC 9.3 point 3, TEST-4): the time parser, the comparison
 * rules, the case validation, the tile source, the network guard, and self-test 1 of 9.3 in the
 * engine's form (a wrong value for a real case fails it, the right value passes).
 *
 * Run with `npm run test:harness` in `web/`.
 */
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import dns from 'node:dns';
import fc from 'fast-check';
import { parse as parseToml } from 'smol-toml';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import type { AdapterRegistry, KindAdapter } from './engine/adapter';
import { findCaseFolders, loadCase, runsOn, validateCase, type CaseFolder, type LoadedCase } from './engine/case-file';
import { compareField, variants } from './engine/compare';
import { KIND_NAMES, KINDS, type KindName } from './engine/kinds';
import { installNetworkGuard } from './engine/network-guard';
import { caseEntry } from './engine/report';
import { noteNetworkAttempt, runCase, type RunOptions } from './engine/run-case';
import { createCaseTiles, readManifest, sampleTilePixels, type Manifest } from './engine/tiles';
import { dayWindow, parseCaseTime, roundToNearestMinute } from './engine/times';
import { adapters as realAdapters } from './kinds';

const specDir = fileURLToPath(new URL('../../../spec/', import.meta.url));
const manifest = readManifest(join(specDir, 'testdata'));
const MIN = 60_000;
const HOUR = 60 * MIN;
const utc = (y: number, mo: number, d: number, h = 0, mi = 0, s = 0): number => Date.UTC(y, mo - 1, d, h, mi, s);

// --- times (README 2.3) --------------------------------------------------------------------------

describe('time parser', () => {
  test('reads times with and without offsets', () => {
    expect(parseCaseTime('12:00 UTC+1', '2025-12-21', 'Europe/Zurich')).toBe(utc(2025, 12, 21, 11));
    expect(parseCaseTime('15:20:40 UTC+1', '2025-12-21', 'Europe/Zurich')).toBe(utc(2025, 12, 21, 14, 20, 40));
    expect(parseCaseTime('10:09', '2025-12-21', 'Europe/Zurich')).toBe(utc(2025, 12, 21, 9, 9));
    expect(parseCaseTime('19:00 UTC+9', '2025-06-21', 'Asia/Tokyo')).toBe(utc(2025, 6, 21, 10));
    expect(parseCaseTime('05:30 UTC+5:30', '2025-01-01', 'Asia/Kolkata')).toBe(utc(2025, 1, 1));
    expect(parseCaseTime('12:00 UTC-3:30', '2025-01-15', 'America/St_Johns')).toBe(utc(2025, 1, 15, 15, 30));
    expect(parseCaseTime('12:00 UTC', '2025-01-15', 'Europe/London')).toBe(utc(2025, 1, 15, 12));
  });

  test('a time that does not exist, a wrong offset or a double time without offset is malformed', () => {
    const bad = (t: string, date: string, zone: string): void => {
      expect(() => parseCaseTime(t, date, zone), `${t} ${date} ${zone}`).toThrow(/malformed|not|does|twice|offset/);
    };
    bad('02:30', '2025-03-30', 'Europe/Zurich'); // spring-forward gap
    bad('02:30 UTC+1', '2025-03-30', 'Europe/Zurich');
    bad('02:30 UTC+2', '2025-03-30', 'Europe/Zurich');
    bad('02:30', '2025-10-26', 'Europe/Zurich'); // occurs twice
    bad('12:00 UTC+2', '2025-12-21', 'Europe/Zurich'); // Zurich has UTC+1 in December
    bad('05:30 UTC+5', '2025-01-01', 'Asia/Kolkata');
    expect(parseCaseTime('02:30 UTC+2', '2025-10-26', 'Europe/Zurich')).toBe(utc(2025, 10, 26, 0, 30));
    expect(parseCaseTime('02:30 UTC+1', '2025-10-26', 'Europe/Zurich')).toBe(utc(2025, 10, 26, 1, 30));
  });

  test('refuses what README 2.3 and DOM-18 do not write', () => {
    for (const t of [
      '7:12',
      '07:12 UTC+02',
      '07:12 UTC+0',
      '07:12 UTC-0:00',
      '07:12 UTC+1:5',
      '07:12 GMT+1',
      '25:00',
      '24:01',
      '07:60',
      '07:12:60',
      '07:12  UTC+1',
      ' 07:12',
    ]) {
      expect(() => parseCaseTime(t, '2025-01-15', 'Europe/Zurich'), t).toThrow();
    }
    expect(() => parseCaseTime('12:00', '2025-02-29', 'Europe/Zurich')).toThrow(/does not exist/);
    expect(() => parseCaseTime('12:00', '2025-13-01', 'Europe/Zurich')).toThrow();
    expect(() => parseCaseTime('12:00', '2025-1-01', 'Europe/Zurich')).toThrow();
    expect(() => parseCaseTime('12:00', '2025-01-01', '+01:00')).toThrow(/IANA/);
    expect(() => parseCaseTime('12:00', '2025-01-01', 'Mars/Olympus_Mons')).toThrow();
  });

  test('24:00 is the next midnight, as DOM-17 resolves it', () => {
    expect(parseCaseTime('24:00', '2025-12-21', 'Europe/Zurich')).toBe(utc(2025, 12, 21, 23));
    expect(parseCaseTime('24:00 UTC+1', '2025-12-21', 'Europe/Zurich')).toBe(utc(2025, 12, 21, 23));
    // Santiago skips 00:00 on 2025-09-07: the day before ends when the clocks jump (DOM-16).
    expect(parseCaseTime('24:00', '2025-09-06', 'America/Santiago')).toBe(utc(2025, 9, 7, 4));
    expect(() => parseCaseTime('00:00', '2025-09-07', 'America/Santiago')).toThrow(/does not exist/);
  });

  test('the length of the day on transition days (DOM-17)', () => {
    const hours = (date: string, zone: string): number => {
      const d = dayWindow(date, zone);
      return (d.end - d.start) / HOUR;
    };
    expect(hours('2025-03-30', 'Europe/Zurich')).toBe(23);
    expect(hours('2025-10-26', 'Europe/Zurich')).toBe(25);
    expect(hours('2025-12-21', 'Europe/Zurich')).toBe(24);
    expect(hours('2025-03-09', 'America/New_York')).toBe(23);
    expect(hours('2025-11-02', 'America/New_York')).toBe(25);
    expect(hours('2025-10-05', 'Australia/Lord_Howe')).toBe(23.5);
    expect(hours('2025-04-06', 'Australia/Lord_Howe')).toBe(24.5);
    expect(hours('2025-03-09', 'Asia/Kolkata')).toBe(24);
    expect(hours('2025-09-06', 'America/Santiago')).toBe(24);
    expect(hours('2025-09-07', 'America/Santiago')).toBe(23);
  });

  test("does not depend on the machine's own time zone", () => {
    const saved = process.env['TZ'];
    const run = (): number[] => [
      parseCaseTime('02:30 UTC+1', '2025-10-26', 'Europe/Zurich'),
      parseCaseTime('02:45', '2025-04-06', 'Australia/Lord_Howe'),
      parseCaseTime('12:00', '2025-07-01', 'America/New_York'),
      dayWindow('2025-10-05', 'Australia/Lord_Howe').end,
    ];
    try {
      process.env['TZ'] = 'UTC';
      const a = run();
      process.env['TZ'] = 'Pacific/Chatham';
      expect(run()).toEqual(a);
      process.env['TZ'] = 'America/St_Johns';
      expect(run()).toEqual(a);
    } finally {
      if (saved === undefined) delete process.env['TZ'];
      else process.env['TZ'] = saved;
    }
  });

  /**
   * Known transitions of 2025, written down from the zones' rules (not computed): the wall-clock
   * minute `at` at which the clocks change, in the offset before, and the offsets in minutes.
   */
  const TRANSITIONS = [
    { zone: 'Europe/Zurich', date: '2025-03-30', at: 120, before: 60, after: 120 },
    { zone: 'Europe/Zurich', date: '2025-10-26', at: 180, before: 120, after: 60 },
    { zone: 'America/New_York', date: '2025-03-09', at: 120, before: -300, after: -240 },
    { zone: 'America/New_York', date: '2025-11-02', at: 120, before: -240, after: -300 },
    { zone: 'Australia/Lord_Howe', date: '2025-10-05', at: 120, before: 630, after: 660 },
    { zone: 'Australia/Lord_Howe', date: '2025-04-06', at: 120, before: 660, after: 630 },
    { zone: 'America/St_Johns', date: '2025-03-09', at: 120, before: -210, after: -150 },
    { zone: 'America/St_Johns', date: '2025-11-02', at: 120, before: -150, after: -210 },
    { zone: 'Asia/Kolkata', date: '2025-03-30', at: 0, before: 330, after: 330 },
  ] as const;
  const dom18 = (minutes: number): string => {
    if (minutes === 0) return 'UTC';
    const a = Math.abs(minutes);
    return `UTC${minutes < 0 ? '-' : '+'}${Math.floor(a / 60)}${a % 60 === 0 ? '' : `:${String(a % 60).padStart(2, '0')}`}`;
  };
  const hhmm = (m: number): string =>
    `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

  test('property: every minute of a transition day reads as the zone rules say', () => {
    fc.assert(
      fc.property(fc.constantFrom(...TRANSITIONS), fc.integer({ min: 0, max: 24 * 60 - 1 }), (tr, m) => {
        const [y, mo, d] = tr.date.split('-').map(Number) as [number, number, number];
        const instant = (offset: number): number => utc(y, mo, d) + (m - offset) * MIN;
        const shift = tr.after - tr.before;
        const inGap = shift > 0 && m >= tr.at && m < tr.at + shift;
        const inOverlap = shift < 0 && m >= tr.at + shift && m < tr.at;
        const offsets = inGap ? [] : inOverlap ? [tr.before, tr.after] : [m < tr.at ? tr.before : tr.after];
        const text = hhmm(m);
        if (offsets.length === 1) {
          expect(parseCaseTime(text, tr.date, tr.zone)).toBe(instant(offsets[0] as number));
        } else {
          expect(() => parseCaseTime(text, tr.date, tr.zone)).toThrow();
        }
        // With an offset: valid exactly for the offsets in effect at that wall time.
        for (const o of [tr.before, tr.after, tr.before + 30, tr.after - 60]) {
          const withOffset = `${text} ${dom18(o)}`;
          if (o !== 0 && (offsets as number[]).includes(o))
            expect(parseCaseTime(withOffset, tr.date, tr.zone)).toBe(instant(o));
          else expect(() => parseCaseTime(withOffset, tr.date, tr.zone)).toThrow();
        }
      }),
      { numRuns: 2000 },
    );
  });

  test('property: any instant written with its offset reads back as itself', () => {
    const zones = [
      'Europe/Zurich',
      'America/New_York',
      'Australia/Lord_Howe',
      'Asia/Kolkata',
      'America/St_Johns',
      'America/Santiago',
      'Pacific/Kiritimati',
      'Pacific/Pago_Pago',
    ];
    fc.assert(
      fc.property(
        fc.constantFrom(...zones),
        fc.integer({ min: utc(2000, 1, 1) / 1000, max: utc(2040, 1, 1) / 1000 }),
        (zone, seconds) => {
          const t = seconds * 1000;
          const parts = Object.fromEntries(
            new Intl.DateTimeFormat('en-US', {
              timeZone: zone,
              hourCycle: 'h23',
              year: 'numeric',
              month: '2-digit',
              day: '2-digit',
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
              timeZoneName: 'longOffset',
            })
              .formatToParts(t)
              .map((p) => [p.type, p.value]),
          );
          const off = /GMT(?:([+-])(\d{2}):(\d{2}))?/.exec(parts['timeZoneName'] ?? '') as RegExpExecArray;
          const minutes = off[1] === undefined ? 0 : (off[1] === '-' ? -1 : 1) * (Number(off[2]) * 60 + Number(off[3]));
          const text = `${parts['hour']}:${parts['minute']}:${parts['second']} ${dom18(minutes)}`;
          expect(parseCaseTime(text, `${parts['year']}-${parts['month']}-${parts['day']}`, zone)).toBe(t);
        },
      ),
      { numRuns: 2000 },
    );
  });

  test('nearest minute of DOM-33: 30 s and more round up', () => {
    const z = 'Europe/Oslo';
    expect(roundToNearestMinute(z, utc(2025, 5, 16, 22, 0, 29) + 999)).toBe(utc(2025, 5, 16, 22, 0));
    expect(roundToNearestMinute(z, utc(2025, 5, 16, 22, 0, 30))).toBe(utc(2025, 5, 16, 22, 1));
  });
});

// --- validation (README 1, 2.7, 2.8) -------------------------------------------------------------

const SETS = new Set(['T-A', 'T-B']);
function caseOf(toml: string): LoadedCase {
  return validateCase(parseToml(toml), { name: 'test', source: 'test' }, SETS);
}
const head = (kind: string, dem = '[]'): string =>
  `ref = ""\ndescription = "x"\nrules = []\nkind = "${kind}"\ndem = ${dem}\n`;
const SUN_POSITION = `${head('sun-position')}
[input]
lat = 46.6863
lon = 7.8632
date = "2025-12-21"
time = "12:00 UTC+1"
zone = "Europe/Zurich"
`;

describe('case validation', () => {
  test('every case in spec/cases loads and validates', () => {
    const folders = findCaseFolders(specDir).filter((f) => f.source.startsWith('spec/cases/'));
    expect(folders.length).toBeGreaterThan(90);
    for (const f of folders) expect(() => loadCase(f, manifest.sets), f.name).not.toThrow();
  });

  test('a well-formed case loads', () => {
    const c = caseOf(`${SUN_POSITION}[expected]\nazimuth_deg = 173.5\n[tolerance]\nazimuth_deg = 0.2\n`);
    expect(c.kind).toBe('sun-position');
    expect(c.tolerance).toEqual({ azimuth_deg: 0.2 });
  });

  test.each([
    ['an unknown kind', `${head('moon-position')}[input]\n[expected]\nx = 1\n[tolerance]\n`, /unknown kind/],
    ['an unknown input field', `${SUN_POSITION}height_m = 3\n[expected]\nazimuth_deg = 1\n[tolerance]\n`, /height_m/],
    ['an unknown expected field', `${SUN_POSITION}[expected]\nazimuth = 1\n[tolerance]\n`, /azimuth/],
    ['an inherited name as a field', `${SUN_POSITION}[expected]\nconstructor = 1\n[tolerance]\n`, /constructor/],
    ['an unknown tolerance', `${SUN_POSITION}[expected]\nazimuth_deg = 1\n[tolerance]\nazimuth_dg = 1\n`, /azimuth_dg/],
    [
      'two forms of one tolerance',
      `${SUN_POSITION}[expected]\nazimuth_deg = 1\n[tolerance]\nazimuth_deg = 1\nazimuth_deg_percent = 1\n`,
      /more than one form/,
    ],
    [
      'a negative tolerance',
      `${SUN_POSITION}[expected]\nazimuth_deg = 1\n[tolerance]\nazimuth_deg = -1\n`,
      /at least 0/,
    ],
    ['an empty [expected]', `${SUN_POSITION}[expected]\n[tolerance]\n`, /empty/],
    ['no [tolerance]', `${SUN_POSITION}[expected]\nazimuth_deg = 1\n`, /tolerance/],
    ['an unknown top-level field', `${SUN_POSITION}[expected]\nazimuth_deg = 1\n[tolerance]\n[extra]\n`, /extra/],
    [
      'a wrong type',
      SUN_POSITION.replace('lat = 46.6863', 'lat = "46.6863"') + '[expected]\nazimuth_deg = 1\n[tolerance]\n',
      /lat/,
    ],
    [
      'a time that does not exist',
      SUN_POSITION.replace('12:00 UTC+1', '12:00 UTC+2') + '[expected]\nazimuth_deg = 1\n[tolerance]\n',
      /offset/,
    ],
    [
      'an unknown tile set',
      `${head('sun-periods', '["T-X"]')}[input]\nlat = 1\nlon = 1\ndate = "2025-01-01"\nzone = "UTC"\n[expected]\nperiods = []\n[tolerance]\n`,
      /T-X/,
    ],
    [
      'a profile and tiles',
      `${head('sun-periods', '["T-A"]')}[input]\nlat = 1\nlon = 1\ndate = "2025-01-01"\nzone = "UTC"\nhorizon_deg = 1\n[expected]\nperiods = []\n[tolerance]\n`,
      /dem = \[\]/,
    ],
    [
      'no data for sun periods',
      `${head('sun-periods')}[input]\nlat = 1\nlon = 1\ndate = "2025-01-01"\nzone = "UTC"\n[expected]\nperiods = []\n[tolerance]\n`,
      /horizon_deg or tile sets/,
    ],
    [
      'one value per point',
      `${head('height-bound')}[input]\npoints = [[1, 2], [3, 4]]\n[expected]\nheight_bound_m = [1.0]\n[tolerance]\n`,
      /one value per element/,
    ],
    [
      'a sector with two heights',
      `${head('horizon')}[input]\nlat = 1\nlon = 1\nazimuth_deg = 90.0\n[input.terrain]\nground_m = 1\nsectors = [{ from_m = 1, to_m = 2, azimuth_from_deg = 1, azimuth_to_deg = 2, height_m = 1, above_eye_m = 1 }]\n[expected]\nangle_deg = 1\n[tolerance]\n`,
      /exactly one/,
    ],
    [
      'periods out of order',
      `${head('sun-periods')}[input]\nlat = 1\nlon = 1\ndate = "2025-01-01"\nzone = "UTC"\nhorizon_deg = 1\n[expected]\nperiods = [["12:00", "11:00"]]\n[tolerance]\n`,
      /periods/,
    ],
    [
      'a list of the wrong length',
      `${head('terrarium-decode')}[input]\nrgb = ["#800000", "#800000"]\n[expected]\nheights_m = [0.0]\n[tolerance]\n`,
      /one value per entry/,
    ],
  ])('%s fails the case', (_, toml, message) => {
    expect(() => caseOf(toml)).toThrow(message);
  });

  test('the table is frozen and every kind has an adapter', () => {
    expect(Object.isFrozen(KINDS)).toBe(true);
    expect(Object.isFrozen(KINDS['sun-position'].expected)).toBe(true);
    expect(() => {
      (KINDS['sun-position'].expected as Record<string, string>)['new_field'] = 'number';
    }).toThrow();
    expect(Object.keys(realAdapters).sort()).toEqual([...KIND_NAMES].sort());
  });

  test("platforms: absent means all three; a case for other platforms is not the web's", () => {
    const dir = mkdtempSync(join(tmpdir(), 'cases-'));
    try {
      const folder = (name: string, platforms: string): CaseFolder => {
        mkdirSync(join(dir, name));
        writeFileSync(join(dir, name, 'case.toml'), `${platforms}\n`);
        return { name, source: name, dir: join(dir, name) };
      };
      expect(runsOn(folder('all', ''), 'web')).toBe(true);
      expect(runsOn(folder('apps', 'platforms = ["android", "ios"]'), 'web')).toBe(false);
      expect(runsOn(folder('web', 'platforms = ["web"]'), 'web')).toBe(true);
      expect(runsOn(folder('broken', 'platforms = ['), 'web')).toBe(true); // runs, and fails
      expect(runsOn(folder('none', 'platforms = []'), 'web')).toBe(true); // runs, and fails
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

// --- comparison (README 2.7, section 3) -----------------------------------------------------------

/** Compares one field of a case written in TOML with one computed value. */
function passes(toml: string, field: string, value: unknown): boolean {
  const c = caseOf(toml);
  return compareField(c, field, { [field]: value }).passed;
}

describe('comparison', () => {
  const sp = (expected: string, tolerance: string): string =>
    `${SUN_POSITION}[expected]\n${expected}\n[tolerance]\n${tolerance}\n`;

  test('number within an absolute tolerance, with the 1e-9 float allowance', () => {
    const t = sp('elevation_deg = 19.7', 'elevation_deg = 0.1');
    expect(passes(t, 'elevation_deg', 19.8)).toBe(true);
    expect(passes(t, 'elevation_deg', 19.6)).toBe(true);
    expect(passes(t, 'elevation_deg', 19.8 + 1e-6)).toBe(false);
    expect(passes(t, 'elevation_deg', 19.6 - 1e-6)).toBe(false);
    expect(passes(t, 'elevation_deg', Number.NaN)).toBe(false);
    const exact = sp('elevation_deg = 101.7', '');
    expect(passes(exact, 'elevation_deg', 100 + 1.7)).toBe(true);
    expect(passes(exact, 'elevation_deg', 101.7 + 5e-10)).toBe(true);
    expect(passes(exact, 'elevation_deg', 101.7 + 2e-9)).toBe(false);
  });

  test('property: an absolute tolerance passes inside and fails outside', () => {
    fc.assert(
      fc.property(
        fc.double({ min: -1000, max: 1000, noNaN: true }),
        fc.double({ min: 0, max: 10, noNaN: true }),
        fc.double({ min: -1, max: 1, noNaN: true }),
        (e, t, f) => {
          const toml = sp(`elevation_deg = ${e.toPrecision(17)}`, `elevation_deg = ${t.toPrecision(17)}`);
          const ev = Number(e.toPrecision(17));
          const tv = Number(t.toPrecision(17));
          expect(passes(toml, 'elevation_deg', ev + f * tv * 0.999)).toBe(true);
          expect(passes(toml, 'elevation_deg', ev + (f < 0 ? -1 : 1) * (tv + 1e-6))).toBe(false);
        },
      ),
      { numRuns: 300 },
    );
  });

  test('_below and _above', () => {
    const t = `${head('horizon')}[input]\nlat = 1\nlon = 1\nazimuth_deg = 90.0\n[input.terrain]\nground_m = 1\n[expected]\nlower_deg = 6.0\n[tolerance]\nlower_deg_below = 0.5\nlower_deg_above = 1.0\n`;
    expect(passes(t, 'lower_deg', 5.5)).toBe(true);
    expect(passes(t, 'lower_deg', 5.4999)).toBe(false);
    expect(passes(t, 'lower_deg', 7.0)).toBe(true);
    expect(passes(t, 'lower_deg', 7.0001)).toBe(false);
  });

  test('_percent', () => {
    const t = `${head('map-scale')}[input]\nlat = 1\nlon = 1\nzoom = 12.0\nwidth_pt = 400\nheight_pt = 850\n[expected]\nwidth_km = 5.25\n[tolerance]\nwidth_km_percent = 1.0\n`;
    expect(passes(t, 'width_km', 5.3025)).toBe(true);
    expect(passes(t, 'width_km', 5.1975)).toBe(true);
    expect(passes(t, 'width_km', 5.3026)).toBe(false);
    expect(passes(t, 'width_km', 5.1974)).toBe(false);
  });

  test('azimuth around the circle, in [0, 360)', () => {
    const t = sp('azimuth_deg = 359.9', 'azimuth_deg = 0.2');
    expect(passes(t, 'azimuth_deg', 0.1)).toBe(true);
    expect(passes(t, 'azimuth_deg', 0.1001)).toBe(false);
    expect(passes(t, 'azimuth_deg', 359.7)).toBe(true);
    expect(passes(t, 'azimuth_deg', 359.6999)).toBe(false);
    expect(passes(t, 'azimuth_deg', -0.05)).toBe(false); // outside [0, 360)
    expect(passes(t, 'azimuth_deg', 360)).toBe(false);
  });

  test('booleans, strings and integers exactly', () => {
    expect(passes(sp('above_horizon = true', ''), 'above_horizon', true)).toBe(true);
    expect(passes(sp('above_horizon = true', ''), 'above_horizon', 'true')).toBe(false);
    const text = `${head('coordinate-text')}[input]\nlat = 1\nlon = 1\nformat = "Swiss grid LV95"\n[expected]\ntext = "2'632'479, 1'170'652"\n[tolerance]\n`;
    expect(passes(text, 'text', "2'632'479, 1'170'652")).toBe(true);
    expect(passes(text, 'text', '2’632’479, 1’170’652')).toBe(false);
    const steps = `${head('day-steps')}[input]\ndate = "2025-10-26"\nzone = "Europe/Zurich"\nstep_minutes = [5, 10]\n[expected]\nstep_counts = [300, 150]\nday_length_hours = 25\n[tolerance]\n`;
    expect(passes(steps, 'step_counts', [300, 150])).toBe(true);
    expect(passes(steps, 'step_counts', [300, 150.0000001])).toBe(false);
    expect(passes(steps, 'step_counts', [150, 300])).toBe(false);
    expect(passes(steps, 'step_counts', [300])).toBe(false);
  });

  const events = (expected: string, tolerance = 'event_minutes = 2'): string =>
    `${head('sun-events')}[input]\nlat = 69.6492\nlon = 18.9553\ndate = "2025-05-17"\nzone = "Europe/Oslo"\n[expected]\n${expected}\n[tolerance]\n${tolerance}\n`;
  const oslo = (h: number, m: number, s = 0): number => utc(2025, 5, 16, 22) + (h * 60 + m) * MIN + s * 1000;

  test('event times as instants within event_minutes; present; absent', () => {
    const t = events('sunrise = "01:15 UTC+2"');
    expect(passes(t, 'sunrise', oslo(1, 17))).toBe(true);
    expect(passes(t, 'sunrise', oslo(1, 13))).toBe(true);
    expect(passes(t, 'sunrise', oslo(1, 17, 1))).toBe(false);
    expect(passes(t, 'sunrise', oslo(1, 17) + 24 * HOUR)).toBe(false); // the wrong day
    expect(passes(t, 'sunrise', 'absent')).toBe(false);
    expect(passes(events('sunset = "present"'), 'sunset', oslo(0, 5))).toBe(true);
    expect(passes(events('sunset = "present"'), 'sunset', oslo(0, 5) - HOUR)).toBe(false); // the day before
    expect(passes(events('sunset = "present"'), 'sunset', 'absent')).toBe(false);
    expect(passes(events('sunset = "absent"'), 'sunset', 'absent')).toBe(true);
    expect(passes(events('sunset = "absent"'), 'sunset', oslo(0, 5))).toBe(false);
  });

  test('…_between: rounded to the minute, inside the window widened by event_minutes', () => {
    const t = events('sunset_between = ["00:03 UTC+2", "00:08 UTC+2"]');
    const check = (v: number): boolean => compareField(caseOf(t), 'sunset_between', { sunset: v }).passed;
    expect(check(oslo(0, 0, 30))).toBe(true); // shown 00:01 = 00:03 - 2 min
    expect(check(oslo(0, 0, 29))).toBe(false); // shown 00:00
    expect(check(oslo(0, 10, 29))).toBe(true); // shown 00:10 = 00:08 + 2 min
    expect(check(oslo(0, 10, 30))).toBe(false); // shown 00:11
  });

  test('order: the events occur in this order', () => {
    const t = events('order = ["sunset", "sunrise"]', '');
    const check = (computed: Record<string, unknown>): boolean => compareField(caseOf(t), 'order', computed).passed;
    expect(check({ sunset: oslo(0, 5), sunrise: oslo(1, 15) })).toBe(true);
    expect(check({ sunset: oslo(1, 15), sunrise: oslo(0, 5) })).toBe(false);
    expect(check({ sunset: oslo(0, 5), sunrise: oslo(0, 5) })).toBe(false);
    expect(check({ sunset: oslo(0, 5), sunrise: 'absent' })).toBe(false);
  });

  const periods = (expected: string, tolerance: string): string =>
    `${head('sun-periods')}[input]\nlat = 1\nlon = 1\ndate = "2025-12-21"\nzone = "Europe/Zurich"\nhorizon_deg = 10.0\n[expected]\n${expected}\n[tolerance]\n${tolerance}\n`;
  const zh = (h: number, m: number, s = 0): number => utc(2025, 12, 20, 23) + (h * 60 + m) * MIN + s * 1000;

  test('periods within the boundary tolerance', () => {
    const t = periods('periods = [["10:09", "14:51"], ["15:11", "15:52"]]', 'boundary_minutes = 5');
    expect(
      passes(t, 'periods', [
        [zh(10, 14), zh(14, 46)],
        [zh(15, 6), zh(15, 57)],
      ]),
    ).toBe(true);
    expect(
      passes(t, 'periods', [
        [zh(10, 14, 1), zh(14, 51)],
        [zh(15, 11), zh(15, 52)],
      ]),
    ).toBe(false);
    expect(passes(t, 'periods', [[zh(10, 9), zh(15, 52)]])).toBe(false);
    expect(passes(t, 'periods', 'unknown')).toBe(false);
    const s = periods('periods = [["09:32:52 UTC+1", "15:20:40 UTC+1"]]', 'boundary_seconds = 20');
    expect(passes(s, 'periods', [[zh(9, 33, 12), zh(15, 20, 20)]])).toBe(true);
    expect(passes(s, 'periods', [[zh(9, 33, 13), zh(15, 20, 40)]])).toBe(false);
    const end = periods('periods = [["10:00", "24:00"]]', 'boundary_minutes = 1');
    expect(passes(end, 'periods', [[zh(10, 0), zh(24, 0)]])).toBe(true);
  });

  test('slivers of PSUN-8: short periods and short gaps may be absent from either list', () => {
    const t = periods('periods = [["10:09", "14:51"], ["15:11", "15:52"]]', 'boundary_minutes = 5\nsliver_minutes = 5');
    const main = [
      [zh(10, 9), zh(14, 51)],
      [zh(15, 11), zh(15, 52)],
    ];
    expect(passes(t, 'periods', [[zh(8, 0), zh(8, 4, 59)], ...main])).toBe(true); // extra 4:59 period
    expect(passes(t, 'periods', [[zh(8, 0), zh(8, 5)], ...main])).toBe(false); // extra 5 min period
    expect(passes(t, 'periods', [[zh(10, 9), zh(12, 0)], [zh(12, 4, 59), zh(14, 51)], main[1]])).toBe(true); // 4:59 gap
    expect(passes(t, 'periods', [[zh(10, 9), zh(12, 0)], [zh(12, 5), zh(14, 51)], main[1]])).toBe(false); // 5 min gap
    // The expected list's gap of 20 min is no sliver: joining the periods does not match.
    expect(passes(t, 'periods', [[zh(10, 9), zh(15, 52)]])).toBe(false);
    // Removing a sliver from the expected list: a 4 min expected period the computation lacks.
    const u = periods('periods = [["10:00", "10:04"], ["11:00", "12:00"]]', 'boundary_minutes = 1\nsliver_minutes = 5');
    expect(passes(u, 'periods', [[zh(11, 0), zh(12, 0)]])).toBe(true);
    // Three slivers with sliver gaps: the list itself, 3 lists without one period, 2 with one
    // join, 6 single periods ([0,1] [2,3] [4,5] [0,3] [2,5] [0,5]) and the empty list.
    expect(
      variants(
        [
          [0, 1],
          [2, 3],
          [4, 5],
        ],
        10,
      )?.length,
    ).toBe(13);
  });

  test('min_period_count: known periods, at least this many', () => {
    const t = periods('min_period_count = 1', '');
    const check = (v: unknown): boolean => compareField(caseOf(t), 'min_period_count', { periods: v }).passed;
    expect(check([[zh(11, 0), zh(12, 0)]])).toBe(true);
    expect(
      check([
        [zh(11, 0), zh(12, 0)],
        [zh(13, 0), zh(14, 0)],
      ]),
    ).toBe(true);
    expect(check([])).toBe(false);
    expect(check('unknown')).toBe(false);
  });

  test('lists element by element, sets order free, positions per coordinate', () => {
    const d = `${head('distance')}[input]\nfrom = [1, 1]\nto = [[1, 2], [2, 2]]\n[expected]\ndistances_m = [16249.0, 1497.0]\n[tolerance]\ndistances_m = 1.0\n`;
    expect(passes(d, 'distances_m', [16250, 1496])).toBe(true);
    expect(passes(d, 'distances_m', [16250.001, 1497])).toBe(false);
    expect(passes(d, 'distances_m', [16249])).toBe(false);
    const tiles = `${head('elevation')}[input]\npoints = [[1, 1], [2, 2]]\nzoom = 12\n[expected]\ntiles = [["12/1/2", "12/2/2"], []]\n[tolerance]\n`;
    expect(passes(tiles, 'tiles', [['12/2/2', '12/1/2'], []])).toBe(true);
    expect(passes(tiles, 'tiles', [['12/2/2'], []])).toBe(false);
    expect(passes(tiles, 'tiles', [['12/2/2', '12/1/2', '12/1/2'], []])).toBe(false);
    expect(passes(tiles, 'tiles', [['12/2/2', '12/1/2'], ['12/0/0']])).toBe(false);
    const search = `${head('coordinate-search')}[input]\ntexts = ["a", "b"]\n[expected]\npositions = [[46.04413, 8.73050], [46.6863, 7.8632]]\n[tolerance]\npositions = 0.00002\n`;
    expect(
      passes(search, 'positions', [
        [46.04415, 8.73048],
        [46.6863, 7.8632],
      ]),
    ).toBe(true);
    expect(
      passes(search, 'positions', [
        [46.04413, 8.730521],
        [46.6863, 7.8632],
      ]),
    ).toBe(false);
    expect(passes(search, 'positions', [[46.04413, 8.7305], null])).toBe(false);
  });

  const overlay = (expected: string, tolerance = ''): string =>
    `${head('overlay')}[input]\nlat = 60.0\nlon = 7.8632\nzoom = 12.0\nwidth_pt = 400\nheight_pt = 850\nresolution = "Normal"\nsun_azimuth_deg = 180.0\nupper_edge_deg = 20.0\n[input.terrain]\nground_m = 500.0\n[expected]\n${expected}\n[tolerance]\n${tolerance}\n`;

  test('overlay cells: every cell concerned, and at least one', () => {
    expect(passes(overlay('all_cells = "shade"'), 'all_cells', ['shade', 'shade'])).toBe(true);
    expect(passes(overlay('all_cells = "shade"'), 'all_cells', ['shade', 'sun'])).toBe(false);
    expect(passes(overlay('all_cells = "shade"'), 'all_cells', [])).toBe(false);
    expect(passes(overlay('centre_cell = "sun"'), 'centre_cell', ['sun', 'sun', 'sun', 'sun'])).toBe(true);
    expect(passes(overlay('min_point_agreement_percent = 99.5'), 'min_point_agreement_percent', 99.5)).toBe(true);
    expect(passes(overlay('min_point_agreement_percent = 99.5'), 'min_point_agreement_percent', 99.49)).toBe(false);
  });

  test('regions with edge_cells', () => {
    const t = overlay(
      'regions = [{ north_from_m = 0.0, north_to_m = 2741.0, state = "shade" }, { north_from_m = 2741.0, state = "sun" }]',
      'edge_cells = 1',
    );
    const cells = (states: [number, string][]): unknown => ({
      cell_side_m: 100,
      cells: states.map(([n, s]) => ({ north_m: n, state: s })),
    });
    expect(
      passes(
        t,
        'regions',
        cells([
          [-50, 'sun'],
          [500, 'shade'],
          [2700, 'sun'],
          [2800, 'shade'],
          [3000, 'sun'],
        ]),
      ),
    ).toBe(true);
    expect(
      passes(
        t,
        'regions',
        cells([
          [500, 'shade'],
          [2640, 'sun'],
          [3000, 'sun'],
        ]),
      ),
    ).toBe(false); // 101 m from the bound
    expect(
      passes(
        t,
        'regions',
        cells([
          [500, 'shade'],
          [2842, 'shade'],
          [3000, 'sun'],
        ]),
      ),
    ).toBe(false);
    expect(passes(t, 'regions', cells([[500, 'shade']]))).toBe(false); // no cell of the sun region
  });

  test('a field the runner cannot compute fails', () => {
    const c = caseOf(sp('azimuth_deg = 173.5', 'azimuth_deg = 0.2'));
    expect(compareField(c, 'azimuth_deg', {}).passed).toBe(false);
  });
});

// --- tile source (README 2.4, B.11) ---------------------------------------------------------------

describe('tile source', () => {
  let dir: string;
  let small: Manifest;
  const bytesA = new Uint8Array([1, 2, 3, 4]);
  const bytesB = new Uint8Array([9, 9]);
  const sha = (b: Uint8Array): string => createHash('sha256').update(b).digest('hex');

  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), 'tiles-'));
    mkdirSync(join(dir, 'mapterhorn/12/1'), { recursive: true });
    writeFileSync(join(dir, 'mapterhorn/12/1/1.webp'), bytesA);
    writeFileSync(join(dir, 'mapterhorn/12/1/2.webp'), bytesB);
    writeFileSync(join(dir, 'mapterhorn/12/1/3.webp'), bytesB); // differs from its manifest row
    writeFileSync(
      join(dir, 'manifest.csv'),
      [
        'z,x,y,status,bytes,sha256,sets',
        `12,1,1,200,4,${sha(bytesA)},T-A T-B`,
        `12,1,2,200,2,${sha(bytesB)},T-B`,
        `12,1,3,200,4,${sha(bytesA)},T-A`,
        '12,1,4,404,,,T-A',
      ].join('\n'),
    );
    small = readManifest(dir);
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  test('serves exactly the tiles of the case sets: 200 unchanged, 404 as 404', async () => {
    const violations: string[] = [];
    const tiles = createCaseTiles({
      manifest: small,
      dem: ['T-A'],
      allowSynthetic: false,
      onViolation: (m) => violations.push(m),
    });
    const a = await tiles.source({ z: 12, x: 1, y: 1 });
    expect(a.status).toBe(200);
    expect(a.status === 200 && [...a.bytes]).toEqual([...bytesA]);
    expect(await tiles.source({ z: 12, x: 1, y: 4 })).toEqual({ status: 404 });
    expect(violations).toEqual([]);
    expect(tiles.reads.map((r) => r.key)).toEqual(['12/1/1', '12/1/4']);
  });

  test('a tile of another set, of no set, or differing from the manifest fails the case', async () => {
    const violations: string[] = [];
    const tiles = createCaseTiles({
      manifest: small,
      dem: ['T-A'],
      allowSynthetic: false,
      onViolation: (m) => violations.push(m),
    });
    expect((await tiles.source({ z: 12, x: 1, y: 2 })).status).toBe('error'); // held by T-B only
    expect((await tiles.source({ z: 12, x: 9, y: 9 })).status).toBe('error');
    expect((await tiles.source({ z: 12, x: 1, y: 3 })).status).toBe('error');
    expect(violations).toHaveLength(3);
    expect(violations[0]).toMatch(/T-B/);
    expect(tiles.reads).toHaveLength(3); // refused reads are counted too
  });

  test('with dem = [] every request fails the case; each case starts empty', async () => {
    const violations: string[] = [];
    const tiles = createCaseTiles({
      manifest: small,
      dem: [],
      allowSynthetic: false,
      onViolation: (m) => violations.push(m),
    });
    expect((await tiles.source({ z: 12, x: 1, y: 1 })).status).toBe('error');
    expect(violations).toHaveLength(1);
    const next = createCaseTiles({
      manifest: small,
      dem: ['T-B'],
      allowSynthetic: false,
      onViolation: () => undefined,
    });
    expect(next.reads).toEqual([]);
  });

  test('synthetic tiles only where the kind elevation supplies them', async () => {
    const violations: string[] = [];
    const allowed = createCaseTiles({
      manifest: small,
      dem: [],
      allowSynthetic: true,
      onViolation: (m) => violations.push(m),
    });
    const serve = allowed.synthetic((t) => (t.z === 0 ? 'tile 0/0/0' : undefined));
    expect(await serve({ z: 0, x: 0, y: 0 })).toBe('tile 0/0/0');
    await expect(serve({ z: 1, x: 0, y: 0 })).rejects.toThrow();
    expect(violations).toHaveLength(1);
    expect(allowed.reads.map((r) => r.served)).toEqual(['synthetic', 'refused']);
    const refused = createCaseTiles({
      manifest: small,
      dem: ['T-A'],
      allowSynthetic: false,
      onViolation: (m) => violations.push(m),
    });
    await expect(refused.synthetic(() => 'x')({ z: 0, x: 0, y: 0 })).rejects.toThrow();
    expect(violations).toHaveLength(2);
  });

  test("REF-42's sampled pixels: the sentinel everywhere else", () => {
    const tiles = sampleTilePixels([{ tile: '12/2137/1445', column: 237, row: 454, rgb: '#823800' }]);
    const p = tiles.get('12/2137/1445') as Uint8ClampedArray;
    const at = (col: number, row: number): number[] => [...p.slice((row * 512 + col) * 4, (row * 512 + col) * 4 + 3)];
    expect(at(237, 454)).toEqual([0x82, 0x38, 0x00]);
    expect(at(238, 454)).toEqual([0xbc, 0x17, 0x80]);
  });

  test('the pinned manifest names every set of B.11', () => {
    expect(manifest.rows.size).toBe(1057);
    expect([...manifest.sets].sort()).toEqual(
      [
        'T-BRI',
        'T-ELE',
        'T-GRI',
        'T-INT',
        'T-INT-O',
        'T-KS',
        'T-LAU',
        'T-LAU-O',
        'T-MUE',
        'T-RAT',
        'T-RJU',
        'T-VIC',
        'T-VIG',
      ].sort(),
    );
  });
});

// --- network guard (TEST-6) ----------------------------------------------------------------------

describe('network guard', () => {
  test('refuses fetch, http, sockets, WebSocket and DNS, and reports each attempt', async () => {
    const original = globalThis.fetch;
    const attempts: string[] = [];
    const remove = installNetworkGuard((w) => attempts.push(w));
    try {
      await expect(fetch('https://tiles.mapterhorn.com/12/2137/1445.webp')).rejects.toThrow(/refused/);
      expect(() => http.get('http://127.0.0.1:9/')).toThrow(/refused/);
      expect(() => net.connect({ host: '127.0.0.1', port: 9 })).toThrow(/refused/);
      expect(() => new WebSocket('ws://127.0.0.1:9/')).toThrow(/refused/);
      await expect(dns.promises.lookup('example.org')).rejects.toThrow(/refused/);
      expect(attempts).toHaveLength(5);
      expect(attempts[0]).toMatch(/mapterhorn/);
    } finally {
      remove();
    }
    expect(globalThis.fetch).toBe(original);
  });

  test('leaves local IPC sockets alone', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'ipc-'));
    const path = join(dir, 's.sock');
    const server = net.createServer((s) => s.end());
    await new Promise<void>((resolve) => server.listen(path, resolve));
    const remove = installNetworkGuard(() => undefined);
    try {
      await new Promise<void>((resolve, reject) => {
        const s = net.connect({ path }, () => {
          s.destroy();
          resolve();
        });
        s.on('error', reject);
      });
    } finally {
      remove();
      server.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

// --- running a case (TEST-4, 9.3 self-test 1) ----------------------------------------------------

describe('running a case', () => {
  const ref = (name: string): CaseFolder => {
    const f = findCaseFolders(specDir).find((x) => x.name === name);
    if (f === undefined) throw new Error(`no case ${name}`);
    return f;
  };
  /** The stub registry with one adapter replaced. */
  function withAdapter<K extends KindName>(kind: K, adapter: KindAdapter<K>): RunOptions {
    return { adapters: { ...realAdapters, [kind]: adapter } as AdapterRegistry, manifest, timeoutMs: 10_000 };
  }

  test('9.3 self-test 1: a deliberately wrong azimuth fails ref-1, the right one passes', async () => {
    // ref-1 expects azimuth 173.5° ± 0.2° and elevation 19.7° ± 0.1°.
    const wrong = await runCase(
      ref('ref-1'),
      withAdapter('sun-position', () => Promise.resolve({ azimuth_deg: 173.75, elevation_deg: 19.7 })),
    );
    expect(wrong.status).toBe('failed');
    expect(wrong.fields.filter((f) => !f.passed).map((f) => f.field)).toEqual(['azimuth_deg']);
    const right = await runCase(
      ref('ref-1'),
      withAdapter('sun-position', () => Promise.resolve({ azimuth_deg: 173.69, elevation_deg: 19.61 })),
    );
    expect(right.status).toBe('passed');
    const entry = caseEntry(wrong);
    expect(entry).toMatchObject({ kind: 'case', id: 'ref-1', status: 'failed' });
    expect(JSON.stringify(entry.details)).toMatch(/173\.75/);
  });

  // A kind whose adapter is still a stub makes its cases fail, never skip (TEST-7). The stub is
  // given explicitly, because the real adapters are filled in as the app's code comes.
  test('a kind whose adapter is not implemented fails the case, not skipped', async () => {
    const r = await runCase(
      ref('ref-1'),
      withAdapter('sun-position', () => Promise.reject(new Error('not implemented'))),
    );
    expect(r.status).toBe('failed');
    expect(r.errors.join()).toMatch(/not implemented/);
  });

  test('an adapter that returns a field the kind does not compute fails the case', async () => {
    const r = await runCase(
      ref('ref-1'),
      withAdapter('sun-position', () =>
        Promise.resolve({ azimuth_deg: 173.5, elevation_deg: 19.7, extra: 1 } as never),
      ),
    );
    expect(r.status).toBe('failed');
  });

  test('a tile outside the case sets fails the case, even when the computation goes on', async () => {
    // ref-28 reads T-ELE; 14/8548/5782 is a tile of T-INT.
    const r = await runCase(
      ref('ref-28'),
      withAdapter('elevation', async (_input, ctx) => {
        expect((await ctx.tiles.source({ z: 12, x: 2137, y: 1445 })).status).toBe(200);
        expect((await ctx.tiles.source({ z: 14, x: 8548, y: 5782 })).status).toBe('error');
        return { elevation_m: 568.0 };
      }),
    );
    expect(r.status).toBe('failed');
    expect(r.errors.join()).toMatch(/14\/8548\/5782.*T-INT/);
  });

  test('reaching for the network fails the case, even when the error is caught', async () => {
    const remove = installNetworkGuard(noteNetworkAttempt);
    try {
      const r = await runCase(
        ref('ref-1'),
        withAdapter('sun-position', async () => {
          await fetch('https://example.org/').catch(() => undefined);
          return { azimuth_deg: 173.5, elevation_deg: 19.7 };
        }),
      );
      expect(r.status).toBe('failed');
      expect(r.errors.join()).toMatch(/network/);
    } finally {
      remove();
    }
  });

  test("the device's zone is the case's zone while it runs", async () => {
    let seen = '';
    await runCase(
      ref('ref-14'),
      withAdapter('sun-events', () => {
        seen = new Intl.DateTimeFormat().resolvedOptions().timeZone;
        return Promise.resolve({});
      }),
    );
    expect(seen).toBe('Asia/Tokyo');
  });

  test('a computation that does not end fails the case', async () => {
    const r = await runCase(ref('ref-1'), {
      ...withAdapter('sun-position', () => new Promise(() => undefined)),
      timeoutMs: 50,
    });
    expect(r.status).toBe('failed');
    expect(r.errors.join()).toMatch(/longer than 50 ms/);
  });
});
