# Cases

The cases of TEST-4: the calculations of `spec/SPEC.md` checked against the reference values of
Appendix B. Each folder `spec/cases/<name>/` holds one case, `case.toml`, and its `NOTES.md`. They were
written from Appendix B and the rules alone, before any implementation existed. Once approved they
are locked (TEST-5): agents never change them (PROJ-6).

This README defines the case kinds: what a runner computes for each, the fields of `[input]`,
`[expected]` and `[tolerance]`, and how each value is compared. Section 4 lists the cases.

Every reference value of Appendix B has at least one case, except:

- B.9 (plausibility horizons): informative, a smoke test whose results the generation report lists
  (TEST-4, 9.5);
- "Regression values (unverified)" and "Not usable as oracles": not oracles (TEST-4).

Appendix B has no REF-23, REF-24 or REF-66.

## 1 The case file

`case.toml` holds these fields, in this order:

| Field | Type | Meaning |
| --- | --- | --- |
| `ref` | string | The reference value of Appendix B, e.g. `"REF-60"`; `""` for a case added by a generation (TEST-4). |
| `description` | string | One line. |
| `rules` | array of strings | The ids of the rules the case proves. |
| `kind` | string | One of the kinds of section 3. A kind the runner does not know fails the case (TEST-4). |
| `dem` | array of strings | The tile sets of B.11 the case reads; `[]` when it reads none (2.4). |
| `platforms` | array of strings, optional | Some of `"android"`, `"ios"`, `"web"`; omitted means all three. Every case here runs on all three platforms: no rule it proves is limited to some of them. |
| `[input]` | table | The kind's input. |
| `[expected]` | table | The expected values. Only the fields present are checked. |
| `[tolerance]` | table | The tolerances. A field of `[expected]` without a tolerance here is compared exactly (2.7). The table may be empty. |

TOML comments (`# …`) in a case are explanations and carry no data. `NOTES.md` says how the expected
values follow from the input and the oracle that Appendix B names, which readings the case writer
took where Appendix B or the rules leave something open, and which wrong implementations the case
catches. The runner does not read it.

## 2 Conventions of all kinds

### 2.1 Units and names

- Latitudes and longitudes in decimal degrees, north and east positive (DOM-1). Azimuths in degrees,
  0° = north, clockwise (DOM-31).
- A field's unit is the last part of its name: `_deg` degrees, `_m` metres, `_km` kilometres, `_pt`
  points of DOM-31, `_minutes`, `_seconds`, `_hours`, `_px` pixels, `_percent` percent. `lat` and `lon`
  are degrees.
- `lat_dms` and `lon_dms` give a latitude or longitude as `[degrees, minutes, seconds]`, all
  non-negative, north and east; the value is degrees + minutes / 60 + seconds / 3600.
- `zoom` is the map zoom of DOM-5 (a float) in the kinds `overlay` and `map-scale`, and the DEM zoom
  of DOM-8 (an integer) in the kind `elevation`.

### 2.2 Points

A kind that takes one position reads `lat` and `lon`. A case that checks several positions with the
same other input holds `points = [[lat, lon], …]` instead; then every field of `[expected]` holds a
list with one value per point, in the same order, and each tolerance applies to every element.

### 2.3 Dates, times and zones

- `zone` is an IANA time zone id. It is the device's time zone of DOM-15 for the whole computation:
  every time of the case, in the input and in the expected values, is a wall-clock time of this
  zone, and the selected day (DOM-17) is built in it. TEST-4 lets a runner replace the device's
  time zone with the case's: the runner computes as the app does when the device (on the web, the
  browser) is set to this zone, whatever the zone of the machine that runs the tests.
- `date` is the selected date (DOM-16) as `YYYY-MM-DD`.
- A time is a string `HH:MM` or `HH:MM:SS` (24-hour clock) on the case's `date` in `zone`, optionally
  followed by a space and the UTC offset in effect, written as DOM-18 writes offsets: `UTC`,
  `UTC+1`, `UTC+2`, `UTC+9`, `UTC+5:30`. With an offset, the time names the instant at which the
  zone's clock shows that time at that offset. Without one, the time must occur exactly once on that
  date in the zone. A time that does not exist in the zone on that date, an offset that the zone
  does not have at that time, or a time without offset that occurs twice makes the case malformed,
  and a malformed case fails. `24:00` names the end of the selected day (the next midnight, DOM-17).
- Every time is compared as an instant on the real timeline: an event of the wrong day, or the
  wrong offset, fails even when its clock time looks close.

### 2.4 Elevation data

- `dem` names tile sets of B.11. The runner serves exactly the tiles whose row in
  `spec/testdata/manifest.csv` names one of these sets in its `sets` column, through the interface
  by which the app obtains a DEM tile: a row with status 200 is answered with the file
  `spec/testdata/mapterhorn/<z>/<x>/<y>.webp`, unchanged; a row with status 404 is answered with a
  404, as B.11 requires. "A test that asks for a tile outside the sets that its case names in `dem`
  MUST fail" (B.11), also when the tile belongs to another set. No request reaches the network
  (TEST-6). The decoding, the zoom fallback and every computation on the tiles are the app's own
  code.
