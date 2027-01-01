# Cases

The calculations of section 2 of `spec/SPEC.md`, each checked against expected values within a
tolerance. Each folder `spec/cases/<name>/` holds one case, `case.toml`, and its `NOTES.md`. The
cases are written from the spec and approved by the product owner. Only the product owner approves a
change to them.

This README defines the case kinds: what a runner computes for each, the fields of `[input]`,
`[expected]` and `[tolerance]`, and how each value is compared. Section 4 lists the cases.

`spec/testdata/SETS.md` defines the tile sets that the cases read (2.4). It also holds plausibility
horizons; they are informative and are no case.

## 1 The case file

`case.toml` holds these fields, in this order:

| Field | Type | Meaning |
| --- | --- | --- |
| `ref` | string | The case's own id, `"REF-<n>"`, e.g. `"REF-60"`. Cases that check one value in several ways or at several inputs share an id, and their folder names start with `ref-<n>`. The ids REF-23, REF-24 and REF-66 are not used. `""` for a case that has none. |
| `description` | string | One line. |
| `rules` | array of strings | The ids of the rules the case proves. |
| `kind` | string | One of the kinds of section 3. A kind the runner does not know fails the case. |
| `dem` | array of strings | The tile sets of `spec/testdata/SETS.md` the case reads; `[]` when it reads none (2.4). |
| `platforms` | array of strings, optional | Some of `"android"`, `"ios"`, `"web"`; omitted means all three. Every case here runs on all three platforms: no rule it proves is limited to some of them. |
| `[input]` | table | The kind's input. |
| `[expected]` | table | The expected values. Only the fields present are checked. |
| `[tolerance]` | table | The tolerances. A field of `[expected]` without a tolerance here is compared exactly (2.7). The table may be empty. |

TOML comments (`# …`) in a case are explanations and carry no data. `NOTES.md` names the case's
oracle and says how the expected values follow from the input, which readings the case
writer took where the rules leave something open, and which wrong implementations the case catches.
The runner does not read it.

An oracle is one of these:

- **External:** a published, independent source: timeanddate.com, swisstopo's approximate LV95
  formulas, swissALTI3D 2 m (swisstopo), or a documented sunless season.
