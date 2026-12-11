# Mutation testing of the website's core (web generation 2)

**Status.** Finished for 6 of the 7 calculation folders (sun, time, geo, sunshine, elevation,
horizon). The overlay folder is partial: the run was stopped at 04:38 UTC so that the rest of 9.6
could close, after 263 of its 1912 mutants had been tested. text, search, settings and location were
not run, by choice (the spec asks for the calculations). Stryker 10.1.1, `npm run test:mutation`
(config and driver below), one folder per run.

**What was mutated.** `src/core` as it was at 10f9f96 (the run's clone was at that code). Since then
`src/core` changed in 12 files; survivors on a line that changed since are marked below and not
listed (26 of 771). The cases were not run under Stryker (see the decisions), so a mutant that only
a case would kill appears as a survivor here.

## Score

Score = (killed + timeout) / (killed + timeout + survived + no coverage). "Not counted" are mutants
that Stryker ignored (static ones, or compile errors).

| Folder            | Mutants     | Killed | Timeout | Survived | No coverage | Not counted | Score % |
| ----------------- | ----------- | ------ | ------- | -------- | ----------- | ----------- | ------- |
| sun               | 436         | 280    | 14      | 127      | 7           | 8           | 68.7    |
| time              | 244         | 207    | 1       | 30       | 3           | 3           | 86.3    |
| geo               | 444         | 397    | 0       | 28       | 4           | 15          | 92.5    |
| sunshine          | 101         | 80     | 4       | 16       | 1           | 0           | 83.2    |
| elevation         | 629         | 452    | 28      | 130      | 14          | 5           | 76.9    |
| horizon           | 666         | 319    | 25      | 156      | 161         | 5           | 52.0    |
| overlay (partial) | 267 of 1912 | 148    | 21      | 54       | 40          | 4           | 64.3    |
| **total**         | 2787        | 1883   | 93      | 541      | 230         | 40          | 71.4    |

Overlay: the saved partial report holds the first mutants of agreement.ts, day.ts, check.ts (tested)
and grid.ts, image.ts, resolution.ts, step.ts (only the no-coverage ones were known); 263 of 1912
were tested. Its score is therefore not the folder's. The total is the sum of the rows, so it
includes that partial row. Horizon's low score comes from 161 mutants that no unit test reaches
(143 in trace.ts and 18 in horizon.ts, which only the cases exercise); sun and horizon survivors are the
largest groups.

## Surviving mutants of code that still exists

771 mutants survived or had no coverage; 26 are on code changed since (sunshine/periods.ts 14,
elevation/elevation.ts 4, overlay/step.ts 3, horizon/height-bound.ts 2, geo/coord-parse.ts,
overlay/day.ts, overlay/grid.ts 1 each) and are left out. The remaining 745 are below, by file, with
the line and the mutator (Cond conditional, Eq equality operator, Arith arithmetic, Block block
statement, Logic logical, Bool boolean, Call call removed, Arrow arrow function, Unary unary, Obj
object literal, Str string literal, Meth method call, Regex, Opt optional chaining, Assign assignment,
Upd update operator, Arr array). Files with 10 or fewer show the mutated code. The full lists with
the replacement are in each folder's `reports/mutation/<folder>.json` of the throw-away clone.
The verdict line of each file is a judgement from the mutator and a look at the line, not a proof.

### horizon/trace.ts (207)

Lines (\* = no coverage): 86 Eq, 87 Arith, 88 Upd\*, 88 Cond, 88 Cond, 88 Eq, 88 Eq, 88 Eq, 88 Arith, 88 Arith, 88 Arith, 89 Upd\*, 89 Cond, 89 Eq, 156 Arith, 168 Call\*, 198 Cond, 198 Eq, 199 Cond, 199 Cond, 199 Block, 200 Cond, 201 Cond, 201 Eq, 203 Cond, 230 Arith, 232 Eq, 236 Arith, 237 Arith, 238 Cond, 238 Eq, 239 Cond, 240 Meth, 241 Cond, 241 Eq, 241 Arith, 248 Cond, 248 Eq, 251 Bool\*, 251 Cond, 251 Cond, 251 Logic, 252 Eq, 257 Block\*, 257 Cond, 257 Cond, 258 Cond\*, 258 Cond\*, 258 Eq\*, 258 Eq\*, 258 Block\*, 262 Bool\*, 262 Cond\*, 262 Cond\*, 262 Block\*, 270 Eq, 274 Eq, 278 Cond, 278 Cond, 278 Eq, 278 Arith, 278 Block, 281 Cond, 281 Cond, 281 Eq, 281 Eq, 282 Call, 283 Bool\*, 283 Block\*, 283 Cond, 283 Logic, 288 Block\*, 288 Cond, 288 Cond, 288 Eq, 289 Cond\*, 289 Cond\*, 289 Eq\*, 289 Eq\*, 290 Block, 291 Arith, 291 Arith, 292 Cond, 292 Eq, 294 Upd, 315 Block\*, 319 Arith\*, 320 Arith\*, 320 Arith\*, 321 Arith\*, 321 Arith\*, 322 Arith\*, 322 Arith\*, 323 Meth\*, 323 Arith\*, 323 Arith\*, 323 Arith\*, 323 Arith\*, 324 Arith\*, 324 Meth\*, 324 Arith\*, 324 Arith\*, 324 Arith\*, 324 Arith\*, 325 Meth\*, 325 Meth\*, 325 Arith\*, 325 Arith\*, 325 Arith\*, 325 Arith\*, 326 Meth\*, 326 Arith\*, 326 Arith\*, 326 Meth\*, 326 Arith\*, 326 Arith\*, 326 Arith\*, 326 Arith\*, 327 Cond\*, 327 Cond\*, 327 Eq\*, 327 Eq\*, 327 Bool\*, 328 Arith\*, 329 Arith\*, 330 Cond\*, 330 Cond\*, 330 Logic\*, 330 Cond\*, 330 Eq\*, 330 Arith\*, 330 Cond\*, 330 Eq\*, 330 Arith\*, 330 Block\*, 331 Arith\*, 331 Arith\*, 331 Arith\*, 331 Arith\*, 331 Arith\*, 333 Cond\*, 333 Eq\*, 333 Eq\*, 333 Upd\*, 333 Block\*, 334 Arith\*, 334 Arith\*, 335 Bool\*, 335 Cond\*, 335 Cond\*, 335 Arith\*, 335 Arith\*, 335 Arith\*, 335 Arith\*, 335 Bool\*, 335 Bool\*, 337 Bool\*, 341 Bool\*, 341 Block\*, 347 Cond\*, 347 Cond\*, 347 Logic\*, 347 Cond\*, 347 Eq\*, 347 Eq\*, 347 Cond\*, 347 Eq\*, 347 Eq\*, 347 Arith\*, 347 Arith\*, 347 Bool\*, 348 Bool\*, 349 Cond\*, 349 Eq\*, 349 Eq\*, 349 Upd\*, 349 Block\*, 350 Cond\*, 350 Eq\*, 350 Eq\*, 350 Upd\*, 350 Block\*, 351 Arith\*, 351 Arith\*, 352 Arith\*, 352 Arith\*, 352 Arith\*, 352 Arith\*, 352 Arith\*, 352 Arith\*, 352 Arith\*, 353 Bool\*, 353 Cond\*, 353 Cond\*, 353 Block\*, 354 Bool\*, 354 Cond\*, 354 Cond\*, 354 Bool\*, 355 Call\*, 356 Bool\*, 363 Block\*, 365 Cond\*, 365 Cond\*, 365 Eq\*, 365 Call\*, 366 Call\*

Mostly a missing test. The Arith mutants in the ray and box geometry (lines 320-330) and the Cond/Eq mutants in the band and gap logic change only how much terrain is scanned or where a band ends; the unit tests do not pin these, and the exact early termination of HOR-5 is only compared in the cases. Some (the `c--` clean-up at line 88, the pointLoaded check) look equivalent.

### sun/crossings.ts (108)

Lines (\* = no coverage): 45 Eq, 46 Cond, 50 Arr, 51 Cond, 51 Eq, 51 Eq, 51 Arith, 51 Block, 55 Cond\*, 55 Eq\*, 55 Eq\*, 55 Cond, 55 Cond, 55 Logic, 55 Cond, 55 Logic, 55 Cond, 55 Eq, 55 Eq, 55 Cond, 55 Eq, 55 Eq, 55 Cond, 55 Logic, 55 Cond, 55 Eq, 55 Eq, 56 Cond\*, 56 Eq\*, 56 Eq\*, 56 Cond, 56 Cond, 56 Logic, 56 Cond, 56 Logic, 56 Cond, 56 Eq, 56 Eq, 56 Cond, 56 Eq, 56 Eq, 56 Cond, 56 Logic, 56 Cond, 56 Eq, 56 Eq, 57 Cond, 57 Cond, 57 Logic, 57 Bool, 57 Bool, 59 Cond, 59 Cond, 59 Logic, 59 Cond, 59 Eq, 59 Eq, 59 Cond, 59 Eq, 59 Eq, 59 Call, 67 Cond, 67 Eq, 67 Eq, 69 Cond, 69 Cond, 69 Logic, 69 Cond, 69 Eq, 69 Cond, 69 Eq, 69 Eq, 69 Block, 74 Cond, 74 Cond, 74 Eq, 74 Eq, 74 Eq, 83 Arrow, 83 Unary, 84 Arith, 84 Arith, 84 Arith, 85 Arith, 85 Arith, 85 Arith, 88 Cond, 88 Eq, 88 Eq, 89 Cond, 89 Cond, 89 Eq, 89 Eq, 93 Arith, 93 Arith, 93 Arith, 99 Arith, 99 Arith, 99 Arith, 103 Arith, 103 Arith, 104 Obj, 115 Eq, 116 Eq, 117 Eq, 123 Eq, 126 Cond, 126 Eq

Mixed. The extrema tests at lines 55-59 (`>=` against `>`, `&&` against `||`) are equivalent on strictly smooth curves: they differ only on exact ties or plateaus. The loop bounds at lines 45 and 51 look equivalent (an extra sample outside the day). The rest is a missing test of crossings near the window edges.

### horizon/horizon.ts (83)

Lines (\* = no coverage): 62 Cond, 72 Block\*, 72 Cond, 72 Cond, 72 Eq, 72 Eq, 75 Arr\*, 76 Arrow\*, 76 Obj\*, 76 Arith\*, 79 Call\*, 79 Block\*, 85 Eq, 86 Cond, 86 Block, 107 Cond, 107 Eq, 108 Unary\*, 108 Cond, 108 Eq, 116 Cond, 116 Eq, 116 Eq, 116 Block, 117 Arith, 118 Meth, 119 Meth, 131 Arith, 132 Cond, 132 Eq, 132 Eq, 132 Block, 136 Cond, 136 Cond, 136 Eq, 136 Block, 138 Cond, 138 Cond, 138 Eq, 138 Eq, 139 Meth, 139 Arith, 139 Meth, 156 Cond, 156 Eq, 156 Eq, 156 Block, 157 Arith, 157 Arith, 158 Cond, 158 Cond, 158 Logic, 158 Cond, 158 Eq, 158 Cond, 158 Eq, 159 Meth, 160 Meth, 161 Block\*, 161 Cond, 161 Cond, 161 Logic, 161 Cond, 161 Eq, 161 Eq, 161 Cond, 161 Eq, 161 Eq, 161 Cond, 161 Eq, 161 Eq, 162 Cond\*, 162 Cond\*, 162 Eq\*, 162 Call\*, 163 Cond\*, 163 Cond\*, 163 Eq\*, 163 Call\*, 166 Arith\*, 166 Meth, 166 Arr, 166 Arrow

Mixed. The early-stop and re-trace branches (lines 62-86, 136-162) change only which azimuths are traced twice, not the result, so most look equivalent; the clear-slope envelope lines (116-119) are a missing test. Most would be caught by the cases, which compare whole profiles.

### elevation/elevation.ts (55)

Lines (\* = no coverage): 56 Obj\*, 56 Str\*, 56 Cond, 57 Obj, 57 Str, 61 Block\*, 62 Opt\*, 63 Obj\*, 63 Str\*, 63 Str\*, 65 Opt, 66 Cond, 106 Call, 118 Block, 119 Cond, 119 Cond, 119 Eq, 119 Opt, 119 Call, 124 Call, 130 Block, 139 Cond, 139 Cond, 139 Eq, 152 Cond, 152 Cond, 152 Eq, 168 Cond, 185 Obj, 185 Bool, 188 Str, 191 Block, 192 Str, 193 Call, 203 Cond, 205 Eq, 222 Arith, 225 Arith, 226 Arith, 226 Arith, 226 Arith, 227 Arith, 227 Arith, 228 Arith, 228 Arith, 228 Arith, 228 Arith, 228 Arith, 240 Arith, 242 Eq, 243 Arith, 244 Eq, 251 Assign\*, 251 Cond, 252 Call

Missing tests for the error texts (lines 56, 63), abort listener options (185) and the ELEV-4 parent index arithmetic (227-228). The latter is reachable by the cases at zoom edges only. `Math.abs(lat) < MAX` against `<=` (139) is an exact-boundary case.

### overlay/agreement.ts (48)

Lines (\* = no coverage): 41 Arr\*, 41 Cond, 41 Cond, 41 Eq, 45 Block\*, 45 Cond, 45 Cond, 48 Cond\*, 48 Eq\*, 48 Eq\*, 48 Upd\*, 48 Block\*, 50 Call\*, 55 Eq, 56 Meth, 59 Arr, 60 Eq, 65 Arith, 65 Str, 66 Cond, 75 Arith, 75 Arith, 79 Cond, 80 Arith, 82 Eq, 85 Cond, 85 Arith, 88 Cond, 88 Cond, 88 Eq, 88 Arith, 116 Block\*, 116 Cond, 116 Cond, 118 Block\*, 120 Call\*, 125 Arr, 134 Arith, 138 Arith, 139 Obj\*, 139 Arith\*, 139 Cond, 139 Cond, 139 Eq, 149 Arith\*, 149 Cond, 151 Cond, 151 Str

A missing test: the unit tests do not run the SHADE-6 check over the two-azimuth case (lines 41, 139) or the percent formula (88). The cases of the check cover it.

### elevation/dem-heights.ts (37)

Lines (\* = no coverage): 29 Eq, 31 Eq, 32 Eq, 35 Cond, 35 Eq, 35 Eq, 35 Assign, 35 Arith, 37 Cond, 37 Cond, 37 Eq, 38 Cond, 38 Eq, 38 Arith, 38 Block, 40 Eq, 44 Eq, 54 Bool, 55 Eq, 55 Upd, 56 Arith, 56 Arith, 57 Cond, 57 Cond, 57 Logic, 57 Cond, 57 Logic, 57 Bool, 57 Cond, 57 Eq, 57 Eq, 57 Cond, 57 Eq, 57 Eq, 58 Bool, 63 Cond, 63 Cond

Mostly exact-boundary comparisons (Eq) and clamps (Cond) of the tile pixel reading; a missing test at tile edges. Reachable by the elevation cases.

### elevation/tile-grid.ts (35)

Lines (\* = no coverage): 23 Unary, 24 Unary, 32 Str\*, 32 Cond, 45 Eq, 46 Cond, 46 Eq, 50 Cond, 54 Cond, 54 Cond, 54 Eq, 101 Cond, 101 Arith, 103 Arith, 109 Meth, 110 Arith, 110 Arith, 110 Arith, 113 Cond, 115 Meth, 116 Arith, 121 Eq, 131 Str\*, 131 Cond, 147 Cond, 152 Eq, 154 Eq, 158 Eq, 161 Cond, 162 Call, 193 Arith, 194 Cond, 194 Eq, 202 Cond, 202 Eq

Edge and wrap handling of the bilinear read (Cond, Eq, Arith); a missing test at the tile border and at the date line. The cases read across tiles.

### sun/noaa.ts (22)

Lines (\* = no coverage): 35 Arith, 36 Arith, 36 Arith, 37 Arith, 37 Arith, 37 Arith, 39 Arith, 39 Arith, 39 Arith, 39 Arith, 40 Arith, 40 Arith, 41 Arith, 43 Arith, 44 Arith, 44 Arith, 45 Arith, 57 Arith, 61 Arith, 62 Arith, 99 Cond, 99 Eq

The surviving Arith mutants sit in the small higher-order terms of the NOAA series (t is about 0.26, so the change is below 1e-4 degrees). A unit test with a tolerance cannot see them; only the cases with their tight tolerance can. Equivalent at the tolerance of the unit tests.

### geo/coord-parse.ts (19)

Lines (\* = no coverage): 38 Eq, 60 Cond, 60 Logic, 60 Cond, 60 Cond, 77 Cond, 79 Cond, 79 Logic, 79 Cond, 88 Logic, 88 Cond, 88 Cond, 89 Cond, 91 Cond, 92 Str\*, 92 Str\*, 92 Str\*, 92 Str\*, 95 Str

Missing tests: error-message strings and alternative separators of SRCH-22/23; the cases of coordinate parsing cover most.

### time/zone.ts (17)

Lines (\* = no coverage): 23 Cond, 59 Bool, 80 Cond, 80 Str, 81 Meth, 83 Cond, 87 Arith\*, 125 Unary, 125 Arith, 125 Unary, 125 Arith, 126 Arith, 127 Cond, 143 Arith, 143 Meth, 143 Arrow, 153 Cond

A missing test for the DOM-16 gap and repeat search steps (Arith, Cond); the cases for DST days cover them.

### overlay/check.ts (16)

Lines (\* = no coverage): 28 Arith, 28 Arith, 28 Arith, 29 Meth, 29 Arith, 32 Cond, 55 Cond, 55 Eq, 55 Upd, 59 Cond, 59 Logic, 59 Cond, 59 Cond, 61 Cond, 62 Call, 72 Arith

A missing test of the random cell choice of DEBUG-7 (Arith, Cond); the random source makes several of these hard to pin.

### horizon/sun-envelope.ts (15)

Lines (\* = no coverage): 44 Cond, 44 Eq, 48 Eq, 51 Arith, 53 Arith, 54 Eq, 54 Arith, 54 Eq, 54 Arith, 55 Cond, 67 Eq, 70 Eq, 71 Arith, 71 Arith, 71 Arith

Bin-edge comparisons and Arith in the envelope over all dates; a missing test at bin edges. Several (Eq at bin ends) look equivalent.

### time/day.ts (10)

- 34 Regex: `/(\d{4})-(\d{2})-(\d{2})$/`
- 34 Regex: `/^(\d{4})-(\d{2})-(\d{2})/`
- 35 Cond: `false`
- 38 Logic: `back.year === d.year && back.month === d.month || `
- 38 Cond: `true`
- 38 Logic: `back.year === d.year || back.month === d.month`
- 38 Cond: `true`
- 38 Cond: `true`
- 38 Cond: `true`
- 114 Arith: `stepCount(day, stepMinutes) + 1`

Two Regex mutants (anchors) and window rules; a missing test of malformed dates.

### elevation/terrarium.ts (10)

- 31 Cond: `false`
- 31 Logic: `(width !== size || height !== size) && data.length`
- 31 Cond: `false`
- 31 Logic: `width !== size && height !== size`
- 31 Cond: `false`
- 31 Cond: `false`
- 31 Cond: `false`
- 31 Arith: `size * size / 4`
- 31 Arith: `size / size`
- 36 Eq: `u <= MIN_UNITS`

A missing test at the extreme colour values of the decoding (Cond, Logic).

### overlay/step.ts (10)

- 180 Block (no coverage): `{}`
- 182 Cond (no coverage): `false`
- 182 Eq (no coverage): `i <= n`
- 182 Eq (no coverage): `i >= n`
- 182 Upd (no coverage): `i--`
- 472 Upd (no coverage): `this.nextCell++`
- 573 Cond (no coverage): `true`
- 573 Cond (no coverage): `false`
- 573 Eq (no coverage): `tanE >= slope`
- 573 Eq (no coverage): `tanE <= slope`

Loop and bound mutants of one step; a missing test, reachable by the cases of the overlay.

### geo/sphere.ts (9)

- 32 Arith: `Math.sin(φ1) * Math.cos(φ2) / Math.cos(dλ)`
- 34 Eq: `deg <= 0`
- 35 Cond: `false`
- 35 Logic: `n >= 360 && n === 0`
- 35 Cond: `false`
- 35 Eq: `n > 360`
- 35 Cond: `false`
- 47 Arith: `Math.cos(φ1) * Math.sin(δ) / Math.cos(θ)`
- 50 Arith: `λ2 / DEG - 180`

Arith and Eq in haversine and bearing; equivalent or tiny at the tolerances of the unit tests, a missing test at the poles and the antimeridian.

### horizon/profile.ts (9)

- 51 Cond: `false`
- 51 Bool: `false`
- 53 Eq: `upper < lower`
- 53 Obj: `{}`
- 53 Bool: `false`
- 85 Call: `;`
- 107 Str: `''`
- 107 Arith: `i / AZIMUTH_STEP_DEG`
- 113 Cond: `false`

A missing test of the DOM-25 interpolation between grid azimuths.

### overlay/day.ts (9)

- 84 Str (no coverage): `''`
- 120 Cond: `true`
- 128 Arrow: `() => undefined`
- 132 Eq: `d <= n`
- 178 Block (no coverage): `{}`
- 180 Arr (no coverage): `[]`
- 180 Meth (no coverage): `Math.max(start + day.spec.stepMinutes * MINUTE_MS,`
- 180 Arith (no coverage): `start - day.spec.stepMinutes * MINUTE_MS`
- 180 Arith (no coverage): `day.spec.stepMinutes / MINUTE_MS`

A missing test of the kept-days reuse (SHADE-14).

### time/text.ts (6)

- 20 Eq: `minutes <= 0`
- 20 Str: `""`
- 25 Arith: `at - offsetAt(zone, at)`
- 67 Str (no coverage): `"Stryker was here!"`
- 67 Str (no coverage): `"Stryker was here!"`
- 68 Str: `""`

Missing tests of the offset and minute texts (Str, Eq).

### overlay/resolution.ts (4)

- 11 Obj (no coverage): `{}`
- 12 Obj (no coverage): `{}`
- 13 Obj (no coverage): `{}`
- 14 Obj (no coverage): `{}`

Four Obj mutants of the preset table: a missing test of the table values.

### sun/refraction.ts (2)

- 22 Cond: `true`
- 22 Eq: `geometricDeg >= 0`

Not examined in detail: boundary and operator mutants, most likely a missing test of an exact boundary; some may be equivalent.

### geo/coord-format.ts (2)

- 14 Eq: `units <= 0n`
- 30 Eq: `tenths <= 0n`

Not examined in detail: boundary and operator mutants, most likely a missing test of an exact boundary; some may be equivalent.

### sunshine/periods.ts (2)

- 32 Cond: `false`
- 65 Cond: `true`

Not examined in detail: boundary and operator mutants, most likely a missing test of an exact boundary; some may be equivalent.

### elevation/dem-field.ts (2)

- 23 Meth: `[...new Set(tiles)]`
- 27 Block (no coverage): `{}`

Not examined in detail: boundary and operator mutants, most likely a missing test of an exact boundary; some may be equivalent.

### sun/text.ts (1)

- 15 Str (no coverage): `""`

Not examined in detail: boundary and operator mutants, most likely a missing test of an exact boundary; some may be equivalent.

### sun/events.ts (1)

- 37 Eq: `pieces.values[0] as number > HORIZON_GEOMETRIC_DEG`

Not examined in detail: boundary and operator mutants, most likely a missing test of an exact boundary; some may be equivalent.

### geo/mercator.ts (1)

- 60 Arith: `n + 1`

Not examined in detail: boundary and operator mutants, most likely a missing test of an exact boundary; some may be equivalent.

### sunshine/state.ts (1)

- 20 Cond: `false`

Not examined in detail: boundary and operator mutants, most likely a missing test of an exact boundary; some may be equivalent.

### elevation/ground.ts (1)

- 15 Cond: `true`

Not examined in detail: boundary and operator mutants, most likely a missing test of an exact boundary; some may be equivalent.

### horizon/reach.ts (1)

- 14 Eq: `a <= 0`

Not examined in detail: boundary and operator mutants, most likely a missing test of an exact boundary; some may be equivalent.

### overlay/grid.ts (1)

- 117 Unary (no coverage): `+1`

Not examined in detail: boundary and operator mutants, most likely a missing test of an exact boundary; some may be equivalent.

### overlay/image.ts (1)

- 160 Call (no coverage): `;`

Not examined in detail: boundary and operator mutants, most likely a missing test of an exact boundary; some may be equivalent.

## Decisions (PROJ-14)

- **Unit suite only, not the cases.** The case runner has a fixed limit of 300 s per case
  (`test/cases/cases.run.ts`, not ours to change). Under Stryker's instrumentation on the shared
  machine `ref-58-overlay` exceeded it, so the initial dry run failed. The cases are therefore not
  run against mutants; mutants that only the cases would kill show as survivors.
- **`inPlace: true`.** The tests read `../spec/testdata` by a relative path, which Stryker's sandbox
  copy breaks. Stryker then rewrites the sources of the working tree (adds `// @ts-nocheck` and
  instrumentation to all files). Run it only in a throw-away clone, never in a worktree that is
  committed from: a first version of the config was committed with that header and had to be fixed.
- **Timeouts.** Dry run limit 30 minutes (the dry run takes about 2.5 minutes), mutant timeout
  20 s plus 3 times the measured time.

## To resume

Not needed for this generation. To run again: in a throw-away clone (Stryker rewrites its sources in
place), `web/scripts/mutation-by-folder.sh` runs the folders one after the other and skips a folder
whose JSON exists; `MUTATE_DIR=<folder> npm run test:mutation` runs one.