- "Each case starts with empty tile caches" (TEST-4): no tile kept in memory or storage (OFF-1) from
  an earlier case or run is used. The checks on tiles (this section, and `shade5_tiles_only` of the
  kind `overlay`) count tile reads: every tile the computation reads, whether the runner serves it or
  a cache filled earlier in the same case does, not only the requests that would reach the network.
- With `dem = []` the runner serves no pinned tile, and every DEM tile request fails the case, except
  where the input supplies the data itself (a synthetic tile or sampled pixels, kind `elevation`) or the kind records the requests (`elevation`, field `tiles`).

### 2.5 Synthetic terrain

B.6 defines the synthetic terrain of its analytic values. TEST-4 lets a runner "replace the elevation
source […] with those that the case's input gives", and B.6 says how: the terrain "replaces only the
source of ground heights: at every DEM zoom, the ground height at a position P is the one defined
here instead of the bilinear interpolation of tiles (DOM-8), and no tile is read. Everything else is
computed as the rules say, including the height bound H of DOM-25 at each observer's position." A
case on synthetic terrain has `dem = []` and a table `[input.terrain]` that writes B.6's row in
these fields; every term is B.6's.

The anchor is the case's `lat`, `lon`: the observer in the kinds `horizon` and `point-state`, the map
centre in the kind `overlay`. d and θ are the great-circle distance and the initial bearing from the
anchor to P (DOM-3), and n is the distance of P north of the anchor, (latitude of P − latitude of the
anchor) × 111 194.93 m per degree.

| Field | Type | Meaning (B.6) |
| --- | --- | --- |
| `ground_m` | float, m | The anchor's ground: the height where d < 5 m. The eye h_eye is 1.7 m above it (HOR-2). B.6's default is 500 m; the cases always write it. |
| `plain_m` | float, m, optional | The plain: the height of every position that no other entry holds. Default: `ground_m`, the anchor's ground height. |
| `sectors` | array of inline tables, optional | Sectors, in the row's order: `from_m` ≤ d < `to_m`, and θ from `azimuth_from_deg` clockwise to `azimuth_to_deg`, both included. Each has exactly one height: `height_m` (absolute), `above_eye_m` (h_eye + the value), or `elevation_deg` = α, which stands for the height h_eye + d × tan α + d² × (1 − k) / (2R) at which terrain at distance d appears at α from the anchor's eye (HOR-3, DOM-3). |
| `bands` | array of inline tables, optional | Bands: `north_from_m` ≤ n < `north_to_m`, at every longitude, with `height_m`. |
| `missing` | array of inline tables, optional | Sectors of missing heights (`from_m`, `to_m`, `azimuth_from_deg`, `azimuth_to_deg`, no height): a position there has no height and "behaves as a position in an unavailable tile (DOM-10, HOR-6)". |

Precedence (B.6): missing heights first, then the anchor's ground, then the first sector that holds
P, then a band, then the plain. If the app's code asks for a DEM tile in a case on synthetic
terrain, the runner does not answer it and the case fails (2.4): B.6 says that no tile is read.
B.6 makes every sector and band at least 100 m deep, so the expected values do not depend on where
the app's samples fall.

### 2.6 Synthetic sun

TEST-4 lets a runner replace the sun position with the case's input. B.6: "A synthetic sun is an
azimuth and an upper edge (DOM-22) given directly, instead of the sun position at an instant (SUN-1,
DOM-21); in an overlay it is the sun of SHADE-2's reference point, used for every cell." A case writes
it as `sun_azimuth_deg` (float, degrees) and `upper_edge_deg` (float, or a list of floats in the kind
`point-state`, degrees); the runner gives them to the app's state code. A case has either a
synthetic sun or a date, time(s) and zone.

### 2.7 Comparison

- Number: passes when |computed − expected| ≤ t, where t is the `[tolerance]` entry of the same name,
  in the field's unit, or 0 when there is none ("exact"). Every numeric comparison allows a further
  10⁻⁹ of the field's unit, for binary floating point only (e.g. 100 + 1.7 against 101.7).
- `<field>_below` and `<field>_above`: an asymmetric tolerance; passes when expected − below ≤
  computed ≤ expected + above.
- `<field>_percent`: a relative tolerance; passes when |computed − expected| ≤ |expected| × p / 100.
- Azimuths (`azimuth_deg`): the difference is taken around the circle (359.9° and 0.1° are 0.2°
  apart).