- **Two implementations:** commons-suncalc 3.11 and astral 3.2 (which follows NOAA's algorithm)
  agree within the stated spread. They are oracles only, not required libraries.
- **Analytic:** the value follows from the spec's definitions by hand calculation, on synthetic
  terrain or synthetic data.
- **Reference computation:** a computation independent of the app, from Mapterhorn data finer than
  the app reads. It traces the horizon as TERR-4 and TERR-5 define it, but on zoom 14 from 5 m up to
  3 km, zoom 13 up to 10 km, zoom 12 up to 30 km, zoom 11 up to 80 km and zoom 10 up to 150 km, with
  points half a pixel apart and 3600 azimuths (every 0.1°), from an eye 1.7 m above the ground. The
  app sees the horizon from the ground itself (TERR-4), so its horizon is never lower. Where the
  same terrain at distance d sets both, it is higher by at most atan(1.7 m / d); ground nearer than
  an eye at 1.7 m looks over can raise it by several degrees. For the sun periods of `ref-60` to `ref-62` the
  reference computation uses the sun model of SKY-2 with the sun position computed exactly by
  NOAA's formulas. For the sunless seasons it used another refraction model, which their cases'
  notes record.
- **Consistency:** the value follows from another case (`ref-58`, `ref-59`), or the case compares
  two results of the app with each other (`ref-65`).

## 2 Conventions of all kinds

### 2.1 Units and names

- Latitudes and longitudes in decimal degrees, north and east positive (EARTH-1). Azimuths in
  degrees, 0° = north, clockwise (SKY-1).
- A field's unit is the last part of its name: `_deg` degrees, `_m` metres, `_km` kilometres, `_pt`
  the pt of SPEC 0.2, `_minutes`, `_seconds`, `_hours`, `_px` pixels, `_percent` percent. `lat` and
  `lon` are degrees.
- `lat_dms` and `lon_dms` give a latitude or longitude as `[degrees, minutes, seconds]`, all
  non-negative, north and east; the value is degrees + minutes / 60 + seconds / 3600.
- `zoom` is the map zoom of EARTH-4 (a float) in the kinds `overlay` and `map-scale`, and the DEM
  zoom of TERR-1 (an integer) in the kind `elevation`.

### 2.2 Points

A kind that takes one position reads `lat` and `lon`. A case that checks several positions with the
same other input holds `points = [[lat, lon], …]` instead; then every field of `[expected]` holds a
list with one value per point, in the same order, and each tolerance applies to every element.

### 2.3 Dates, times and zones

- `zone` is an IANA time zone id. It is the device's time zone of CLOCK-1 for the whole
  computation: every time of the case, in the input and in the expected values, is a wall-clock
  time of this zone, and the selected day (CLOCK-3) is built in it. The runner computes as the
  app does when the device (on the web, the browser) is set to this zone, whatever the zone of the machine that runs the tests.
- `date` is the selected date (CLOCK-3) as `YYYY-MM-DD`.
- A time is a string `HH:MM` or `HH:MM:SS` (24-hour clock) on the case's `date` in `zone`, optionally
  followed by a space and the UTC offset in effect, written as INFO-4 writes offsets: `UTC`,
  `UTC+1`, `UTC+2`, `UTC+9`, `UTC+5:30`. With an offset, the time names the instant at which the
  zone's clock shows that time at that offset. Without one, the time must occur exactly once on that
  date in the zone. A time that does not exist in the zone on that date, an offset that the zone
  does not have at that time, or a time without offset that occurs twice makes the case malformed,
  and a malformed case fails. `24:00` names the end of the selected day (the next midnight,
  CLOCK-3).
- Every time is compared as an instant on the real timeline: an event of the wrong day, or the
  wrong offset, fails even when its clock time looks close.

### 2.4 Elevation data

- `dem` names tile sets of `spec/testdata/SETS.md`. The runner serves exactly the tiles whose row
  in `spec/testdata/manifest.csv` names one of these sets in its `sets` column, through the
  interface by which the app obtains a DEM tile: a row with status 200 is answered with the file
  `spec/testdata/mapterhorn/<z>/<x>/<y>.webp`, unchanged; a row with status 404 is answered with a
  404. Reading a tile outside the case's set fails the case, also when the tile belongs to another
  set. No request reaches the network. The
  decoding, the zoom fallback and every computation on the tiles are the app's own code.
- A tile key is `z/x/y`, as in the request of SRC-1. With the global pixel coordinates of TERR-1 at
  DEM zoom z, the pixel whose centre lies at the whole coordinates (X, Y) is in the tile x = ⌊X /
  512⌋, y = ⌊Y / 512⌋, at column X − 512 · x and row Y − 512 · y, both counted from 0 at the tile's
  top left. Columns wrap around the 180° meridian: tile column 2^z is tile column 0.
- Each case starts with empty caches: no tile kept in memory or storage (REG-1) from an
  earlier case or run is used. The checks on tiles (this section, and `shade5_tiles_only` of the
  kind `overlay`) count tile reads: every tile the computation reads, whether the runner serves it or
  a cache filled earlier in the same case does, not only the requests that would reach the network.
- With `dem = []` the runner serves no pinned tile, and every DEM tile request fails the case, except
  where the input supplies the data itself (a synthetic tile or sampled pixels, kind `elevation`) or the kind records the requests (`elevation`, field `tiles`).

### 2.5 Synthetic terrain

A case on synthetic terrain has `dem = []` and a table `[input.terrain]`. Where a case gives
synthetic terrain, a synthetic sun position or a synthetic horizon, the runner passes it to the
app's own code in place of the ground heights that the tiles would give, the computed sun position
or the computed horizon, and replaces nothing else. So the terrain replaces only the source of
ground heights: at every DEM zoom, the ground height at a position P is the one defined here
instead of the bilinear interpolation of tiles (TERR-1), and no tile is read. Everything else is
computed as the rules say, including the height bound H of TERR-5 at each observer's position.

The anchor is the case's `lat`, `lon`: the observer in the kinds `horizon` and `point-state`, the map
centre in the kind `overlay`. d and θ are the great-circle distance and the initial bearing from the
anchor to P (EARTH-3), and n is the distance of P north of the anchor, (latitude of P − latitude of
the anchor) × 111 194.93 m per degree. h_eye is the height from which the anchor's horizon is seen:
the anchor's ground height itself (TERR-4).

| Field | Type | Meaning |
| --- | --- | --- |
| `ground_m` | float, m | The anchor's ground: the height where d < 1 m. It is h_eye. The cases always write it. |
| `plain_m` | float, m, optional | The plain: the height of every position that no other entry holds. Default: `ground_m`, the anchor's ground height. |
| `sectors` | array of inline tables, optional | Sectors, in the order written: `from_m` ≤ d < `to_m`, and θ from `azimuth_from_deg` clockwise to `azimuth_to_deg`, both included. Each has exactly one height: `height_m` (absolute), `above_eye_m` (h_eye + the value), or `elevation_deg` = α, which stands for the height h_eye + d × tan α + d² × (1 − k) / (2R) at which terrain at distance d appears at α from the anchor (TERR-4, EARTH-3). |
| `bands` | array of inline tables, optional | Bands: `north_from_m` ≤ n < `north_to_m`, at every longitude, with `height_m`. |
| `missing` | array of inline tables, optional | Sectors of missing heights (`from_m`, `to_m`, `azimuth_from_deg`, `azimuth_to_deg`, no height): a position there has no height and behaves as a position in an unavailable tile (TERR-2, TERR-5). |

Precedence: missing heights first, then the anchor's ground, then the first sector that holds P,
then a band, then the plain. If the app's code asks for a DEM tile in a case on synthetic terrain,
the runner does not answer it and the case fails (2.4).

The anchor's ground ends at 1 m, not at the 5 m where the profile of TERR-4 starts, so that a sample
that lands at 4.9999999 m reads the terrain around the anchor and not the anchor's ground. Every
sector and band is at least 100 m deep, more than one pixel of DEM zoom 10 at the cases' latitudes
(52 m at 46.7° N), so the expected values do not depend on where the app's samples fall.

### 2.6 Synthetic sun

A synthetic sun is an azimuth and an upper edge (SKY-2) given directly, instead of the sun position
at an instant (SKY-1, SKY-2); in an overlay it is the one sun position that OVL-3 uses for all
cells. The runner passes it to the app's state code in place of the computed sun position
(2.5). A case writes it as `sun_azimuth_deg` (float, degrees) and `upper_edge_deg` (float,
or a list of floats in the kind `point-state`, degrees). A case has either a synthetic sun or a
date, time(s) and zone.

### 2.7 Comparison

- Number: passes when |computed − expected| ≤ t, where t is the `[tolerance]` entry of the same name,
  in the field's unit, or 0 when there is none ("exact"). Every numeric comparison allows a further
  10⁻⁹ of the field's unit, for binary floating point only (e.g. 0.1 + 0.2 against 0.3).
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
(2.4), or when it reaches the network. A failing case is reported with the computed value, the
expected value and the tolerance of every field that failed; a case is never skipped.

A result outside the tolerance means that the implementation disagrees with the case. The case is
not changed to make it pass: the implementation is fixed, or, where the spec seems to support the
implementation's result, the product owner decides, given the rule and the computed and the expected
values.

## 3 Kinds

Each kind is computed by the code that the app uses, not by a copy. "Computes" names the
rules whose result is compared.

### 3.1 `sun-position`

Computes, for a position and an instant, the sun position of SKY-1, the apparent elevation of SKY-2
and the threshold "above the horizon" of SKY-3. Cases: `ref-1` to `ref-7`.

- Input: `lat`, `lon`, `date`, `time`, `zone`.
- Expected (any of):
  - `azimuth_deg` (float): the azimuth of the sun's centre, in [0°, 360°);
  - `elevation_deg` (float): the apparent elevation (SKY-2), the elevation the app shows;
  - `geometric_elevation_deg` (float): the geometric elevation h (SKY-1);
  - `refraction_deg` (float): `elevation_deg` − `geometric_elevation_deg`;
  - `elevation_below_zero` (boolean): the apparent elevation is below 0°;
  - `above_horizon` (boolean): the geometric elevation is at or above −0.833° (SKY-3).
- Tolerance: an entry per numeric field, in degrees.

### 3.2 `sun-events`

Computes the sun events of the selected day, the day length and the whole-day class, for an
observer at sea level without terrain (SKY-3). Cases: `ref-8` to `ref-20`.

- Input: `lat`, `lon`, `date`, `zone`.
- Expected (any of):
  - `civil_dawn`, `sunrise`, `sunset`, `civil_dusk` (string): the first occurrence within the selected
    day (CLOCK-3): a time (2.3), compared within `event_minutes`; or `"present"`: the event occurs
    within the day, its time is not checked; or `"absent"`: it does not occur within the day (SKY-3);
  - `civil_dawn_between`, `sunrise_between`, `sunset_between`, `civil_dusk_between` (array of two
    times, 2.3): the event occurs within the day, and its first occurrence, rounded to the nearest
    minute as the app shows it (SPEC 0.2), lies from the first time to the second, both included,
    each end widened by `event_minutes` (the ±2 min of SKY-3 for the windows of `ref-20`);
  - `day_length_minutes` (number): the day length of SKY-3, in minutes;
  - `whole_day` (string): `"above"` or `"below"` when neither sunrise nor sunset occurs and the sun is
    above or below the horizon all day (the two lines that INFO-9 shows then), `"neither"` otherwise;
  - `order` (array of event names): these events occur within the day, and their first occurrences
    lie in this chronological order.
- Tolerance: `event_minutes` (applies to each event given as a time, and widens each `…_between`
  window at both ends), `day_length_minutes`.

### 3.3 `day-steps`

Computes the selected day (CLOCK-3) and its steps (CLOCK-4) for a date and zone. Cases:
`ref-22-fall-back`, `ref-22-spring-forward`, `ref-22-winter`.

- Input: `date`, `zone`, `step_minutes` (array of integers, each a step size of CLOCK-4).
- Expected: `day_length_hours` (number): the length of the day on the real timeline;
  `step_counts` (array of integers): the number of steps of the day, one per entry of `step_minutes`.
- Tolerance: none; exact.

### 3.4 `sun-periods`

Computes the sun periods of the selected day at a position (LIGHT-2): every maximal interval
within the day in which the sunshine state of LIGHT-1 is sun, from the position's horizon (TERR-4,
TERR-5, from the tiles of `dem`) or from a synthetic horizon. Cases: `ref-21`, `ref-60` to `ref-63`,
`ref-67` to `ref-71`, `ref-81`, `ref-82`.

