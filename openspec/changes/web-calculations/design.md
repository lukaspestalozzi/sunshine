## Context

The website's calculations (spec/SPEC.md 2, 3.2–3.6, 3.10 formats), checked by the approved cases
of `spec/cases/` through the case runner (`web/tests/cases/`). The layers are those of
`docs/implementation-overview.md`: `core/` is pure and synchronous, `platform/` talks to the
browser, `engine/` turns them into services.

## Goals / Non-Goals

**Goals:** every case of every kind except `overlay` passes; the budgets of PERF-3, PERF-4 (held),
PERF-5 (offline not slower than online), PERF-6 and PERF-13 are met on CI as unit timings.

**Non-Goals:** the overlay (step 6), the UI (step 5).

## Decisions

### Core modules and their contracts (`web/src/core/`)

- `geo.ts`: R = 6 371 000 m, k = 0.13, `CURV = (1 − k) / (2R)` (DOM-3); haversine distance,
  initial bearing, destination point on a great circle; Web Mercator x/y in [0, 1]; the latitude
  limit 85.0511287798° (DOM-2); tile key of a position at a zoom (DOM-6, border → east/south,
  columns wrap); metres per pt (DOM-5); the height bound H (DOM-25: 4810 m inside 35°–72° N and
  25° W–35° E, bounds included, else 8849 m).
- `time.ts`: everything about zones through `Intl.DateTimeFormat` (no library): the UTC offset at
  an instant, wall clock ↔ instant with DOM-16's rules (gap: forward by the gap length; repeated:
  first occurrence), the selected day [start, end) of a date in a zone (DOM-17), its steps and
  rounding to a step (DOM-19), offsets as text (DOM-18).
- `sun.ts`: the NOAA solar position algorithm as in NOAA's Solar Calculator spreadsheet (Julian
  day from UTC, no ΔT): azimuth and geometric elevation h; Sæmundsson refraction for h > 0
  (DOM-21); upper edge = apparent + 0.266° (DOM-22); the thresholds of DOM-23. Events (SUN-4):
  scan the day window at 2-minute intervals plus its end, find sign changes of h − threshold,
  bisect each to below 0.5 s, keep the first rising and first setting crossing of −0.833° and
  −6°; day length (SUN-5) = the sum of intervals with h ≥ −0.833° within the window; whole day
  above/below when neither sunrise nor sunset occurs.
- `terrain.ts`: the Terrarium formula (DOM-8) and ELEV-2's validity checks; the global pixel
  coordinates x = (λ + 180) / 360 · N − 0.5, y = (1 − ln(tan φ + 1/cos φ) / π) / 2 · N − 0.5;
  the bilinear interpolation of the four pixel centres around a position (fractions east/south),
  their tile keys (1, 2 or 4; wrap at the 180° meridian; none beyond DOM-2's limit).
  The interface every height computation reads:

  ```ts
  interface Terrain {
    tilesFor(zoom: number, lat: number, lon: number): string[]; // keys "z/x/y" bilinear needs
    load(keys: string[]): Promise<void>;                       // makes them readable (or unavailable)
    heightAt(zoom: number, lat: number, lon: number): number | null; // null: missing (HOR-6)
  }
  ```

  `heightAt` is synchronous on loaded data; a needed tile that is unavailable (DOM-10) gives
  null. The app's implementation is backed by the tile service; the case runner's synthetic
  terrain of B.6 implements the same interface (no tiles, `tilesFor` returns []).
- `horizon.ts`: the profile of HOR-1 to HOR-8 on the 0.25° grid (1440 azimuths): per azimuth the
  angle (or lower bound), the upper bound and whether it is complete. Eye = height at zoom 14
  (ELEV-4 fallback via the terrain) + 1.7 m; no eye → no profile (HOR-8). Rays from 5 m to 150 km
  along the great circle (positions exact every 32 samples, linear in between); zoom by distance
  of HOR-4; samples half a pixel of the band's zoom apart at the observer's latitude (ELEV-3);
  α = atan((h − h_eye − CURV·d²)/d). Missing points: the ray continues (lower bound), the nearest
  gap d_gap gives the upper bound of HOR-7, maximised in closed form: f(d) = (H − h_eye)/d − CURV·d
  is decreasing when H > h_eye (maximum at d_gap), else maximal at d* = √((h_eye − H)/CURV) clamped
  to [d_gap, 150 km]. Exact early termination: a ray stops once max over d' ≥ d of
  (H − h_eye − CURV·d'²)/d' ≤ tan(running maximum) (identical result). Tiles are loaded by
  sub-bands (0.375, 0.75, 1.5, 3, 6, 12.5, 25, 50, 100, 150 km), each asking only for the tiles of
  its still-active rays (PERF-18), concurrently.
- `sunshine.ts`: the horizon at any azimuth (PSUN-3: angle and lower bound interpolated, complete
  only if both neighbours are, upper = the larger), the state at an instant (DOM-26), the sun
  periods of a day (PSUN-6, PSUN-7): the state every 10 s from the day's start, boundaries midway
  between samples, a period that is sun at the day's end ends at the end, periods < 1 min
  omitted; unknown when any non-night instant is unknown or there is no profile.
- `coords.ts`: `Decimal`, DMS (integer tenths of an arcsecond, carries) and LV95 texts (MAP-10),
  WGS84 → LV95 and LV95 → WGS84 (swisstopo's approximate formulas), the area of use (DOM-1), and
  the recognition of typed coordinates (SRCH-22, SRCH-23) with their entry title (SRCH-25).
- `format.ts`: rounding rules of DOM-33, `HH:mm`, nearest minute, durations, distances (SRCH-15),
  sizes (STORE-3), never `-0` (DOM-32).

### Elevation tiles (`web/src/platform/`, `web/src/engine/`)

- Requests through one limiter per server (NET-5: 5 in progress for Mapterhorn; WEB-22 windows;
  NET-11 pauses; NET-6 timeouts with `AbortController` and a no-data watchdog). No custom headers,
  no cache-busting (NET-2, STORE-6).
- Decoding (WEB-7): `createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha:
  'none' })`, drawn on an `OffscreenCanvas` and read with `getImageData`; 512 × 512 required;
  heights in a `Float32Array`. The exactness is proven by REF-28 to REF-42 on the pinned tiles.
- The tile service runs in its own worker and keeps one decoded copy per tile (LRU, 64 tiles), loads
  each tile once for all concurrent users (NET-4), records 404 as not published, builds a
  zoom-13/14 tile that is not published from the next coarser published zoom (ELEV-4: bilinear at
  the finer pixel centres, neighbouring coarser tiles where the interpolation needs them), and
  does not retry a failed tile for the same location (NET-10). Workers that compute receive copies
  of the heights they asked for and keep a small cache of their own.
- Every tile read is reported (source: kept/memory/network/unavailable, DEBUG-5) so that the case
  runner can check which tiles a computation read.

### Case harness (`web/tests/cases/harness.html`, `harness-entry.ts`)

Binds each case kind to the modules above, with the replacements TEST-4 allows: a synthetic
terrain (B.6) or a synthetic horizon or sun given to the app's own code; `samples` cases replace
the decoded pixels of the named tiles (sentinel #BC1780 elsewhere). It computes nothing itself.

## Risks / Trade-offs

- [Browser decoders differ] → the cases run in Chromium; Firefox and Safari decode lossless WebP
  exactly too (believed, not verified here; the manual checks cover the website on Safari).
- [Horizon cost in JavaScript] → measured against PERF-5 on CI with held tiles (≤ 300 ms on the
  reference laptop is a device budget).