- Times: as instants (2.3), with the tolerance in the unit its name gives (`_minutes`, `_seconds`).
- Strings, booleans and integers: exactly equal; strings code point by code point.
- Lists: the same length, compared element by element in order, each element with the field's
  tolerance, unless the kind calls the field a set (order then does not matter, and duplicates do not
  occur). With `points` (2.2), a set-valued field holds one set per point, in the order of the
  points.
- A kind's own comparison for a field overrides these rules for that field: `min_period_count`
  (`sun-periods`) and `min_point_agreement_percent` (`overlay`) pass when the computed value is at
  least the expected one, and the `…_between` windows of `sun-events` when the event lies within
  them.
- A field of `[expected]` that the kind does not define, or that the runner cannot compute, fails the
  case. Fields the kind defines but `[expected]` omits are not checked.

### 2.8 Result

A case passes when every field of `[expected]` passes. It fails when any field fails, when its kind or
a field of its input is unknown, when it is malformed (2.3), when it reads a tile outside its `dem`
(2.4), or when it reaches the network. A failing case is reported with the computed and the expected
value of every field that failed; a case is never skipped (TEST-7).

A result outside the tolerance means that the implementation disagrees with the reference value of
Appendix B. The case is not changed (PROJ-6, TEST-5): the implementation is fixed, or, where the agent
holds that the spec supports its result, the generation report names the conflict as PROJ-2 says,
quoting the rule and giving the computed and the expected values, and the check stays red.

## 3 Kinds

Each kind is computed by the code that the app uses, not by a copy (TEST-4). "Computes" names the
rules whose result is compared.

### 3.1 `sun-position`

Computes, for a position and an instant, the sun position of DOM-20 (SUN-1), the apparent elevation
of DOM-21 and the threshold "above the horizon" of DOM-23. Cases: REF-1 to REF-7.

- Input: `lat`, `lon`, `date`, `time`, `zone`.
- Expected (any of):
  - `azimuth_deg` (float): the azimuth of the sun's centre, in [0°, 360°);
  - `elevation_deg` (float): the apparent elevation (DOM-21), the elevation the app shows;
  - `geometric_elevation_deg` (float): the geometric elevation h (DOM-20);
  - `refraction_deg` (float): `elevation_deg` − `geometric_elevation_deg`;
  - `elevation_below_zero` (boolean): the apparent elevation is below 0°;
  - `above_horizon` (boolean): the geometric elevation is at or above −0.833° (DOM-23).
- Tolerance: an entry per numeric field, in degrees.

### 3.2 `sun-events`

Computes the sun events of the selected day (SUN-4), the day length (SUN-5) and the whole-day class,
for an observer at sea level without terrain (DOM-23). Cases: REF-8 to REF-20.

- Input: `lat`, `lon`, `date`, `zone`.
- Expected (any of):
  - `civil_dawn`, `sunrise`, `sunset`, `civil_dusk` (string): the first occurrence within the selected
    day (DOM-17): a time (2.3), compared within `event_minutes`; or `"present"`: the event occurs
    within the day, its time is not checked; or `"absent"`: it does not occur within the day (SUN-4);
  - `civil_dawn_between`, `sunrise_between`, `sunset_between`, `civil_dusk_between` (array of two
    times, 2.3): the event occurs within the day, and its first occurrence, rounded to the nearest
    minute as the app shows it (DOM-33), lies from the first time to the second, both included, each
    end widened by `event_minutes` (SUN-4's ±2 min for REF-20's windows, B.2);
  - `day_length_minutes` (number): the day length of SUN-5, in minutes;
  - `whole_day` (string): `"above"` or `"below"` when neither sunrise nor sunset occurs and the sun is
    above or below the horizon all day (SUN-4), `"neither"` otherwise;
  - `order` (array of event names): these events occur within the day, and their first occurrences
    lie in this chronological order.
- Tolerance: `event_minutes` (applies to each event given as a time, and widens each `…_between`
  window at both ends), `day_length_minutes`.

### 3.3 `day-steps`

Computes the selected day (DOM-17) and its steps (DOM-19) for a date and zone. Cases: REF-22.

- Input: `date`, `zone`, `step_minutes` (array of integers, each a step size of DOM-19).
- Expected: `day_length_hours` (number): the length of the day on the real timeline;
  `step_counts` (array of integers): the number of steps of the day, one per entry of `step_minutes`.
- Tolerance: none; exact.

### 3.4 `sun-periods`

Computes the sun periods of the selected day at a position (PSUN-6, PSUN-7): every maximal interval
within the day in which the sunshine state of PSUN-2 and PSUN-3 is sun, from the position's horizon
profile (HOR-1 to HOR-8, from the tiles of `dem`) or from a synthetic profile. Cases: REF-21, REF-60 to
REF-63, REF-67 to REF-71, REF-81, REF-82.

- Input: `lat`, `lon`, `date`, `zone`; and either `dem` with the position's tiles, or `horizon_deg`
  (float): a synthetic profile, complete, with this angle at every grid azimuth of HOR-1 (B.3,
  REF-21), given to the app's sun-period code in place of a computed profile, as TEST-4 lets a
  runner replace the horizon profile (then `dem = []` and no terrain is read).