- Input: `lat`, `lon`, `date`, `zone`; and either `dem` with the position's tiles, or `horizon_deg`
  (float): a synthetic horizon, complete, with this angle at every one of the 1440 azimuths of
  TERR-4 (`ref-21`), passed to the app's sun-period code in place of the computed horizon (2.5;
  then `dem = []` and no terrain is read).
- Expected (any of):
  - `periods` (array of `[start, end]` time pairs, 2.3): the periods in chronological order; `[]` for
    none. A period that ends at the end of the day ends at the next midnight. An unknown result
    (LIGHT-2) matches no list;
  - `min_period_count` (integer): the periods are known and there are at least this many.
- Tolerance:
  - `boundary_minutes` or `boundary_seconds`: the largest difference allowed between a computed and
    an expected boundary;
  - `sliver_minutes`: the allowance of LIGHT-3 for short periods and short gaps, defined below.
- Matching of `periods`. Without `sliver_minutes`, the computed and the expected list must have the
  same number of periods, and the i-th computed period's start and end must each lie within the
  boundary tolerance of the i-th expected period's start and end. With `sliver_minutes` = s, the two
  lists also match when they can be made to match that way by applying to either list, any number
  of times, these two steps (LIGHT-3: "A period or a gap shorter than 5 min may be missing on either
  side"): (a) remove a period shorter than s; (b) join two consecutive periods whose gap of shade is
  shorter than s into one period from the first's start to the second's end. Lengths and gaps are
  measured in the list being changed. The runner tries every combination; the lists are short.

### 3.5 `terrarium-decode`

Computes the height of a Terrarium-encoded pixel (TERR-1). Cases: `ref-25`.

- Input: `rgb` (array of strings `#RRGGBB`): pixel colours, R, G and B as stored in the file.
- Expected: `heights_m` (array of floats), one per colour.
- Tolerance: `heights_m` (metres); none in the cases here: exact.

### 3.6 `elevation`

Computes the elevation at a position by the bilinear interpolation of TERR-1 at a DEM zoom, with the
tiles it needs (TERR-3, EARTH-2). Cases: `ref-26` to `ref-42-tile-corner`.

- Input: `lat` and `lon`, or `points` (2.2); `zoom` (integer): the DEM zoom (12 for the altitude of
  TERR-3). The data come from exactly one of:
  - the tiles of `dem`;
  - `tile_size_px` (integer S) and `tile_heights_m` (S rows from the top, each of S heights from the
    left): one synthetic tile 0/0/0 of S × S px that covers the world, with `zoom = 0`. The pixel
    coordinates are those of TERR-1 with N = S. The runner gives the app's interpolation these
    heights and this tile size in place of a decoded tile (`ref-26` uses S = 2);
  - `samples` (array of inline tables `{ tile = "z/x/y", column, row, rgb = "#RRGGBB" }`, columns and
    rows 0–511 from the top left, 2.4): pixels of pinned tiles copied into the case (the `ref-42-*`
    cases). The runner serves the named tiles with these pixels in their colours and every other
    pixel at the sentinel `#BC1780` (15 383.5 m, the highest height that TERR-1 accepts), so that
    reading any other pixel with a weight of 10⁻⁶ or more moves `elevation_m` by more than its
    tolerance and fails the case; other tiles are not served (2.4);
  - nothing (`dem = []` and no data field): the runner records the tiles that the app's elevation
    code needs for the position, either by calling the app's function that lists them or by answering
    every tile request with a synthetic tile of 0 m everywhere; no pinned tile is read.
- Expected (any of):
  - `elevation_m` (float): the elevation;
  - `known` (boolean): whether the elevation is known (EARTH-2, TERR-2);
  - `tiles` (array of keys `"z/x/y"`, a set, 2.4): the tiles the elevation needs, `[]` when it
    requests none;
  - `sample_heights_m` (array of floats): the decoded heights of `samples`, in their order (TERR-1);
  - `fraction_east`, `fraction_south` (float): the weights of the bilinear interpolation, the
    fractional parts x − ⌊x⌋ and y − ⌊y⌋ of the position's global pixel coordinates of TERR-1 (the
    `ref-42-*` cases).
