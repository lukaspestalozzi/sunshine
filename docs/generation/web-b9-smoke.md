# B.9 plausibility horizons: smoke test of the website (informative)

spec/SPEC.md B.9: the app's horizon at the 36 azimuths of the table, for the five places of B.9 on
their pinned tile sets of B.11, against the reference values. Pass rule of B.9: a reference value of
3° or more passes within ±1.0°; one below 3° passes when the app's value is at most 1.0° under it.
Not a gate and not a case (TEST-4); recorded for the generation report (9.5).

How it ran: in Chromium, through the case harness (`tests/cases/harness.html`, kind `horizon` with
`dem` = the place's set and the 36 azimuths), i.e. the app's own horizon worker and tile service on the
pinned tiles served by `tests/support/tiles.ts`; no request left the sets. Run on 2026-12-08, branch
`web-generation-1`, change `web-calculations`.

Note: this run traced every grid azimuth. Since then, the profile skips the azimuths that the sun never
reaches on any day of the year (HOR-5; `unreachedIndices` in `web/src/core/horizon.ts`) and records 90°
there (sun always blocked), which leaves every sunshine result unchanged and cuts the tiles read
(PERF-18). At these places the northern table rows (about 0°–50° and 310°–350°) then read 90°; the
option `allAzimuths` of `computeProfile` gives the full profile that this table checks.

## Summary

| Place | Set | Ground (app, zoom 14) | Ground (B.9, zoom 13) | Azimuths passed | Largest difference where the reference is ≥ 3° |
| --- | --- | --- | --- | --- | --- |
| Interlaken | T-INT | 568.0 m | 568.1 m | 36 of 36 | 0.12° |
| Lauterbrunnen | T-LAU | 785.6 m | 785.6 m | 36 of 36 | 0.10° |
| Grindelwald | T-GRI | 1048.6 m | 1048.6 m | 36 of 36 | 0.45° |
| Mürren | T-MUE | 1634.2 m | 1634.1 m | 36 of 36 | 0.15° |
| Kleine Scheidegg | T-KS | 2061.2 m | 2061.3 m | 36 of 36 | 0.24° |

Result: 180 of 180 azimuths pass. Every azimuth of every place is complete (no tile unavailable).

## Values (degrees): reference / app

| Azimuth | Interlaken | Lauterbrunnen | Grindelwald | Mürren | Kleine Scheidegg |
| --- | --- | --- | --- | --- | --- |
| 0° | 24.49 / 24.50 | 12.25 / 12.26 | 16.93 / 16.93 | 21.39 / 21.46 | 6.87 / 7.11 |
| 10° | 21.1 / 21.11 | 14.09 / 14.10 | 15.2 / 15.21 | 15.43 / 15.45 | 2.61 / 2.61 |
| 20° | 18 / 18.05 | 18.26 / 18.26 | 14.12 / 14.12 | 12.48 / 12.42 | 3.49 / 3.44 |
| 30° | 14.54 / 14.57 | 20.51 / 20.53 | 11.75 / 11.76 | 9.93 / 10.00 | 2.2 / 2.20 |
| 40° | 11.5 / 11.45 | 23.75 / 23.79 | 11.04 / 11.13 | 6.73 / 6.67 | 2.39 / 2.34 |
| 50° | 5.36 / 5.40 | 23.71 / 23.73 | 9.07 / 9.10 | 8.05 / 8.05 | 0.7 / 0.72 |
| 60° | 3.52 / 3.55 | 24.65 / 24.67 | 10.64 / 10.67 | 6.21 / 6.21 | 5.38 / 5.49 |
| 70° | 3.07 / 3.19 | 26.3 / 26.23 | 21.88 / 21.91 | 6.01 / 6.04 | 6.01 / 6.03 |
| 80° | 8.07 / 8.06 | 30.82 / 30.86 | 21.78 / 21.78 | 12.65 / 12.69 | 8.1 / 8.13 |
| 90° | 10.61 / 10.65 | 32.2 / 32.24 | 18.64 / 18.65 | 16.78 / 16.83 | 13.47 / 13.49 |
| 100° | 14.17 / 14.16 | 32.78 / 32.81 | 26.64 / 26.57 | 20.03 / 20.00 | 26.08 / 26.12 |
| 110° | 14.98 / 14.97 | 29.89 / 29.99 | 28.82 / 28.79 | 21.41 / 21.41 | 26.04 / 26.01 |
| 120° | 15.07 / 15.07 | 27.43 / 27.47 | 33.39 / 33.41 | 20.62 / 20.60 | 24.45 / 24.42 |
| 130° | 16.58 / 16.60 | 25.96 / 26.00 | 31.97 / 31.95 | 15.95 / 16.00 | 23.51 / 23.51 |
| 140° | 16.22 / 16.21 | 24.3 / 24.33 | 24.01 / 24.03 | 17.12 / 17.17 | 25.82 / 25.83 |
| 150° | 13.27 / 13.28 | 23.12 / 23.15 | 15.42 / 15.42 | 16.79 / 16.74 | 18.9 / 18.90 |
| 160° | 9.3 / 9.31 | 21.07 / 21.04 | 18.44 / 18.47 | 16.03 / 16.01 | 17.68 / 17.70 |
| 170° | 10.52 / 10.51 | 19.85 / 19.82 | 19.56 / 19.58 | 14.48 / 14.43 | 19.82 / 19.87 |
| 180° | 13.36 / 13.31 | 13.83 / 13.89 | 28.6 / 28.54 | 11.38 / 11.36 | 21.03 / 21.04 |
| 190° | 12.23 / 12.25 | 17.92 / 17.86 | 28.22 / 28.22 | 11.98 / 11.97 | 17.76 / 17.78 |
| 200° | 11.13 / 11.12 | 23.15 / 23.17 | 25.4 / 25.42 | 11.17 / 11.15 | 14.26 / 14.30 |
| 210° | 11.1 / 11.10 | 31.27 / 31.35 | 24.55 / 24.62 | 13.77 / 13.76 | 7.81 / 7.75 |
| 220° | 8.65 / 8.68 | 35.48 / 35.55 | 13.1 / 13.12 | 12.18 / 12.20 | 5.75 / 5.72 |
| 230° | 5.88 / 5.88 | 37.4 / 37.43 | 8.17 / 8.16 | 11.85 / 11.87 | 6.77 / 6.79 |
| 240° | 4.45 / 4.46 | 39.73 / 39.83 | 8.81 / 8.81 | 15.46 / 15.47 | 9.53 / 9.58 |
| 250° | 5.17 / 5.14 | 39.29 / 39.39 | 10.69 / 10.72 | 18.88 / 18.91 | 10.67 / 10.76 |
| 260° | 2.25 / 2.38 | 36.62 / 36.72 | 8.63 / 8.63 | 20.8 / 20.84 | 12.92 / 12.97 |
| 270° | 3.9 / 3.87 | 34.63 / 34.67 | 7.52 / 7.53 | 19.12 / 19.04 | 13.13 / 13.15 |
| 280° | 9.02 / 9.01 | 30.99 / 31.04 | 5.07 / 5.52 | 21.13 / 21.12 | 14.46 / 14.48 |
| 290° | 10.13 / 10.13 | 26.03 / 26.05 | 6.26 / 6.30 | 18.98 / 18.83 | 15.97 / 16.01 |
| 300° | 16.17 / 16.16 | 25.42 / 25.37 | 9.29 / 9.32 | 19.56 / 19.56 | 16.73 / 16.75 |
| 310° | 22 / 22.03 | 22.06 / 22.04 | 12.36 / 12.51 | 21.12 / 21.26 | 16.85 / 16.90 |
| 320° | 24.79 / 24.82 | 15.92 / 15.92 | 13.54 / 13.53 | 23.69 / 23.72 | 13.32 / 13.36 |
| 330° | 26.92 / 26.92 | 12.62 / 12.65 | 16.12 / 16.12 | 25.9 / 25.93 | 12.96 / 12.98 |
| 340° | 26.56 / 26.58 | 10.13 / 10.15 | 18.99 / 18.98 | 26.47 / 26.48 | 9.75 / 9.69 |
| 350° | 26.63 / 26.65 | 6.76 / 6.73 | 18.78 / 18.76 | 25.04 / 25.12 | 8.06 / 8.21 |

The app's values are the profile of HOR-1 to HOR-4 (zooms 14, 12, 11, 10 by distance, rays to 150 km);
B.9's reference used zoom 13 and rays to 40 km, so the app may be higher where terrain beyond 40 km rises
above the near horizon, and differs by the data resolution elsewhere.

## The script

A throw-away Playwright test (not part of the checks), run against `vite preview` of the test build:

```ts
import { test } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { serveDemSets, forbidNetwork } from '../support/tiles';
const REF: Record<string, number[]> = {
  'T-INT': [24.49,21.1,18.0,14.54,11.5,5.36,3.52,3.07,8.07,10.61,14.17,14.98,15.07,16.58,16.22,13.27,9.3,10.52,13.36,12.23,11.13,11.1,8.65,5.88,4.45,5.17,2.25,3.9,9.02,10.13,16.17,22.0,24.79,26.92,26.56,26.63],
  'T-LAU': [12.25,14.09,18.26,20.51,23.75,23.71,24.65,26.3,30.82,32.2,32.78,29.89,27.43,25.96,24.3,23.12,21.07,19.85,13.83,17.92,23.15,31.27,35.48,37.4,39.73,39.29,36.62,34.63,30.99,26.03,25.42,22.06,15.92,12.62,10.13,6.76],
  'T-GRI': [16.93,15.2,14.12,11.75,11.04,9.07,10.64,21.88,21.78,18.64,26.64,28.82,33.39,31.97,24.01,15.42,18.44,19.56,28.6,28.22,25.4,24.55,13.1,8.17,8.81,10.69,8.63,7.52,5.07,6.26,9.29,12.36,13.54,16.12,18.99,18.78],
  'T-MUE': [21.39,15.43,12.48,9.93,6.73,8.05,6.21,6.01,12.65,16.78,20.03,21.41,20.62,15.95,17.12,16.79,16.03,14.48,11.38,11.98,11.17,13.77,12.18,11.85,15.46,18.88,20.8,19.12,21.13,18.98,19.56,21.12,23.69,25.9,26.47,25.04],
  'T-KS': [6.87,2.61,3.49,2.2,2.39,0.7,5.38,6.01,8.1,13.47,26.08,26.04,24.45,23.51,25.82,18.9,17.68,19.82,21.03,17.76,14.26,7.81,5.75,6.77,9.53,10.67,12.92,13.13,14.46,15.97,16.73,16.85,13.32,12.96,9.75,8.06],
};
const PLACES: [string, string, number, number][] = [
  ['Interlaken', 'T-INT', 46.6863, 7.8632], ['Lauterbrunnen', 'T-LAU', 46.5935, 7.9091], ['Grindelwald', 'T-GRI', 46.6242, 8.0414],
  ['Mürren', 'T-MUE', 46.559, 7.892], ['Kleine Scheidegg', 'T-KS', 46.5853, 7.961],
];
test('b9', async ({ browser }) => {
  test.setTimeout(600000);
  const out: any[] = [];
  for (const [name, set, lat, lon] of PLACES) {
    const ctx = await browser.newContext({ timezoneId: 'Europe/Zurich' });
    const log = { requested: [] as string[], violations: [] as string[] };
    await forbidNetwork(ctx, 'http://localhost:4173', log);
    await serveDemSets(ctx, [set], log);
    const page = await ctx.newPage();
    await page.goto('http://localhost:4173/tests/cases/harness.html');
    await page.waitForFunction(() => typeof (window as any).sunshineCase === 'function');
    const az = Array.from({ length: 36 }, (_, i) => i * 10);
    const r = await page.evaluate((c) => (window as any).sunshineCase(c), { kind: 'horizon', dem: [set], input: { lat, lon, azimuth_deg: az } });
    out.push({ name, set, eye: r.eye_m, values: r.azimuths.map((a: any) => a.angle_deg), complete: r.azimuths.map((a: any) => a.complete), violations: log.violations.length, errors: r.harness_errors });
    await ctx.close();
  }
  writeFileSync('/tmp/claude-0/s/217375887986/scratchpad/b9.json', JSON.stringify({ out, REF }));
});
```