- Expected (any of):
  - `periods` (array of `[start, end]` time pairs, 2.3): the periods in chronological order; `[]` for
    none. A period that ends at the end of the day ends at the next midnight. An unknown result
    (PSUN-7) matches no list;
  - `min_period_count` (integer): the periods are known and there are at least this many.
- Tolerance:
  - `boundary_minutes` or `boundary_seconds`: the largest difference allowed between a computed and
    an expected boundary;
  - `sliver_minutes`: PSUN-8's allowance for short periods and short gaps, defined below.
- Matching of `periods`. Without `sliver_minutes`, the computed and the expected list must have the
  same number of periods, and the i-th computed period's start and end must each lie within the
  boundary tolerance of the i-th expected period's start and end. With `sliver_minutes` = s, the two
  lists also match when they can be made to match that way by applying to either list, any number
  of times, these two steps (PSUN-8: "a period shorter than 5 min in either result MAY be absent from
  the other, and a gap of shade shorter than 5 min in either result MAY be absent from the other"):
  (a) remove a period shorter than s; (b) join two consecutive periods whose gap of shade is shorter
  than s into one period from the first's start to the second's end. Lengths and gaps are measured
  in the list being changed. The runner tries every combination; the lists are short.

### 3.5 `terrarium-decode`

Computes the height of a Terrarium-encoded pixel (DOM-8, ELEV-2). Cases: REF-25.

- Input: `rgb` (array of strings `#RRGGBB`): pixel colours, R, G and B as stored in the file.
- Expected: `heights_m` (array of floats), one per colour.
- Tolerance: `heights_m` (metres); none in the cases here: exact.

### 3.6 `elevation`

Computes the elevation at a position by DOM-8's bilinear interpolation at a DEM zoom, with the tiles
it needs (ELEV-5, ELEV-6, DOM-2, DOM-6). Cases: REF-26 to REF-42.

- Input: `lat` and `lon`, or `points` (2.2); `zoom` (integer): the DEM zoom (12 for ELEV-5). The data
  come from exactly one of:
  - the tiles of `dem`;
  - `tile_size_px` (integer S of DOM-8) and `tile_heights_m` (S rows from the top, each of S heights
    from the left): one synthetic tile 0/0/0 that covers the world, with `zoom = 0`; the runner gives
    the app's interpolation these heights and this tile size in place of a decoded tile (REF-26
    uses S = 2);
  - `samples` (array of inline tables `{ tile = "z/x/y", column, row, rgb = "#RRGGBB" }`, columns and
    rows 0–511 from the top left): pixels of pinned tiles copied into the case (REF-42). The runner
    serves the named tiles with these pixels in their colours and every other pixel at the sentinel
    `#BC1780` (15 383.5 m, the highest height that ELEV-2 decodes), so that reading any other pixel with a weight of 10⁻⁶ or more moves
    `elevation_m` by more than its tolerance and fails the case; other tiles are not served (2.4);
  - nothing (`dem = []` and no data field): the runner records the tiles that the app's elevation
    code needs for the position, either by calling the app's function that lists them or by answering
    every tile request with a synthetic tile of 0 m everywhere; no pinned tile is read.
- Expected (any of):
  - `elevation_m` (float): the elevation;
  - `known` (boolean): whether the elevation is known (ELEV-6);
  - `tiles` (array of keys `"z/x/y"`, a set): the tiles the elevation needs, `[]` when it requests none;
  - `sample_heights_m` (array of floats): the decoded heights of `samples`, in their order (DOM-8);
  - `fraction_east`, `fraction_south` (float): the weights of the bilinear interpolation, the
    fractional parts x − ⌊x⌋ and y − ⌊y⌋ of the position's global pixel coordinates of DOM-8 (REF-42).
- Tolerance: `elevation_m`, or `elevation_m_below` and `elevation_m_above`; `sample_heights_m`;
  `fraction_east`, `fraction_south` (dimensionless).

### 3.7 `horizon`

Computes the horizon of a position (DOM-24, DOM-25, HOR-1 to HOR-7) at one or more azimuths, and the
eye height (HOR-2). Cases: REF-43 to REF-49, REF-51, REF-56.

- Input: `lat`, `lon` (the observer, which also decides H of DOM-25); the terrain, synthetic
  (`[input.terrain]`, 2.5) or from `dem`; and `azimuth_deg`: a float, the horizon at this azimuth,
  taken between grid azimuths as PSUN-3 says; or an array of floats, and then every field of
  `[expected]` except `eye_m` holds one value per azimuth, in the same order (as with `points`, 2.2).
  `azimuth_deg` is not needed when only `eye_m` is expected.