- Tolerance: `elevation_m`, or `elevation_m_below` and `elevation_m_above`; `sample_heights_m`;
  `fraction_east`, `fraction_south` (dimensionless).

### 3.7 `horizon`

Computes the horizon of a position (TERR-4, TERR-5) at one or more azimuths, and the height from
which it is seen. Cases: `ref-43` to `ref-49`, `ref-51-horizon`, `ref-56`.

- Input: `lat`, `lon` (the observer, which also decides H of TERR-5); the terrain, synthetic
  (`[input.terrain]`, 2.5) or from `dem`; and `azimuth_deg`: a float, the horizon at this azimuth,
  taken between grid azimuths as TERR-4 and TERR-5 say; or an array of floats, and then every field
  of `[expected]` except `eye_m` holds one value per azimuth, in the same order (as with `points`,
  2.2). `azimuth_deg` is not needed when only `eye_m` is expected.
- The runner returns the values of the definition of TERR-4 and TERR-5 at the case's azimuths.
  TERR-4 allows any method that gives the same sunshine as the full profile, such as stopping where
  the sun can never be. The cases therefore name azimuths at which the sun's upper edge stands at
  the expected angle on some day of the year; there the app's horizon must hold the angle within
  the tolerance. `ref-56` expects an angle below 0°. The app's horizon holds such angles too: TERR-4
  interpolates between grid azimuths, so an angle below 0° lowers the horizon between its azimuth
  and a neighbour above 0°. A method that keeps no angle below 0° does not give the same sunshine
  there, and fails this case.
- Expected (any of):
  - `angle_deg` (float): the horizon angle (TERR-4); for an incomplete azimuth, its lower bound
    (TERR-5);
  - `complete` (boolean): whether the azimuth is complete (TERR-5);
  - `lower_deg`, `upper_deg` (float): the lower and upper bounds (TERR-5);
  - `eye_m` (float): h_eye, the height from which the horizon is seen: the ground height at the
    position (TERR-4).
- Tolerance: an entry per numeric field, in degrees or metres.

### 3.8 `height-bound`

Computes the height bound H of TERR-5 at a position. Cases: `ref-52`.

- Input: `lat`, `lon`, or `points`.
- Expected: `height_bound_m` (float).
- Tolerance: none; exact.

### 3.9 `point-state`

Computes the sunshine state of a position at an instant (LIGHT-1): the sun's upper edge (SKY-2)
against 0° and against the horizon of the position at the sun's azimuth. Cases: `ref-50-point`,
`ref-51-point`, `ref-58-point`, `ref-59-point`, `ref-83`.

- Input: `lat`, `lon`; the terrain, synthetic (2.5) or from `dem` (then the horizon of TERR-4 and
  TERR-5); and either `date`, `times` (array of times, 2.3) and `zone`, or a synthetic sun (2.6) with
  `upper_edge_deg` as a list.