- HOR-5 lets a profile stop early where the sun never reaches, and record there only that the sun is
  always blocked or that terrain cannot block it. "A horizon is checked at the azimuths the row
  names, where the sun reaches the expected angle on some day of the year (HOR-5)" (B.6); there the
  profile must hold the angle within the tolerance.
- Expected (any of):
  - `angle_deg` (float): the horizon angle (HOR-1); for an incomplete azimuth, its lower bound (HOR-6);
  - `complete` (boolean): whether the azimuth is complete (DOM-25, HOR-7);
  - `lower_deg`, `upper_deg` (float): the lower and upper bounds (HOR-6, HOR-7);
  - `eye_m` (float): the eye height (HOR-2).
- Tolerance: an entry per numeric field, in degrees or metres.

### 3.8 `height-bound`

Computes the height bound H of DOM-25 and HOR-7 at a position. Cases: REF-52.

- Input: `lat`, `lon`, or `points`.
- Expected: `height_bound_m` (float).
- Tolerance: none; exact.

### 3.9 `point-state`

Computes the sunshine state at the crosshair at an instant (PSUN-2, PSUN-3, DOM-26): the sun's upper
edge (DOM-22) against the horizon of the position at the sun's azimuth. Cases: REF-50, REF-51, REF-58,
REF-59, REF-83.

- Input: `lat`, `lon`; the terrain, synthetic (2.5) or from `dem` (then the profile of HOR-1 to HOR-8);
  and either `date`, `times` (array of times, 2.3) and `zone`, or a synthetic sun (2.6) with
  `upper_edge_deg` as a list.
- Expected: `states` (array of strings `"sun"`, `"shade"` or `"unknown"`): one per entry of `times` or
  `upper_edge_deg`.
- Tolerance: none; exact.

### 3.10 `overlay`

Computes the `Sun & shade` overlay of one instant (SHADE-1 to SHADE-5): the cells of the visible area
(DOM-13) of a map view with the given centre, map zoom and size, with the cell size of the given shade
resolution (SHADE-15), each with its sample point and its state. The overlay is computed afresh for
this view, without results of earlier areas (SHADE-14), and only for the given instant, not for the
whole day (SHADE-12). Cases: REF-50, REF-53 to REF-55, REF-58, REF-59, REF-64, REF-65.

- Input: `lat`, `lon` (the map centre, the selected location); `zoom` (map zoom, DOM-5); `width_pt`,
  `height_pt` (the map's size, DOM-13); `resolution` (`"Fast"`, `"Normal"` or `"Detailed"`, SHADE-15);
  the terrain, synthetic (2.5, anchored at the map centre) or from `dem`; and either `date`, `time` and
  `zone`, or a synthetic sun (2.6). The views are those that Appendix B gives: B.6's "400 × 850 pt
  map view at map zoom 12, `Normal`, centred on the anchor", and B.7's view of REF-58.
- Expected (any of):
  - `centre_cell` (string): the state of the cell that contains the map centre (on a shared edge,
    of every cell that contains it);
  - `all_cells` (string): the state of every cell;
  - `known_cells` (string): the state of every cell whose sample-point ground height is known;
  - `regions` (array of inline tables `{ north_from_m, north_to_m, state }`): every cell whose sample
    point's northward distance n from the map centre's parallel (as in 2.5) satisfies north_from_m ≤
    n < north_to_m has this state; an omitted bound is unbounded;
  - `min_point_agreement_percent` (float): at least this share of all cells, in percent, have the
    state that the point sunshine state (PSUN-2, from the horizon of HOR-1 to HOR-8 at the cell's
    sample point) gives at the cell's sample point with the sun position that the cell used (SHADE-2,
    SHADE-6). Every cell is checked; "for each, a runner MAY trace only the two grid azimuths around
    the sun's azimuth that PSUN-3 uses" (B.7, REF-65);
  - `shade5_tiles_only` (boolean): every DEM tile that the computation reads (2.4) is one that
    SHADE-5 allows: of zoom z_v (SHADE-3) and covering the computed area grown on every side by one
    cell side and by one pixel of zoom z_v, or the coarser tile that replaces such a tile (ELEV-4).
- Tolerance: `edge_cells` (integer): for `regions`, cells whose sample point lies within this many cell
  sides (the cell size of the resolution in pt × the metres per pt at the map centre, DOM-5) of a
  region's bound are not checked.

### 3.11 `map-scale`

Computes the scale of the map (DOM-5) at the centre of a view and the view's width on the ground, as
SHADE-1 measures cells. Cases: REF-57.

- Input: `lat`, `lon` (map centre), `zoom` (map zoom), `width_pt`, `height_pt`.
- Expected: `m_per_pt` (float): metres on the ground per pt at the centre's latitude (DOM-5);
  `width_km` (float): `width_pt` × `m_per_pt` / 1000.
- Tolerance: `m_per_pt_percent`, `width_km_percent`, or absolute entries of the same names.