- Expected: `states` (array of strings `"sun"`, `"shade"` or `"unknown"`): one per entry of `times` or
  `upper_edge_deg`.
- Tolerance: none; exact.

### 3.10 `overlay`

Computes the `Sun & shade` overlay of one instant (OVL-3): the cells of a map view with the given
centre, map zoom and size, with square cells no larger than the cell size of the given shade
resolution (OVL-3, OVL-9), each with its
state and its sample point, the one point in the cell at which the state is decided. The overlay is
computed afresh for this view, without kept days (OVL-8), and only for the given instant, not for
the whole day (OVL-7). Cases: `ref-50-cell-sun`, `ref-50-cell-unknown`, `ref-53` to `ref-55-sun`,
`ref-58-overlay`, `ref-59-overlay`, `ref-64-z12`, `ref-64-z17`, `ref-65`.

- Input: `lat`, `lon` (the map centre, the selected location); `zoom` (map zoom, EARTH-4); `width_pt`,
  `height_pt` (the size of the map view); `resolution` (`"Fast"`, `"Normal"` or `"Detailed"`, OVL-9);
  the terrain, synthetic (2.5, anchored at the map centre) or from `dem`; and either `date`, `time` and
  `zone`, or a synthetic sun (2.6). Every case here uses a 400 × 850 pt map view with `Normal`, at
  map zoom 12 or, in `ref-64-z17`, at map zoom 17.
- Expected (any of):
  - `centre_cell` (string): the state of the cell that contains the map centre (on a shared edge,
    of every cell that contains it);
  - `all_cells` (string): the state of every cell;
  - `known_cells` (string): the state of every cell whose own ground height is known. A cell is
    left out only if the computation needed its ground height and a tile for it was unavailable
    (TERR-2; TERR-5: no horizon). At night no ground height is needed (SKY-4), and the field means
    the same as `all_cells`;
  - `regions` (array of inline tables `{ north_from_m, north_to_m, state }`): every cell whose sample
    point's northward distance n from the map centre's parallel (as in 2.5) satisfies north_from_m ≤
    n < north_to_m has this state; an omitted bound is unbounded;
  - `min_point_agreement_percent` (float): at least this share of all cells, in percent, have the
    state that LIGHT-1 gives at the cell's sample point, from the horizon of TERR-4 and TERR-5
    there, with the sun position that the overlay used (OVL-3, OVL-4). Every cell is checked; for
    each, a runner may trace only the two grid azimuths around the sun's azimuth, between which
    TERR-4 and TERR-5 interpolate;
  - `shade5_tiles_only` (boolean; the name is only a key and cites no rule): `true` means that the
    computation reads no DEM tile, neither from the runner nor from a cache (2.4); one tile read
    fails the case. No case sets `false`. The cases that set it are night overlays (SKY-4).
- Tolerance: `edge_cells` (integer): for `regions`, cells whose sample point lies within this many cell
  sides (the cell size of the resolution in pt × the metres per pt at the map centre, EARTH-4) of a
  region's bound are not checked.