### 3.12 `wgs84-to-lv95`

Computes the Swiss grid LV95 coordinates of a position with swisstopo's approximate formulas (MAP-10)
and whether LV95 is defined there (DOM-1: its area of use, bounds included). Cases: REF-72, REF-73,
REF-76.

- Input: `lat` and `lon`, or `lat_dms` and `lon_dms` (2.1), or `points`.
- Expected: `e_m`, `n_m` (float): easting and northing in metres, unrounded; `defined` (boolean).
- Tolerance: `e_m`, `n_m` in metres.

### 3.13 `lv95-to-wgs84`

Computes the WGS84 position of LV95 coordinates with swisstopo's approximate formulas (SRCH-24). Cases:
REF-74, REF-75.

- Input: `e_m`, `n_m` (float).
- Expected: `lat`, `lon` (float, degrees).
- Tolerance: `lat`, `lon` in degrees.

### 3.14 `coordinate-text`

Computes the text of a position in one of the coordinate formats of MAP-10, as the app writes it.
Cases: REF-73, REF-77.

- Input: `lat`, `lon`; `format`: the name of the `Coordinates` setting, `"Decimal"`,
  `"Degrees, minutes, seconds"` or `"Swiss grid LV95"`.
- Expected: `text` (string).
- Tolerance: none; exact.

### 3.15 `coordinate-search`

Recognises search texts as coordinates (SRCH-22, SRCH-23) and computes their position, converting LV95
by SRCH-24. Cases: REF-78, REF-79.

- Input: `texts` (array of strings, as typed).
- Expected: `positions` (array of `[lat, lon]`, one per text). Every text must be recognised as
  coordinates; a text searched as a name fails the case.
- Tolerance: `positions`: degrees, applied to each latitude and longitude.

### 3.16 `distance`

Computes the great-circle distance of DOM-3 (haversine, R = 6371 km), as SRCH-15 uses it. Cases:
REF-80.

- Input: `from` (`[lat, lon]`), `to` (array of `[lat, lon]`).
- Expected: `distances_m` (array of floats), one per entry of `to`.
- Tolerance: `distances_m` in metres.

## 4 Cases

| Case | Reference value | Kind | `dem` | Description |
| --- | --- | --- | --- | --- |
| `ref-1` | REF-1 | `sun-position` | – | Sun position at Interlaken at noon on 21 December |
| `ref-2` | REF-2 | `sun-position` | – | Sun position at Interlaken on a summer afternoon in summer time |
| `ref-3` | REF-3 | `sun-position` | – | Apparent and geometric elevation of the sun just above the horizon |
| `ref-4` | REF-4 | `sun-position` | – | No refraction below 0°: apparent equals geometric elevation |
| `ref-5` | REF-5 | `sun-position` | – | Sun position at Interlaken in the middle of the night |
| `ref-6` | REF-6 | `sun-position` | – | Sun above the horizon although its shown elevation is negative |
| `ref-7` | REF-7 | `sun-position` | – | Sun below the horizon six minutes earlier |
| `ref-8` | REF-8 | `sun-events` | – | Civil dawn, sunrise, sunset and civil dusk at Interlaken on 21 June |
| `ref-9` | REF-9 | `sun-events` | – | Civil dawn, sunrise, sunset and civil dusk at Interlaken on 21 December |
| `ref-10` | REF-10 | `sun-events` | – | Sunrise and sunset at Interlaken at the March equinox |
| `ref-11` | REF-11 | `sun-events` | – | Sunrise and sunset at Interlaken at the September equinox |
| `ref-12` | REF-12 | `sun-events` | – | Sunrise and sunset on the day the clocks go forward |
| `ref-13` | REF-13 | `sun-events` | – | Sunrise and sunset on the day the clocks go back |
| `ref-14` | REF-14 | `sun-events` | – | Sunrise and sunset in Tokyo, in the device zone Asia/Tokyo |
| `ref-15` | REF-15 | `sun-events` | – | Day length at Interlaken on 21 June |
| `ref-16` | REF-16 | `sun-events` | – | Day length at Interlaken on 21 December |
| `ref-17` | REF-17 | `sun-events` | – | Midnight sun at Longyearbyen: no events, above the horizon all day |
| `ref-18` | REF-18 | `sun-events` | – | Polar night at Longyearbyen: no events, below the horizon all day |
| `ref-19` | REF-19 | `sun-events` | – | Tromsø on 16 May: a sunrise but no sunset |
| `ref-20` | REF-20 | `sun-events` | – | Tromsø on 17 May: a sunset before the sunrise of the same day |
| `ref-21` | REF-21 | `sun-periods` | – | One sun period above a constant 10° horizon at Interlaken on 21 December |
| `ref-22-fall-back` | REF-22 | `day-steps` | – | Day window and its steps on the day the clocks go back |
| `ref-22-spring-forward` | REF-22 | `day-steps` | – | Day window and its steps on the day the clocks go forward |
| `ref-22-winter` | REF-22 | `day-steps` | – | Day window and its steps on an ordinary winter day |
| `ref-25` | REF-25 | `terrarium-decode` | – | Terrarium decoding of three colours |
| `ref-26` | REF-26 | `elevation` | – | Bilinear interpolation at pixel centres on a synthetic 2 × 2 tile |
| `ref-27-antimeridian` | REF-27 | `elevation` | – | Tiles needed at and near the 180° meridian |
| `ref-27-beyond-limit` | REF-27 | `elevation` | – | No tile and an unknown elevation beyond the Web-Mercator limit |
| `ref-27-tiles` | REF-27 | `elevation` | – | Zoom-12 tiles that the elevation at a point needs |
| `ref-28` | REF-28 | `elevation` | T-ELE | Zoom-12 elevation: Interlaken (Höhematte), flat |
| `ref-29` | REF-29 | `elevation` | T-ELE | Zoom-12 elevation: Kleine Scheidegg, pass |
| `ref-30` | REF-30 | `elevation` | T-ELE | Zoom-12 elevation: Lauterbrunnen valley, where four tiles meet |
| `ref-31` | REF-31 | `elevation` | T-ELE | Zoom-12 elevation: Jungfrau summit |
| `ref-32` | REF-32 | `elevation` | T-ELE | Zoom-12 elevation: Eiger summit |
| `ref-33` | REF-33 | `elevation` | T-ELE | Zoom-12 elevation: Finsteraarhorn summit |
| `ref-34` | REF-34 | `elevation` | T-ELE | Zoom-12 elevation: Sample point, slope 0° |
| `ref-35` | REF-35 | `elevation` | T-ELE | Zoom-12 elevation: Lauterbrunnen |
| `ref-36` | REF-36 | `elevation` | T-ELE | Zoom-12 elevation: Grindelwald |
| `ref-37` | REF-37 | `elevation` | T-ELE | Zoom-12 elevation: Mürren |
| `ref-38` | REF-38 | `elevation` | T-ELE | Zoom-12 elevation: Sample point, slope 12° |
| `ref-39` | REF-39 | `elevation` | T-ELE | Zoom-12 elevation: Sample point, slope 26° |
| `ref-40` | REF-40 | `elevation` | T-ELE | Zoom-12 elevation: Sample point, slope 41° |
| `ref-41` | REF-41 | `elevation` | T-ELE | Zoom-12 elevation: Sample point, slope 72° |
| `ref-42-interlaken` | REF-42 | `elevation` | – | Decoding, sample indexing and bilinear interpolation from four pinned pixels: Interlaken |
| `ref-42-jungfrau` | REF-42 | `elevation` | – | Decoding, sample indexing and bilinear interpolation from four pinned pixels: Jungfrau summit |
| `ref-42-kleine-scheidegg` | REF-42 | `elevation` | – | Decoding, sample indexing and bilinear interpolation from four pinned pixels: Kleine Scheidegg |
| `ref-42-tile-corner` | REF-42 | `elevation` | – | Decoding, sample indexing and bilinear interpolation from four pinned pixels: Tile corner in the Lauterbrunnen valley |
| `ref-43` | REF-43 | `horizon` | – | Horizon of a ridge 1000 m above the eye at 5 km, with curvature and refraction |
| `ref-44` | REF-44 | `horizon` | – | Horizon of a peak 4000 m above the eye at 100 km, with curvature and refraction |
| `ref-45` | REF-45 | `horizon` | – | Horizon of flat terrain seen from 1.7 m: the highest sample is about 5 km away |
| `ref-46` | REF-46 | `horizon` | – | The eye is 1.7 m above the ground |
| `ref-47` | REF-47 | `horizon` | – | A near ridge at 30° makes the horizon complete despite unavailable data at 40 km |
| `ref-48` | REF-48 | `horizon` | – | Incomplete horizon: lower bound 2°, upper bound from unavailable data at 20 km |
| `ref-49` | REF-49 | `horizon` | – | Incomplete horizon: terrain beyond the gap raises the lower bound |
| `ref-50-cell-sun` | REF-50 | `overlay` | – | Overlay cell with an incomplete horizon and the upper edge at 20.0°: sun |
| `ref-50-cell-unknown` | REF-50 | `overlay` | – | Overlay cell with an incomplete horizon and the upper edge at 5.0°: unknown |
| `ref-50-point` | REF-50 | `point-state` | – | Point sunshine with an incomplete horizon: sun above the upper bound, unknown between the bounds |
| `ref-51-horizon` | REF-51 | `horizon` | – | Upper bound of an incomplete horizon seen from an eye at 2500 m |
| `ref-51-point` | REF-51 | `point-state` | – | Point sunshine is sun above the upper bound 6.51° |
| `ref-52` | REF-52 | `height-bound` | – | Height bound H by region |
| `ref-53` | REF-53 | `overlay` | – | Shadow of an east-west ridge 1000 m high on a plain with the upper edge at 20° |
| `ref-54-shade` | REF-54 | `overlay` | – | Overlay cell under a peak 100 km towards the sun, upper edge 1.80°: shade |
| `ref-54-sun` | REF-54 | `overlay` | – | Overlay cell under a peak 100 km towards the sun, upper edge 2.00°: sun |
| `ref-55-shade` | REF-55 | `overlay` | – | Every cell of a flat plain is shade with the upper edge at -10.0° |
| `ref-55-sun` | REF-55 | `overlay` | – | Every cell of a flat plain is sun with the upper edge at 30.0° |
| `ref-56` | REF-56 | `horizon` | – | The lowest possible horizon: eye at 4812 m above ground at -1000 m |
| `ref-57` | REF-57 | `map-scale` | – | Ground width of a 400 pt wide map at zoom 12 at Lauterbrunnen |
| `ref-58-overlay` | REF-58 | `overlay` | T-INT-O | Overlay cell at the map centre at Interlaken on 21 December at 15:00: shade behind a peak |
| `ref-58-point` | REF-58 | `point-state` | T-INT | Point state at Interlaken on 21 December at 15:00: shade behind a peak |
| `ref-59-overlay` | REF-59 | `overlay` | T-INT-O | Overlay cell at the map centre at Interlaken on 21 December at 12:00: sun |
| `ref-59-point` | REF-59 | `point-state` | T-INT | Point state at Interlaken on 21 December at 12:00: sun |
| `ref-60` | REF-60 | `sun-periods` | T-INT | Interlaken has two sun periods on 21 December |
| `ref-61` | REF-61 | `sun-periods` | T-LAU | Lauterbrunnen has one short sun period on 21 December |
| `ref-62` | REF-62 | `sun-periods` | T-INT | Interlaken has one long sun period on 21 June |
| `ref-63` | REF-63 | `sun-periods` | T-VIG | Viganella has no sun period on 21 December |
| `ref-64-z12` | REF-64 | `overlay` | T-INT-O | Overlay at night: every known cell is shade, only the tiles SHADE-5 allows read (map zoom 12) |
| `ref-64-z17` | REF-64 | `overlay` | T-INT-O | Overlay at night: every known cell is shade, only the tiles SHADE-5 allows read (map zoom 17) |
| `ref-65` | REF-65 | `overlay` | T-LAU-O | Overlay cells agree with point sunshine at their sample points at Lauterbrunnen |
| `ref-67` | REF-67 | `sun-periods` | T-VIG | Viganella church has no sun period on 21 December, inside its sunless season |
| `ref-68` | REF-68 | `sun-periods` | T-BRI | Bristen hamlet has no sun period on 21 December, inside its sunless season |
| `ref-69` | REF-69 | `sun-periods` | T-VIC | Vicosoprano village has no sun period on 21 December, inside its sunless season |
| `ref-70` | REF-70 | `sun-periods` | T-RAT | Rattenberg centre has no sun period on 21 December, inside its sunless season |
| `ref-71` | REF-71 | `sun-periods` | T-RJU | Rjukan town has no sun period on 21 December, inside its sunless season |
| `ref-72` | REF-72 | `wgs84-to-lv95` | – | WGS84 to LV95: swisstopo's worked example |
| `ref-73-lv95` | REF-73 | `wgs84-to-lv95` | – | WGS84 to LV95 at Interlaken |
| `ref-73-text` | REF-73 | `coordinate-text` | – | LV95 text with apostrophes as thousands separators |
| `ref-74` | REF-74 | `lv95-to-wgs84` | – | LV95 to WGS84: swisstopo's reference point |
| `ref-75` | REF-75 | `lv95-to-wgs84` | – | LV95 to WGS84 at Interlaken |
| `ref-76` | REF-76 | `wgs84-to-lv95` | – | LV95 is defined only inside its area of use, bounds included |
| `ref-77` | REF-77 | `coordinate-text` | – | Degrees, minutes and seconds text of Interlaken |
| `ref-78` | REF-78 | `coordinate-search` | – | Degrees, minutes and seconds typed as search text |
| `ref-79` | REF-79 | `coordinate-search` | – | LV95 typed as search text, with separators and in either order |
| `ref-80` | REF-80 | `distance` | – | Great-circle distances from Interlaken to the Eiger and to Eigerstrasse |
| `ref-81` | REF-81 | `sun-periods` | T-VIG | Viganella has sun on 15 October, before its sunless season |
| `ref-82` | REF-82 | `sun-periods` | T-VIG | Viganella has sun on 23 February, after its sunless season |
| `ref-83` | REF-83 | `point-state` | – | Point sunshine where the sun reaches only low and the tiles beyond 3 km are unavailable: unknown, not shade |