### 3.11 `map-scale`

Computes the scale of the map (EARTH-4) at the centre of a view and the view's width on the ground.
Cases: `ref-57`.

- Input: `lat`, `lon` (map centre), `zoom` (map zoom), `width_pt`, `height_pt`.
- Expected: `m_per_pt` (float): metres on the ground per pt at the centre's latitude (EARTH-4);
  `width_km` (float): `width_pt` × `m_per_pt` / 1000.
- Tolerance: `m_per_pt_percent`, `width_km_percent`, or absolute entries of the same names.

### 3.12 `wgs84-to-lv95`

Computes the Swiss grid LV95 coordinates of a position with swisstopo's approximate formulas
(EARTH-5) and whether the position lies in the area of use of LV95 (EARTH-5; the bounds count as
inside). Cases: `ref-72`, `ref-73-lv95`, `ref-76`.

- Input: `lat` and `lon`, or `lat_dms` and `lon_dms` (2.1), or `points`.
- Expected: `e_m`, `n_m` (float): easting and northing in metres, unrounded; `defined` (boolean):
  the position lies in the area of use.
- Tolerance: `e_m`, `n_m` in metres.

### 3.13 `lv95-to-wgs84`

Computes the WGS84 position of LV95 coordinates with swisstopo's approximate formulas, as the search
reads typed LV95 coordinates (FIND-6, EARTH-5). Cases: `ref-74`, `ref-75`.

- Input: `e_m`, `n_m` (float).
- Expected: `lat`, `lon` (float, degrees).
- Tolerance: `lat`, `lon` in degrees.

### 3.14 `coordinate-text`

Computes the text of a position in one of the coordinate formats of EARTH-5, as the app writes it.
Cases: `ref-73-text`, `ref-77`.

- Input: `lat`, `lon`; `format`: the name of the `Coordinates` setting, `"Decimal"`,
  `"Degrees, minutes, seconds"` or `"Swiss grid LV95"`.
- Expected: `text` (string).
- Tolerance: none; exact.

### 3.15 `coordinate-search`

Recognises search texts as coordinates (FIND-6) and computes their position, converting LV95 with
swisstopo's approximate formulas. Cases: `ref-78`, `ref-79`.

- Input: `texts` (array of strings, as typed).
- Expected: `positions` (array of `[lat, lon]`, one per text). Every text must be recognised as
  coordinates; a text searched as a name fails the case.
- Tolerance: `positions`: degrees, applied to each latitude and longitude.

### 3.16 `distance`

Computes the great-circle distance of EARTH-6 on the sphere of EARTH-3 (haversine, R = 6371 km).
Cases: `ref-80`.

- Input: `from` (`[lat, lon]`), `to` (array of `[lat, lon]`).
- Expected: `distances_m` (array of floats), one per entry of `to`.
- Tolerance: `distances_m` in metres.

### 3.17 `slope-map`

Computes the slope of TERR-6 at the points of a grid over one zoom-12 tile. Cases: `ref-84`, `ref-85`.

- Input: `tile` (string): the key of the tile (2.4); `points_per_side` (integer): n. With X and Y the
  tile's numbers, point (i, j), both counted from 0 at the north-west, lies at the fractions
  X + (16i + 8.5) / (16n) from the west and Y + (16j + 8.5) / (16n) from the north of the map's 2^12 ×
  2^12 tiles. That is the centre of a pixel of the map it is compared with.
- Expected: `over_30_deg` (array of strings): one string per row of points, from north to south. Each
  hexadecimal digit holds four points from west to east, the first in the highest bit: 1 where the
  ground is 30° steep or steeper.
- Tolerance: `differing_percent`: at most this share of all points, in percent, may differ.

## 4 Cases

| Case | `ref` | Kind | `dem` | Description |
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
| `ref-43` | REF-43 | `horizon` | – | Horizon of a ridge 1000 m above the observer at 5 km, with curvature and refraction |
| `ref-44` | REF-44 | `horizon` | – | Horizon of a peak 4000 m above the observer at 100 km, with curvature and refraction |
| `ref-45` | REF-45 | `horizon` | – | Horizon of flat terrain seen from the ground: 0° |
| `ref-46` | REF-46 | `horizon` | – | The horizon is seen from the ground height itself |
| `ref-47` | REF-47 | `horizon` | – | A near ridge at 30° makes the horizon complete despite unavailable data at 40 km |
| `ref-48` | REF-48 | `horizon` | – | Incomplete horizon: lower bound 2°, upper bound from unavailable data at 20 km |
| `ref-49` | REF-49 | `horizon` | – | Incomplete horizon: terrain beyond the gap raises the lower bound |
| `ref-50-cell-sun` | REF-50 | `overlay` | – | Overlay cell with an incomplete horizon and the upper edge at 20.0°: sun |
| `ref-50-cell-unknown` | REF-50 | `overlay` | – | Overlay cell with an incomplete horizon and the upper edge at 5.0°: unknown |
| `ref-50-point` | REF-50 | `point-state` | – | Point sunshine with an incomplete horizon: sun above the upper bound, unknown between the bounds |
| `ref-51-horizon` | REF-51 | `horizon` | – | Upper bound of an incomplete horizon seen from ground at 2498.3 m |
| `ref-51-point` | REF-51 | `point-state` | – | Point sunshine is sun above the upper bound 6.51° |
| `ref-52` | REF-52 | `height-bound` | – | Height bound H by region |
| `ref-53` | REF-53 | `overlay` | – | Shadow of an east-west ridge 1000 m high on a plain with the upper edge at 20° |
| `ref-54-shade` | REF-54 | `overlay` | – | Overlay cell under a peak 100 km towards the sun, upper edge 1.80°: shade |
| `ref-54-sun` | REF-54 | `overlay` | – | Overlay cell under a peak 100 km towards the sun, upper edge 2.00°: sun |
| `ref-55-shade` | REF-55 | `overlay` | – | Every cell of a flat plain is shade with the upper edge at -10.0° |
| `ref-55-sun` | REF-55 | `overlay` | – | Every cell of a flat plain is sun with the upper edge at 30.0° |
| `ref-56` | REF-56 | `horizon` | – | A horizon far below 0°: from ground at 4810.3 m over a plain at -1000 m, out to 150 km |
| `ref-57` | REF-57 | `map-scale` | – | Ground width of a 400 pt wide map at zoom 12 at Lauterbrunnen |
| `ref-58-overlay` | REF-58 | `overlay` | T-INT-O | Overlay cell at the map centre at Interlaken on 21 December at 15:00: shade behind a peak |
| `ref-58-point` | REF-58 | `point-state` | T-INT | Point state at Interlaken on 21 December at 15:00: shade behind a peak |
| `ref-59-overlay` | REF-59 | `overlay` | T-INT-O | Overlay cell at the map centre at Interlaken on 21 December at 12:00: sun |
| `ref-59-point` | REF-59 | `point-state` | T-INT | Point state at Interlaken on 21 December at 12:00: sun |
| `ref-60` | REF-60 | `sun-periods` | T-INT | Interlaken has two sun periods on 21 December |
| `ref-61` | REF-61 | `sun-periods` | T-LAU | Lauterbrunnen has one short sun period on 21 December |
| `ref-62` | REF-62 | `sun-periods` | T-INT | Interlaken has one long sun period on 21 June |
| `ref-63` | REF-63 | `sun-periods` | T-VIG | Viganella has no sun period on 21 December |
| `ref-64-z12` | REF-64 | `overlay` | T-INT-O | Overlay at night: every cell is shade and no elevation tile is read (map zoom 12) |
| `ref-64-z17` | REF-64 | `overlay` | T-INT-O | Overlay at night: every cell is shade and no elevation tile is read (map zoom 17) |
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
| `ref-83` | REF-83 | `point-state` | – | Night wins also where the horizon is incomplete: shade, not unknown, with the upper edge at or below 0° |
| `ref-84` | REF-84 | `slope-map` | T-SLO | Slopes over 30° around Lauterbrunnen agree with swisstopo's map |
| `ref-85` | REF-85 | `slope-map` | T-SLO | Slopes over 30° around Davos agree with swisstopo's map |
