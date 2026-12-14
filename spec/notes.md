# Notes from earlier runs

These notes are informative and bind nothing (GEN-1). They record what worked in earlier implementations of Sunshine, what it cost and what failed, and one way to run a generation. Where a note and `spec/SPEC.md` differ, the spec applies. A rule id such as TERR-4 names the rule of the spec that a note is about.

The measurements are from earlier implementations: the first implementation, on a desktop JVM and on the phone; web generation 1; and web probes 1 and 2. The last section adds the test generations of December 2026. "The phone" is the product owner's mid-range Android phone running the first implementation in 2026, with a 411 × 891 pt map, `Normal` and online unless stated.

Those implementations followed earlier drafts of the spec. Where an earlier rule shaped a number, the note says under which condition it was measured. Three conditions recur:

- The horizon was seen from an eye 1.7 m above the ground. TERR-4 sees it from the ground itself.
- The overlay swept every step whose upper edge was at or above −3.5°. SKY-4 makes every step at or below 0° night, and reads no terrain for it.
- At map zooms from 11 up to 12, the overlay read its near terrain at DEM zoom 13. TERR-4 reads zoom 14 below 1.5 km at every map zoom.

## Failure modes of the first implementation

| Mistake | Effect |
| --- | --- |
| Missing elevation treated as flat ground or 0 m | The sun appeared visible where nothing was known (TERR-2, TERR-5, LIGHT-1). Only a 404 at DEM zoom 12 or coarser stands for a height, 0 m (TERR-2). |
| Horizon rays with only 9 samples (100 m to 50 km) | A 30 km gap at the far end (TERR-4). |
| First and last sunshine interpolated linearly across up to about 100° of azimuth | Wrong times (TERR-4, LIGHT-2). |
| Times in the device's zone without saying so, with sunrise searched from a 12:00 UTC anchor | Events of the wrong day near midnight and on other continents (CLOCK-1, INFO-9, CLOCK-3, SKY-3). |
| Its own NOAA port searched events by minute-resolution bisection | A systematic 5–6 min offset, sunrise late and sunset early; the ±2 min of SKY-3 need analytic computation or fine root finding. |
| Overlays capped at 500 points without telling the user | About 13 % of the view at zoom 12 (OVL-3). |
| Region downloads that stored map tiles only | No elevation offline (REG-4). |
| Deleting one region | Deleted the tiles of all regions (REG-6). |
| Five floating pieces at the top right (chip, progress bar, segmented control, legend, notice) with different widths and edges | A wrapped `Sun & shade` label, a control running off a 360 pt screen, a washed-out legend (VIEW-10 and VIEW-11 avoid this). |

## Calculations

### Map zoom and coordinates

- Zoom convention: a map library whose zoom counts 256-pt tiles shows zoom z where the spec's 512-pt convention says z − 1. Configure it (e.g. a 512 tile size with a zoom offset of −1) so that every zoom value keeps its meaning (EARTH-4). A 256 px raster source at map zoom z then loads tile zoom round(z + 1), in general round(z + log2(512 / tile size)); EARTH-4 caps the tile zoom at 17.
- Coordinates: a device locale with decimal commas broke naive formatting. DMS computed in whole tenths of an arcsecond in integer arithmetic carries 59.96″ exactly. Mixing the WGS84 equatorial radius into the computations of EARTH-3 and EARTH-4 changes widths by about 0.1 %.
- LV95: swisstopo's approximate formulas meet the reference to better than 1 m. A round trip of whole metres moves a point by up to about 0.6 m (Interlaken's northing by −0.57 m, hence FIND-6: the entry's title repeats the typed values), so tests compare within 1 m (or 0.00002°), never exactly. After choosing a typed LV95 entry, the map's own LV95 label may differ from it by 1 m.

### Sun position

- An established astronomy library computed the position and both event sets in 0.06–0.3 ms per recomputation on a desktop JVM; no caching was needed. Inputs were conflated so that a fast pan never queued work.
- Bound event searches to the selected day (CLOCK-3, SKY-3): unbounded, the library searched up to a year ahead, and for Longyearbyen on 2025-12-21 it returned a "sunrise" on 2026-02-15.
- Refraction gap (SKY-2): at Interlaken on 2025-12-21 the apparent elevation equals the geometric one up to 08:14 and then jumps by 0.467° by 08:17. Above 0° it matches Sæmundsson (0.467° against 0.466° at +0.12°); the refraction missing at 0°, −0.5° and −1° is 0.483°, 0.561° and 0.647°. Real refraction varies by about ±0.2° (±1.5 min) with the weather. Some sun libraries apply refraction below 0° (−0.267° instead of −0.725° in case `ref-4`, Interlaken at 08:11 on that day), and others return an already refracted altitude: do not add a second correction.
- No real place has polar day or night on a clock-change day (checked for Svalbard, Tromsø, McMurdo, Troll and Qaanaaq in 2025–2026), so a day length of 23 h or 25 h, or of 0 on such a day (SKY-3, CLOCK-3), has no real example; only the rule covers it.

### Elevation data

- Mapterhorn zoom 12 against swissALTI3D 2 m, over 300 random points around Interlaken: RMSE 1.8 m, bias 0.0 m, p95 2.9 m, maximum 14.8 m (zoom 13: RMSE 0.9 m; zoom 14: 0.4 m). By slope (< 10°, 10–30°, 30–45°, ≥ 45°): RMSE 0.3, 0.7, 1.8 and 3.8 m; absolute error p95 0.5, 1.3, 2.2 and 8.5 m. Swiss summits read low by 0.5–7.3 m: Mönch 4106.5 m −7.3 m, Schilthorn 2968.1 m −3.3 m, Niesen 2361.9 m −2.8 m, Wetterhorn 3689.8 m −4.2 m, Schreckhorn 4077.2 m −3.9 m. swissALTI3D agrees with the published summit heights within 1 m: Jungfrau 4157.8 vs 4158 m, Eiger 3966.9 vs 3967 m, Finsteraarhorn 4273.3 vs 4274 m, Niesen 2361.9 vs 2362 m. Inside Switzerland Mapterhorn is derived from swissALTI3D, so this measures its tiling and resampling, not independent accuracy.
- Outside Switzerland, published summit heights against Mapterhorn's maximum within ±400 m, at zoom 13 / zoom 12 (indicative only, not usable as oracles): Grossglockner 3798 m −3.4 / −9.2 m, Wildspitze 3768 m −3.7 / −7.2 m, Hoher Dachstein 2995 m −2.3 / −8.2 m, Zugspitze 2962 m −4.1 / −7.9 m, Watzmann 2713 m −5.9 / −7.8 m, Triglav 2864 m −2.2 / −3.9 m, Ortler 3905 m −11.6 / −14.8 m, Marmolada 3343 m −1.5 / −3.2 m, Gran Paradiso 4061 m −6.3 / −8.4 m, Barre des Écrins 4102 m −4.7 / −9.5 m, Mont Blanc 4806 m +0.3 / −1.0 m.
- Heights belong to pixel centres: centre registration gives RMSE 1.8 m, corner registration 5.8 m at zoom 12. An off-by-half-a-pixel error is the typical bug (TERR-1).
- Decoding: a platform image decoder was bit-exact for these lossless WebP files (no alpha, no colour profile), checked on a device against the oracles; an inexact decode shows as errors of metres (G channel) to hundreds of metres (R channel), which the oracle points catch. In a browser, read pixels with colour-space conversion off (TERR-1). A test that needs only an oracle point's pixels can use the four pinned pixels of a case such as `ref-42-interlaken` and mark every other pixel absent, so that reading a wrong pixel fails visibly.
- In memory: 16 bits per height in 0.25 m steps from −1000 m (to 15,383.5 m, error ≤ 0.125 m), 512 KiB per tile. Seen from the ground (TERR-4), rounded heights next to the observer move the horizon: check this against TERR-1, which takes the heights from the exact RGB values. One cache of 64 decoded tiles (about 32 MiB, least recently used out), shared by altitude, horizon and overlays, was enough at the reference setup; 8 tiles suffice for altitudes alone, but a horizon reads 18–53. A tile being loaded was loaded once for all concurrent users; unavailable tiles were not remembered.
- Missing finer zooms: the parent's quadrant was sampled bilinearly at the child's pixel centres (child centre in parent pixels = offset + (i + 0.5) / 2 − 0.5, the outermost quarter pixel clamped to the edge value) and stored under the child's key, so a fallback costs one parent fetch (TERR-2). The clamp is a shortcut: TERR-1 interpolates across the parent tile's border there.
- A DEM tile at 46.7° N is 26.8 km wide at zoom 10, 13.4 km at zoom 11, 6.7 km at zoom 12, 3.35 km at zoom 13 and 1.68 km at zoom 14.

### Terrain horizon and sun periods

The numbers below were measured with the eye 1.7 m above the ground; TERR-4 sees the horizon from the ground itself.

- Rays: exact positions every 32 samples, interpolated linearly in between (deviation far below 0.001 px), save the trigonometry per sample. Sub-bands at 0.375, 0.75, 1.5, 3, 6, 12.5, 25, 50 and 100 km let early termination save whole tiles; each band asks only for the tiles of its still-active rays and loads them concurrently.
- Exact early termination: a ray stops once no terrain up to the height bound at any further distance could rise above its running maximum; the result is identical. At Interlaken it cut the reads from 141 to 44 tiles (19.9 to 6.1 MB) and from 9.3 M to 3.5 M samples; with the distance-dependent zooms a new location needs 3–7 MB instead of 20–27 MB.
- The distance-dependent zooms follow from error ∝ Δh / d: halving the resolution at each doubling of distance keeps the tiles per distance ring roughly constant. Against a reference computed from finer data (LIGHT-3; here zoom 14 up to 3 km, zoom 13 up to 10 km, zoom 12 up to 30 km, zoom 11 up to 80 km and zoom 10 up to 150 km, on 3600 azimuths) at 10 places (12 dates each): at most 0.5 min at 7 places, at most 1.7 min everywhere. Uniform zoom 12 is cheaper but erred up to 8.3 min at the foot of cliffs (Bristen), 4 min at Lauterbrunnen and 6 min at Rattenberg, where the terrain 40 km away matters. The reference itself converged within 1 min except at Bristen, where adding zoom 15 within 1 km moved boundaries by 5.5 min (horizon 1.32° off).
- Cost per place: 18–53 tiles (2.8–7.1 MB), 2.1–3.8 M samples, counting every tile a horizon reads (BUDGET-5); a count depends on where the rays stop (TERR-4): Interlaken 44 tiles (6.1 MB), Lauterbrunnen 18 (2.8 MB), Grindelwald 27 (4.1 MB), Mürren 21 (3.3 MB), Kleine Scheidegg 44 (6.9 MB), Viganella 24 (3.6 MB), Bristen 19 (3.1 MB), Vicosoprano 30 (4.9 MB), Rattenberg 53 (7.1 MB; web generation 1 read 50) and Rjukan 42 (4.5 MB). Desktop JVM: about 250 ms per horizon in a valley, about 0.8 s on a flat plain, where nothing stops early. Phone, Lauterbrunnen, mixed tile sources: 1.1–2.0 s per horizon, about 0.6 s of it reading tiles (one run: 1961 ms, of which 632 ms loading 80 tile requests, 43 from memory, 33 from storage, 4 from the network); sun periods of a date 146 ms. A prior estimate of 20–50 M samples/s (50–200 ms) was never measured on a phone.
- The last 4 complete profiles were kept by location rounded to 1e-5° (about 1 m); incomplete profiles were not kept, so a later visit retried (INFO-2).
- Sun periods: a boundary midway between the last sample of one state and the first of the other met the 10 s of LIGHT-2; bisection between samples would too.
- Sun speed: at 46.7° N the sun climbs at most 0.172°/min (0.14–0.17°/min near the horizon at Interlaken, hence the 3 to 5 min of SKY-2). A horizon error of Δ° shifts first or last sunshine by at least Δ / 0.172 min (0.12° gives 0.7 min, 1.0° gives 5.8 min), so near-field resolution matters most; far terrain is forgiving.
- At 46–60° N the sun stays within azimuths 30°–330° while above the horizon.
- Interpolating the upper bound like the angle between bins could call sun where one neighbouring bin cannot exclude shade; hence the larger of the two (TERR-5).
- Open sea answers 404 at zoom 12 and coarser, which TERR-2 reads as 0 m. Most of the Alps lie more than 150 km from the sea.
- While the position's ground is below the height bound H, the upper bound of TERR-5 is reached at the ray's nearest missing point, not farther out.
- Grazing terrain adds or drops periods and gaps of shade shorter than 5 min (at Kleine Scheidegg on 2 of 12 dates); LIGHT-3 allows for this.
- The first implementation gave Grindelwald two short sun periods on 2025-12-21, about 21 min of sun in total (unverified).

### Not usable as oracles

- Older sunrise test plans for Interlaken. They used 30 m SRTM heights from a per-point online service, which differ from swissALTI3D by up to 347 m on summits; 9 samples per ray; nearest-neighbour fixtures with a default of 570 m for points not covered; and expected values calibrated to their own calculator's 5–6 min offset. Their qualitative horizon claims, such as "the south-east wall at Interlaken gives about 15°" or "the summer north-east horizon is flat", are not quantified; the plausibility horizons of `spec/testdata/SETS.md` replace them. Their prediction that summer sunshine starts within about 15 min of sunrise contradicts the computed 06:04 against a 05:34 sunrise (case `ref-62`). Only their timeanddate.com times are valid: given in UTC at 46.6855° N, 7.8585° E (less than 1 s from the Interlaken point), they equal the expected sun events of the cases for Interlaken, such as `ref-8`.
- A sun calculator that searches sunrise in whole minutes: a systematic 5–6 min offset.
- Summit heights outside Switzerland (see "Elevation data").
- The Martinsloch above Elm: the sun shines through a hole in a ridge there, which a horizon of solid terrain cannot model.
- No first-sunshine time with minute precision was found in observations; the terrain oracles are the documented sunless seasons of villages (LIGHT-3).

### Rejected approaches for the horizon

| Approach | Why it was rejected |
| --- | --- |
| Year clamp: stop a ray once the sun's yearly envelope at that azimuth cannot change the result | Building the envelope (105,000 sun positions, every 5 min of a year) took about 125 ms per location and saved only about 56 ms (about 0.8 M samples) with tiles in memory, 9–45 % fewer tiles on a cold start; a bin that stopped early could move a crossing in the neighbouring bin by up to about 1.5 min, as angles are interpolated between bins. TERR-4 still allows a correct variant. |
| Coarser azimuths | Interlaken errs 0.33, 0.5, 0.83 and 1.67 min at 0.1°, 0.25°, 0.5° and 1°; elsewhere 0.5–1° adds up to 2–3 min. |
| Nearest-sample resampling | 2–3× more spurious periods than bilinear interpolation. |
| Shadow rays per date | Need only 1–21 tiles, but every date change needs new data: bad offline. |
| Equatorial-transform shortcut (a single critical declination δ\*) | Approximate: periods differed by 1.2–2.7 min per day; 1–33 of 7200 rows had several crossings. δ\* was −16.62° at Viganella, −13.70° at Bristen, −2.48° at Rjukan. |
| Projecting every terrain cell onto the view (the sun's plane) | Cannot stop early; about 68 M cells at the reference resolution. |
| Maximum mipmaps | Mapterhorn's coarser zooms are averages, not maxima, so not conservative. |

## Behaviour

### Map and camera

- Switch off the map component's own logo and attribution control (VIEW-10). A plain Fog background layer under the raster layer leaves a failed tile blank, with no substitute imagery, for free. On reconnect the map component retried failed tiles on its own (checked on the device).
- Tap to centre: the map component reports a single tap only when it is not part of a double tap, so double-tap zoom keeps working.
- Each camera move did only constant work on the UI thread (a state update and string formatting), well under 1 ms.
- Camera at rest (VIEW-8): besides a timer of 300 ms without movement, the map component's event that the camera has stopped after gestures, flings and animations serves, where it does not also wait for tiles to load.
- The sun line is drawn in screen space: end = centre + L · (sin az, −cos az), y downwards; e.g. azimuth 46.9° and L = 100 give (73.02, −68.33). The sun symbol of INFO-10 sits at that end.

### Time tape and pickers

- A continuous slider over the day was rejected: 288 positions of 5 minutes on about 330 pt (about 1 pt per step) were unusable, and the track showed nothing. The tape at 70 pt per hour gives about 5.8 pt per step. A progress bar in the status card sat far from the time it described; the strip shows the progress where the user looks (INFO-6).
- Tape that worked: one canvas drawing only the visible span around an animated value, the minutes under the needle. Fling: the exponential-decay target of the release velocity (with the default friction the travel is velocity / 4.2), snapped and clamped, then animated there with a spring; the steps passed on the way are reported too. A scrolling list with item snapping was rejected: it cannot hold exact (off-step) times and reports steps less smoothly.
- Platform date pickers (INFO-4) that work in milliseconds of UTC midnight shift the picked date by one day in zones west or far east of UTC if converted with the device zone; convert explicitly (2025-12-21 = 1 766 275 200 000 ms). Common date-time libraries resolve a repeated time to the earlier offset, and move a time in the gap forward by the gap, by default, as CLOCK-2 asks.
- Strip, measured on a desktop JVM: built from a horizon (288 sun positions and states) within 20 ms; updated after each computed step of a day within 5 ms.

### Sun & shade overlay

"The point tracer" is the horizon computation of one position (TERR-4). The sweep below was built and measured with the eye 1.7 m above the ground.

**One instant: the convex-hull directional sweep (works, recommended)**

- Cells lie on parallel lines pointing at the sun; each line is processed from far upwind to its downwind end, keeping the upper convex hull of the terrain samples seen so far. The tangent from a cell's point to the hull is its horizon in that direction, in amortised O(1) per sample (Dozier, Bruno, Downey 1981; Timonen, Westerholm 2010). Every sample is shared by all cells downwind of it: about 10⁴ times cheaper than one ray per cell.
- Earth curvature is exact at no cost: with g = h − c·s², s the position along the line and c = (1 − k) / (2R) as in EARTH-3, the tangent from a cell's point at (s\_p, g\_p) to sample j is (g\_j − g\_p) / (s\_p − s\_j) − 2c·s\_p, and the hull runs on g unchanged (checked to 8.5 × 10⁻¹⁴, with the eye 1.7 m above g\_p). Ignoring curvature changes angles by 0.05–0.10° and flips up to 0.13 % of the cells.
- Hull step per sample: pop the vertices under the segment to the new ground point, read the cell's tangent, then push the ground point. With the eye 1.7 m above the ground, the measured implementation walked from the top of the hull while the slope from the eye grew (0–1 steps). With the eye on the ground (TERR-4) the cell's point is the new ground point itself, so the tangent goes to the top vertex that the pops leave; this follows from the geometry and was not measured.
- Lines are straight in a gnomonic projection centred on the area, so they are great circles like the point tracer's rays; the direction mismatch at the cells was at most 0.03°. The shipped grid rotates with the sun: lines c pt apart, cells c pt long along each line, the sample point in the middle of the cell, positions exact every 32 samples as in the point tracer.
- Missing data per line: missing samples are not pushed, and the line remembers the nearest gap upwind. A cell is complete if its tangent already reaches what terrain at the height bound could reach from the gap, or if the sun's upper edge is above that bound; otherwise its angle is a lower bound (TERR-5).
- Exact upwind cut: terrain farther than d\_max = (−tan e + √(tan²e + 4c(H\_max − z\_min))) / (2c) cannot rise above the upper edge e, with z\_min the lowest ground in the area's own tiles (−1000 m if none). With H\_max 4810 m and z\_min 560 m: 152 km at 1°, 102 km at 2°, 74 km at 3°, 47 km at 5°, 30 km at 8°, 20 km at 12°, 12 km at 20°, 7.4 km at 30°, 4.2 km at 45°. It never changes a result.
- Far-field bundling: the 6–25 km and 25–150 km bands are sampled once per bundle of m neighbouring lines, on the bundle's centre line, and each line starts from a copy of the bundle's hull. m is the largest power of two with m · spacing / 2 ≤ d\_start · tan(0.125°) (2 lines at 6 km, 8 at 25 km for 13 m spacing). Over the full 150 km it cut 4.2–6.6 M samples to 1.6–2.3 M (2.5–3× fewer); the p99 angle error was 0.03–0.05°, the maximum 0.09–0.26°, and at most 0.014 % of the cells changed state. Fix bundles by line index, so that splitting lines over threads gives identical grids.
- Night: while the sun's upper edge is at or below 0°, every cell is in shade and no terrain is read (SKY-4), so a night step needs no sweep. The measured implementations swept the steps between −3.5° and 0°, and these were their most expensive steps, as lines reach 150 km at low sun; SKY-4 removes them. Of the steps that remain, those just above 0° have the longest lines (see the upwind cut: 152 km at 1°).
- Plan, then compute: load the area's own tiles first (the cut needs the lowest ground), then the upwind tiles; lines are independent and can be split over threads. Keep the last grid's tiles while the next area intersects it at the same zoom, so a new time or the parts of a panned area load only new upwind tiles.
- One sun position per computed area is off from a cell's own sun by at most about 1 min of time at zoom 11, and by about 2 min where reused parts of earlier areas are combined. OVL-3 says which sun an overlay uses, and OVL-4 measures the cells against it.
- Data: a new screen at map zoom 12 reads 45–70 tiles (7–10 MB), mostly zoom-14 tiles in the visible area; a whole day adds up to about 50 zoom-10 and zoom-11 tiles (5–8 MB) for the other sun directions. A 6 × 10 km area at Lauterbrunnen plus 1.7 km margin is 54 zoom-14 tiles (8.9 MB); touching everything would be 291 tiles (41 MB). At map zooms from 11 up to 12 the same view covers four times the ground; with the near terrain at zoom 14 there (TERR-4) that is about four times the zoom-14 tiles, which these runs did not measure.
- Storage: 2 bits per cell (4 cells per byte). A phone screen of 80,000–100,000 cells at 2 pt takes at most 23 KB; a `Normal` day at map zoom 12 on a 411 × 891 pt screen about 6.6 MiB. An image per step would be about 1.4 MB, too much for about 190 steps, so keep grids, never images.

**Drawing**

- One north-up image of the computed area at one pixel per pt, each pixel the state of the cell under its centre, placed on the map by its four corner coordinates (a georeferenced image), nearest-neighbour sampling, no fade. Drawing the rotated grid directly would rotate the hatching with the sun, and the map library interpolated quads in Mercator space; resampling in the image's own Mercator pixel space keeps cells within 1 pt.
- Project the raster once per row and once per column (sines and cosines too), not per pixel: on the phone the `Sun & shade` image dropped from 256 ms to 59–85 ms (85 ms for a step combined after a pan).
- Draw the images opaque and apply the opacity as the map layer's opacity: a change then shows within one frame and redraws nothing, whereas alpha baked into the images would re-render them at every change.

**Days, kept days and reuse after pans**

- Compute in chunks of lines, cancellable between chunks.
- Kept days fit within a quarter of the app's memory limit: on Android 32, 64 or 128 MiB, about 5, 10 or 20 `Normal` days at map zoom 12; on the phone 5 days took 20 of 64 MiB. A day's size is its packed grids; trim after each step, never the shown day.
- Reuse after a camera rest, as shipped: of the kept days OVL-8 allows, the one covering the largest share of the new area, if at least a quarter (a pan of 0.8 screen leaves a fifth: nothing reused; a diagonal pan of half a screen each way: a quarter). The uncovered part is cut, in the new area's Mercator frame, into at most four rectangles (full-width strips above and below, pieces left and right in the middle band); a piece narrower than one cell is widened by one cell into the covered part. A point takes the earlier grid's state inside the earlier area's bounds, else the first part's (part bounds extended by 3 cells). A step whose earlier grid is already combined twice, a night step and a step the earlier day lacks are computed whole, so the depth stays at 2. Take the earlier day's usable grids when the new day is created (not the earlier day itself), count them in its size until combined, and release them when the day completes.
- Options measured for pans (zoom 12, 400 × 850 pt): fixed geographic tiles cost 3.4–7× the CPU per fresh view and 1.5–2.2× per pan; a margin of half a screen per side about 4×; a margin of a quarter screen per side 1.8–2.4× per fresh view. Rejected in favour of showing the previous day's overlay while computing (no extra cost) and computing only the uncovered part.
- A seam between reused and new parts can show where a shadow edge crosses it (up to 2 min of sun position difference); on the phone it was continuous to within a cell.
- Cost of a resolution: a sweep costs ∝ 1 / cell size (lines one cell apart, samples along a line at the elevation data's resolution); a day ∝ (1 / cell size) × steps. `Detailed` costs about 2× `Normal` per day.
- While the visible area's own overlay computes, OVL-6 keeps the previous overlay. An earlier draft fixed this in more detail, and that worked: after a camera move, the previous overlay on its own terrain with newly visible parts untinted; after a change of time or date that the visible area's day lacks, that time's overlay of the most recently used kept day of the same date and resolution that overlaps the view and has that time, else the previous overlay; after a change of resolution or a reconnect, the previous overlay; with no previous overlay, none.
- Background day and kept days (OVL-7, OVL-8), as an earlier draft fixed them: steps nearest to the selected time first, of two equally near the later first; at most half of the processor cores, and at least one, for the background day, all of them for the selected time's overlay; kept days dropped least recently used first, never the shown day.
- Reuse (OVL-8), as an earlier draft fixed it: at each step of a kept day of the same map zoom, compute only the parts of the new area it does not cover; results from one map zoom higher reused the same way.

**Measurements**

- Desktop spike, Lauterbrunnen 46.5935° N, 7.9091° E, 6 × 10 km at zoom 12 (349,000 cells of 13 m), 5 instants, against the point tracer: with zoom-14 samples along the lines, the p95 angle difference was 0.09–0.12° and 0.00–0.13 % of the cells had another state; with zoom-12 samples 0.5–2.1 % (at cliffs), 3–4× cheaper. In a managed runtime a sample cost 65–88 ns. Single-threaded, a time took 73–260 ms with zoom-12 lines and 315–531 ms with zoom-14 lines; on 3 threads, 29–100 ms and 117–202 ms.
- Cost per time, 400 × 850 pt (about 350,000 cells at any zoom), in a compiled prototype:

  | Instant (cut) | Full 150 km | Zoom-12 lines, cut | Bundled | Zoom-14 lines, cut |
  | --- | --- | --- | --- | --- |
  | 21 Dec 12:00 (12 km) | 4.2 M samples, 111 ms | 1.07 M, 28 ms | 0.96 M | 3.9 M, 112 ms |
  | 21 Dec 15:00 (20 km) | 6.2 M, 160 ms | 1.94 M, 53 ms | 1.52 M | 4.9 M, 144 ms |
  | 21 Jun 07:30 (14 km) | 6.5 M, 156 ms | 1.65 M, 41 ms | 1.39 M | 4.7 M, 136 ms |
  | 21 Dec 16:15 (64 km) | 6.6 M, 165 ms | 3.73 M, 110 ms | 1.95 M | 6.8 M, 200 ms |

- Per-cell periods from a day of sweeps at 1° azimuth steps (117 sweeps in December, 259 in June; 18–35 s in a compiled prototype), against the point tracer at 120 cell centres: a median of 0.7 min per day (p90 6.7 min) on 21 Dec, p90 16.4 min on 21 Jun. The point tracer itself, moved by 6.5 m, changes by a median of 0.5 min (p90 14.2 and 24.9 min per day), so the sweep is within the data's own spatial resolution.
- Pan spike (desktop, 411 × 891 pt at zoom 12, synthetic Alpine terrain): a full sweep 105–159 ms; the uncovered half after a half-screen pan 43–63 % of a full sweep, in every direction relative to the sun; a quarter-screen margin per side 181–215 %.
- Phone, Lauterbrunnen area, selected date 2026-10-06, map zoom 11.0–11.2: `Sun & shade` grid of the selected time 606–776 ms (about 30 tiles, nearly all in memory); `Sun & shade` day of 288 steps (144 night) 83.8–92.4 s; memory tiles 64 of 64. Measured with the near terrain at zoom 13 and with night counted below −3.5°.
- Phone, map zoom 12.0, selected date 2026-10-09: a fresh day at 46.6778° N, 8.1365° E, 288 steps (146 night), 235.2 s with tiles read from storage for the first time; grid 441 ms, image 62 ms. After a pan to 46.6552° N, 8.0944° E with `Reused 33 %`: 47.6 s (20 % of the fresh day; 57 % against an 83.8 s fresh day elsewhere), grid 493 ms, image 85 ms. Another pan with `Reused 35 %`: 53.0 s, image 72 ms. Night was counted below −3.5°.
- An agreement check of 200 cells took about 6 min on the phone (about 1.7 s per point horizon); 50 cells, the least CFG-4 asks for, take about 1.5 min.

**Rejected approaches**

| Approach | Why it was rejected |
| --- | --- |
| Per-cell horizon profiles | About 10¹² samples per instant. |
| Per-cell shadow rays | 10–100× the cost of the sweep. |
| Skyline projection per block of cells | Accurate for block radius / near field ≤ 0.08 (p90 ≤ 0.3 min, maximum ≤ 4.7 min) but about 100× the sweep's cost. It survives as far-field bundling. |
| Shadow maps or ray marching on the graphics processor | Hard to test against reference values with explicit tolerances outside the GPU; acne and aliasing. |
| Precomputed server tiles | No backend; the product is offline-first. |
| Terrain inside the viewport only | Misses shadows cast from outside it, a failure mode of some existing sun-shade maps. |
| One elevation pixel per cell, or zoom-12 samples everywhere | Cheaper, but 0.5–2 % of the cells contradict the panel at cliffs. |
| 1° azimuth steps with per-cell interpolation for the day | Not exact at the tape's times. |

**Pitfalls**

- Days were computed again after leaving the app when the computation was tied to the screen's lifetime; switching dates or the overlay off discarded days before they were kept.
- The day's progress stopped one step short (`Day 287/288`) when the last step finished just before progress reporting stopped: record the state again when the day completes.
- Legend swatches drawn with the overlay's translucency were barely visible on the card; opaque swatches fixed it.

### My location

- The map component's built-in location layer did all the drawing: dot, accuracy circle, and a grey "stale" style after a timeout (30 s; POS-4 allows 20 to 60 s). Its stale state doubled as the fresh/old signal for the button; the app added only the button, its state machine (POS-1), the permission flow and the notices. Rejected: drawing the dot with an own layer and an own platform location listener (more code for the same result), a proprietary fused location provider (fails on phones without Google services, no gain offline), and a timeout or "no signal" message while waiting.
- A freshly started location layer is stale and draws the device's last known position grey. POS-4 wants no dot before the first position, so check what the layer draws at the start. Its listener reports only changes, so the app must report the initial "old" state itself, or the button would not know it.
- The layer's stale timer is cancelled when the app goes to the background and restarted on return, so a dot that was fresh stayed red after the return until a new position arrived or the timer ran out (observed on the device). POS-4 makes the last position old on return, so the app has to set that state itself.
- Whether the platform will still show the permission dialog is known only after asking, so a tap without access always asks, and only the answer can say "refused for good". Replaying the tap after a refusal asks again in a loop.
- Repeated taps queued notices of 10 s each behind one another (hence POS-3: a new notice replaces the old one).
- Satellite positioning at 1 Hz drains the battery. When another page replaces the map while the app stays in the foreground, the map view and its location engine must be brought down explicitly; otherwise updates continue behind the page.
- Online, network positioning gives a quick first position with a large accuracy circle; offline only satellites answer, and a cold start without network can take minutes. With approximate access offline no position arrives at all (network positions need a network, satellite positions need precise access): the button waits, and the approximate notice on each tap points to the setting that fixes it.
- Following the position while walking was left out: each pan recomputes the overlay's day, so following a hiker would recompute continuously.

### Place search

The source's terms, its latency and the rejected geocoders are under "Place search source (Photon)".

- Rounding the bias point to 0.1° makes repeated searches hit the saved answer without fuzzy matching (NETW-7, FIND-5); a 0.1° cell is about 11 × 8 km in the Alps, within which Photon's default bias ranks the same. The exact map centre would miss the saved answer after every pan.
- Order: Photon's ranking for `eiger` from Bern lists the peak (58 km) first, then namesakes nearby; nearest first lists it last, hence Photon's order in FIND-4. Photon's `location_bias_scale` did not help: 0.5 ordered as the default 0.2, 0.0 dropped the peak from the 10 results, 1.0 returned Eigers up to 10 500 km away.
- Merge radius: 100 m left `Schynige Platte` as three entries (its results lie 25–194 m apart); 1 km swallowed distinct nearby features of one name; 250 m keeps the two `Eigergletscher` (1240 m apart) apart. FIND-4 allows 200 to 500 m.
- Saved matches without a full-text index: store each title normalized once when saving; select candidates whose normalized title contains the text's longest word; apply the word rule with an allocation-free scan; compute each distance once before sorting. Measured on a desktop JVM with 20 000 saved places, 4 000 of them containing "Eiger", for `eig`: 99 ms cold, 18–33 ms warm with per-name normalization, 10–14 ms with the stored normalized titles (about 10 ms of it the query). At about 200 bytes per place, 20 000 places take about 4 MB. A full-text index was rejected as a second table to keep in sync for thousands of rows.
- The search page's state outlives the page: a text not emptied when the page closes was searched again in the background when the connectivity changed. A flag kept across process recreation once skipped re-opening the search state, and nothing was searched; re-open it whenever it is not open.
- Recorded Photon answers for `eig`, `bachalpsee`, `hoeheweg 37`, `gemmipass`, `schynige` and `bluemlisalphuette`, at Interlaken, served as fixtures for parsing and merging only, as Photon's data changes. The Eiger's OpenStreetMap node is at 46.5776321° N, 8.0054694° E.
- Format distances independently of the device locale (a German locale writes `1,5 km`).
- Long camera flights to a chosen result cross unloaded tiles. The map view is recreated each time the map screen is shown, so setting the camera before showing it places the map at the result without animation code (FIND-7). The overlay needs zoom 11 or more (OVL-2), hence zoom 13 as the floor for points.
- Saved places reveal past searches on the device, hence `Clear saved places`. OpenStreetMap data stored on the device is a cache for the user's own use.
- Device verification of the search is still open: the layout at 360 pt in all three coordinate formats, the timings against the budgets on a phone, and how often requests reach the 10 s limit. The budgets were met on a desktop JVM only.
- Search pause (FIND-2 allows 250 ms to 1 s): 300 ms worked. Saved data (FIND-5), as an earlier draft listed it: a place's key, title, type label, place, region, country code, position, extent and time received; an answer's normalized text, rounded bias point, arrival time and its places' keys in Photon's order.

### Offline regions (apps)

- **One model for both kinds of tile.** A stored tile has a set of owning regions; a tile with no owner is a browsed tile. This one model gives REG-1, REG-6 and REG-7 and avoids the two region failure modes of the first implementation.
- **Stores.** The Android map engine's persistent tile database already behaves as browsed tiles with least recently used out (its ambient cache), and its offline regions are reference-counted pinned tiles. Elevation tiles got their own store that mirrors this: one file per tile, written to a temporary file and renamed, plus an index of validators, freshness, last use and region claims. At start, files without an index entry and entries without a file are dropped.
- **Map engine pitfalls (Android, MapLibre):**
  - Its ambient limit also counts the offline regions, so the app sets it to the browsed limit plus the regions' map size, again after each 16 MiB of download progress and at once after a region completes or is deleted. It must be set before any map loads, or the engine starts with its default of 50 MB and trims the browsed tiles to it.
  - Region sizes reported by the engine count a shared tile once per region, so the regions' sizes can add up to more than the storage used (REG-2, REG-6). With the ambient limit set as above, the browsed map tiles can then exceed `Browsed tiles limit` by the size of the map tiles that regions share; REG-7 has no allowance for that.
  - The offline download cannot read a style from local assets. The region style is given a URL under the reserved `.invalid` domain, answered locally by the app's own HTTP layer and never sent.
  - The engine flags every request of a region download, so a custom HTTP layer can throttle exactly those and pass browsing through at once. Throttling in a generic HTTP interceptor does not work: it cannot tell region requests from browsing.
  - The engine skips tiles already in its store during a region download, and counts tiles answered 404 as done. Its status also counts the style and source (1–2 extra resources).
  - Its database file may not shrink when browsed tiles are evicted. The first implementation showed the file size as `Map tiles`, so the number lagged after lowering the limit, and clearing compacted the file. KEEP-4 counts the tiles' data, not the space they take on the device. Measure storage each time the `Offline maps` page is shown, as clearing or browsing changes it without any region changing.
  - Retries of failed map tiles are the engine's own: as recalled, not verified, server errors are retried after 1 s three times and then with exponential back-off, connection errors with exponential back-off from 1 s, and HTTP 429 after `Retry-After` or `X-RateLimit-Reset`, else after 5 s. Check this against NETW-8 and NETW-9 before relying on it.
- **Background work (Android).** One queue job for all regions, oldest first, with the constraints "network connected" and "storage not low", survives process death and reboot. The job is appended rather than kept, so that a region added while a finishing job has already seen an empty queue still gets a job; at start, the app enqueues it again if a region is not complete. The job scheduler counts a Wi-Fi without internet as connected, so `waiting for network` comes from a monitor of validated internet. Progress is written at most once per second.
- **A region's elevation tiles are fetched one after another,** so a tile that keeps failing holds up its remaining elevation tiles (NETW-8); the map part continues in parallel.
- **Deletion.** The region is marked as deleted first, so it leaves the list at once; the rest (the map engine's region, claims, eviction) runs afterwards. A download cancelled during creation can leave a map-engine region whose id was not yet recorded; storing the app's region id in the engine region's metadata lets the app find and delete such orphans, and lets a resumed download reuse it rather than duplicate it.
- **Last use** of elevation tiles is recorded in memory and written in batches at most every 5 s, so a crash loses at most 5 s of recency. Tests of the eviction order should leave more than 5 s between uses.
- **404 records** of elevation tiles take no space: they are neither counted nor evicted by the limit, and only `Clear browsed tiles` removes browsed ones.
- **Measured:** a zoom-11 region around Lauterbrunnen downloaded on the phone in 20 minutes, resumed after the network was cut, and worked in airplane mode, also after an overlapping region was deleted. A 360 × 780 pt screen covers 6181 map tiles (at least 20.6 min at 5 requests/s); tiles browsed before were claimed without requests, which explains the time. The region's sizes were not recorded; average tile sizes give about 180 MiB of map tiles and 50–60 MiB of elevation tiles per zoom-11 phone region.
- **Values the first implementation computed** (unverified, not oracles). A region of fixed bounds, 46.55–46.65° N, 7.85–7.95° E: 1998 map tiles at tile zoom 17 and 2752 over tile zooms 6–17 (the ±2 % of REG-3 applies); elevation tiles per zoom: 63 at zoom 14, 20 at zoom 13, 20 at zoom 12, 30 at zoom 11, 169 at zoom 10; a region then held zoom 13 over the same margin as zoom 14, where REG-4 needs zoom 13 only as the fallback of TERR-2. A margin of 150 km at 46.6° N moves the southern and northern edges by 1.3490° (±0.0001°) (111.19 km per degree). The region of the visible area at zoom 11 of a 400 × 850 pt map view centred on Lauterbrunnen, 46.5935° N, 7.9091° E: bounds 46.4931–46.6937° N, 7.8404–7.9778° E (recomputed independently and matching); 7406 map tiles and 413 elevation tiles, zoom 13 included as above; 10.5 × 22.3 km; 7406 map requests at 5 per second take 24.7 min, rounded up to 25. Its estimate line (REG-3) read `10.5 × 22.3 km, 7406 map tiles and 413 elevation tiles, about 25 min`.
- **Download estimate and margins** (REG-3, REG-4), as an earlier draft fixed them: one degree is 2π · 6371 km / 360 = 111.19 km; `<w>` = (east − west) · 111.19 km · cos((south + north) / 2), `<h>` = (north − south) · 111.19 km, rounded half up; a margin m extends the latitudes by m / 111.19 km degrees, then the longitudes by m / (111.19 km · cos φ), φ being the extended rectangle's latitude farthest from the equator.

### Settings, About and debug

- Reading the settings once, synchronously, before the first map is created lets the first map follow them; waiting for an asynchronous first value needs more complex wiring (STATE-4).
- A plain typed read of a value stored with another type may fail only where it is used; check the type when reading. A store that cannot be parsed at all was replaced by an empty one; tested with 256 random bytes.
- Debug switches toggled in quick succession: write them in one read-modify-write of the stored switches, or the second write can overwrite the first (found in review).
- `Custom resolution`: hold the values being edited outside the page so that a rotation keeps them. Storing on every slider step started a computation per step; storing when the page is torn down also fired on rotation, stored a half-edited draft and lost the edits (found in review). Store only on an explicit leave, and only values that differ from the stored ones.
- Keep the status lines `Browsed tiles cleared` and `Saved places cleared` in state that survives a rotation; page-local state loses them. Showing the note `Not available while a region is downloading` (REG-7) until the regions' state is known flashes it at every opening of the page.
- The debug box reads one typed collection of the latest values, updated once per computation where the value arises; formatting is a pure function with unit tests for every line.
- Agreement check: a cancelled check first left its "checking" text in the box for good. Its profiles must not be cached as the selected location's. A fixed random seed makes the chosen cells repeatable for the same grid; for a grid combined from an earlier day and new parts, draw the samples from each in proportion to its share of the area.
- Tile counts by source can be derived from counters of store and network loads, with `memory` as the rest; concurrent loads shift counts between storage or network and `memory`.
- The OpenStreetMap Foundation's attribution guidelines accept attribution reachable from an "(i)" button or an About option, and their collapse options (dismiss, first map interaction, after 5 s) suggest an initial display; VIEW-13 follows them.
- Icons were copied as individual vector drawings rather than through a large icon library.
- `Keep screen on` (CFG-2): on Android a window flag set by the map screen and cleared when it is left; on iOS the platform's idle timer, disabled while the map screen is shown and restored on every page and in the background.
- Debug lines of an earlier draft (CFG-4 fixes what each group shows, not its texts): `Grid tiles <n>: <k> kept, <c> memory, <d> disk, <w> network, <u> unavailable`, `Horizon tiles <n>: …`, `Memory <n> of <max> tiles`, `Shown own day|earlier day|previous overlay`, `Cache <n> days, <m> of <max> MiB`; durations `<n> ms` below 10 s (rounded down) and `<s> s` with one decimal, rounded half up, from 10 s; the agreement check started 3 s after the later of the overlay being shown and the check being switched on, on 50 random cells.

### Layout and look

- 360 pt width budget: one row holding a 48 pt button and the coordinates (\~130 pt by estimate) next to a 168 pt toggle needed 8 + 48 + 130 + 8 + 168 + 8 ≈ 370 pt, more than a \~352 pt phone has; the compact layout stacks rows instead (VIEW-11).
- Text labels on a 168 pt toggle wrapped, and a check mark on the selected segment widened it; icons only avoided both but needed the mode's name on the status card and the first-run hint to explain them. A toggle as wide as its column fits each text label on one line, and the filled selected segment needs no check mark.
- Pages without a visible way back confused users (VIEW-2).
- Keep the map screen's state (camera, time, overlay, computed days) in an object that outlives the screen, so that a page visit costs nothing (VIEW-3).
- Edge to edge: centring the crosshair in the safe area instead of the whole map moves it off the selected location by half the difference of the top and bottom insets (VIEW-7).
- Landscape: the panel's width depends on the left inset, and a cutout or navigation bar moves to the left side when the phone is rotated.
- Without UI tests, look and gestures could only be checked on a device. Geometry and texts were pure functions with unit tests (tape scale, strip states, time format, panel width, toggle mapping); the test ids of LOOK-6 make UI tests possible.
- Opening a page and returning (BUDGET-3) was budgeted, not measured on a device.

### A reference layout

Informative (GEN-2, GEN-3): the layout and look that an earlier draft of the spec required, kept as one design that met that draft's rules. An implementation may follow it or not; VIEW-10, VIEW-11, INFO-3 and section 3.11 of the spec decide either way. It differs from the spec in these points:

- Its attribution lines are 16 pt apart, and the 24 × 24 pt link targets of LOOK-5 need 24 pt between lines that hold links (see Cards and badge); the heights below are the draft's.
- It uses three neutral colours that LOOK-1 does not list: Outline #5B6875 for the outlines of inactive controls, Rule #C5CDD5 for decorative dividers, and Mist #EEF1F4 for tonal fills.
- Its sun line is nominally 30 % of the map's shorter side and has no sun symbol at its end; INFO-10 asks for about a third and for the symbol.
- It uses the compact layout also in a landscape window that has less than 240 pt of room for a column beside the crosshair; VIEW-11 names narrow portrait windows.

Sizes are pt at the default text size; text widths were measured with HarfBuzz on the Fontsource variable fonts, from the font's unrounded advances. A window is w × h with insets T, B, L, R; x from the left, y from the top.

**Spacing and type.** Elements 8 pt apart and 8 pt from the safe area's edges unless stated. Type roles (line height 1.3 × size, rounded to whole pt, at every text size; the font's default figures):

| Role | Size | Weight | Line height | Used for |
| --- | --- | --- | --- | --- |
| Title | 23 pt | 700 | 30 pt | Page titles |
| Headline | 19 pt | 600 | 25 pt | `Sunshine …` |
| Heading | 16 pt | 700 | 21 pt | Settings section names, `Regions`, dialog titles |
| Body | 16 pt | 400 | 21 pt | Entry labels, option texts, About lines, region names, storage lines, result titles (at 600), the search field, the empty region list's line, dialog texts |
| Label | 15 pt | 600 | 20 pt | Coordinates, chips, `Now`, toggle labels (700 when selected), `Details`, buttons, notices' actions |
| Secondary | 14 pt | 400 | 18 pt | Values under labels, slider values, region status, the download estimate, search notices, result second lines, notes and results on pages, the hint's text, the details' labels; transient notices at 600 |
| Value | 14 pt | 600 | 18 pt | The details' values, the offline and slowed notices, the status card's notices, legend labels, the progress, result distances |
| Badge | 14 pt | 700 | 18 pt | The state badge |
| Small | 12 pt | 600 | 16 pt | Tape hour labels, attribution lines |
| Mono | 12 pt | 500 | 16 pt | The debug box |

Atkinson Hyperlegible Next and Mono as distributed by Google Fonts lack ′ U+2032 and ″ U+2033 (checked 2026-12-05), so in `46°41′10.7″ N, 7°51′47.5″ E` these two come from the fallback font (LOOK-2). Texts are Ink, except Slate for secondary texts, the progress, result distances, hour labels and the Search page's attribution line, and Paper on Ink, Shade and Night fills.

**Floating elements** (padding as above and below / left and right):

| Element | Size | Fill | Corners | Outline | Shadow | Padding | Content |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Search pill | the column less 56 pt, at least 48 pt tall | Paper | fully rounded | 1 pt Rule | floating | at least 4 pt / 14 pt | `search` 20 pt, 8 pt gap, coordinates in Label |
| Settings, location button | 48 × 48 pt | Paper | 10 pt | none | floating | – | 24 pt icon |
| Attribution button | circle 32 pt across in a 48 pt touch box | Paper | circle | none | floating | – | `info` 20 pt |
| Overlay toggle | the column × 48 pt | Paper, selected Sun | 10 pt | 1.5 pt Ink | floating | – | segments (toggle width − 4 pt) / 2, 1 pt Rule separator, labels ≥ 4 pt from segment edges |
| Status card | content, at most the column | Paper | 12 pt | none | floating | 8 / 12 pt | notice in Value; legend: 16 × 16 pt swatches with 4 pt corners, 6 pt before their labels, 16 pt between the pairs; lines 4 pt apart; 34 pt tall, 56 pt with a one-line notice |
| Attribution card | the column | Paper | 12 pt | none | floating | 8 / 12 pt | Small, 16 pt lines (24 pt apart where they hold links, LOOK-5) |
| First-run hint | the column | Paper | 12 pt | none | floating | 12 / 12 pt | items 8 pt apart |
| Debug box | its longest line, at most the column; as tall as the room left | Paper | 10 pt | none | floating | 6 / 8 pt | Mono |
| Panel, compact | full width, docked | Paper | 16 pt, top only | none | docked | 12 pt, 8 pt + B / 16 pt + L, 16 pt + R | the parts of INFO-3 |
| Panel, wide | W | Paper | 16 pt | none | floating | 12 pt, 8 pt / 16 pt | the parts of INFO-3 |
| Offline, slowed notice | text, at most the column | Ink | 10 pt | none | floating | 6 / 12 pt | Value Paper |
| Transient notice | ≥ 48 pt tall, at most min(safe area − 16 pt, 600 pt) | Ink | 10 pt | none | floating | – / 12 pt | Secondary 600 Paper; action Label Sun |

Floating shadow #3314202B, offset 0, 2 pt down, blur radius 8 pt; docked shadow #2914202B, 2 pt up, blur radius 12 pt (blur radius as CSS `box-shadow`: standard deviation half the radius).

**Map screen graphics.** Crosshair: two lines through the centre reaching 16 pt from it (caps included), Ink 2 pt on Paper 5 pt, round caps. Sun line: nominal 30 % of the shorter side; ends 8 pt before the first floating element within its nominal length plus 8 pt (attribution button: its 32 pt circle); 40 pt where that element begins less than 48 pt from the centre; Sun 3 pt on Ink 6 pt, flat ends; dashed 8 pt drawn, 6 pt gap; dotted 2 pt drawn, 6 pt gap. Position dot: Here disc 14 pt in a 3 pt Paper ring (20 pt); accuracy circle outline 1 pt. Unknown hatching: the point (x, y) pt from the top-left (north-west) corner of the visible area the overlay was computed for (OVL-3), x east and y south, is on a stripe when (⌊x⌋ + ⌊y⌋) mod 8 < 2, at one pixel per pt; on the strip measured from the day's first step's top-left corner, in a swatch from its own; e.g. (4.5, 4.5), (5.5, 4.5), (3.5, 5.5) on a stripe, (6.5, 4.5), (7.5, 7.5) not.

**Layouts.** Compact when the window is in portrait (w ≤ h) and w < 600 pt, and wherever the room for a column beside the crosshair, w/2 − L − 40 pt or w/2 − R − 40 pt, is less than 240 pt; wide otherwise. W = min(360 pt, w/2 − L − 40 pt), Wr = min(360 pt, w/2 − R − 40 pt):

| Window (w × h) | T / B / L / R | W | Wr | Layout |
| --- | --- | --- | --- | --- |
| 360 × 800 | 24 / 34 / 0 / 0 | – | – | compact |
| 400 × 850 | 24 / 34 / 0 / 0 | – | – | compact |
| 412 × 915 | 24 / 34 / 0 / 0 | – | – | compact |
| 599 × 960 | 24 / 0 / 0 / 0 | – | – | compact |
| 600 × 960 | 24 / 0 / 0 / 0 | 260 | 260 | wide |
| 820 × 1180 | 24 / 20 / 0 / 0 | 360 | 360 | wide |
| 800 × 360 | 0 / 0 / 0 / 0 | 360 | 360 | wide |
| 732 × 412 | 0 / 0 / 48 / 0 | 278 | 326 | wide |
| 1280 × 800 | 0 / 0 / 0 / 0 | 360 | 360 | wide |
| 640 × 360 | 0 / 0 / 0 / 0 | 280 | 280 | wide |
| 640 × 360 | 0 / 0 / 48 / 0 | 232 | 280 | compact |

**Compact layout.** Crosshair box x w/2 ± 16, y h/2 ± 16; the clear margin of VIEW-11 is the square x w/2 ± 24, y h/2 ± 24, in both layouts. Top column x L + 8 to w − R − 8 (C = w − L − R − 16) from y T + 8; pill C − 56 pt (coordinates C − 112 pt); top column ends by y h/2 − 24. Give-way minimums: attribution card 32 pt, first-run hint 42 pt, status card 34 pt. Panel inner width w − L − R − 32 pt; its top at least y h/2 + 24 and 64 pt below the top column's lowest item. Location button right edge w − R − 8, bottom 8 pt above the panel; attribution touch box x L + 8 to L + 56, bottom 8 pt above the panel. Panel cases, details collapsed: (a) one date/time line, one headline line; (b) one, two; (c) two, two.

| Window, T / B | Crosshair box | Row 1: pill (width, coordinates); Settings | Toggle segments | Top column ends by | Panel top no higher than | Panel top (a) / (b) / (c) |
| --- | --- | --- | --- | --- | --- | --- |
| 360 × 800, 24 / 34 | x 164–196, y 384–416 | x 8–296 (288, 232 pt); x 304–352 | 170 pt | y 376 | y 424 | y 546 / 524 / 476 |
| 400 × 850, 24 / 34 | x 184–216, y 409–441 | x 8–336 (328, 272 pt); x 344–392 | 190 pt | y 401 | y 449 | y 596 / 574 / 526 |
| 412 × 915, 24 / 34 | x 190–222, y 441.5–473.5 | x 8–348 (340, 284 pt); x 356–404 | 196 pt | y 433.5 | y 481.5 | y 661 / 639 / 591 |

- 360 × 800 (row 1 y 32–80, toggle y 88–136): case (b) panel 276 pt (242 + B) from y 524; location button x 304–352, y 468–516; attribution touch box x 8–56, y 468–516, circle x 16–48, y 476–508; with B = 24 the panel starts at y 534. Case (c) (`Sunday 31 Oct 2027`, `02:30 UTC+1`): 324 pt from y 476. Case (b) with details expanded: content 462 pt + B, panel from y 424 (376 pt), the rest scrolling under the date/time row.
- 400 × 850, case (b): panel from y 574, location button x 344–392, y 518–566; a three-line headline puts the panel at y 549. 412 × 915, case (b): panel from y 639, location button x 356–404, y 583–631.
- Below the toggle (y 144 on): status card y 144–178, or 144–200 with a one-line notice; the offline notice below it y 186–216 or 208–238, alone at `Off` y 144–174 (294.1 × 30 pt, x 8–302.1); attribution card (64 pt) y 144–208, or 182–246 below the offline notice; first-run hint (164 pt) y 144–308, or 182–346. Worst case at 360 × 800: status card with notice, offline notice and a reopened attribution card end at y 310; the debug box gets y 318–376, two lines of 16 pt (6 + 32 + 6 = 44 pt). With no top card at `Off` online it has y 144–376: 13 lines, 43 characters a line (7.58 pt per character).
- 640 × 360, L = 48 (compact): column x 56–632; row 1 y 8–56 (pill x 56–576, Settings x 584–632); toggle y 64–112, segments 286 pt; room ends at y 156. With the offline notice (y 120–150) no status card or top card fits and the panel's top is at y 214. Without it the status card fits at y 120–154, or with a notice takes y 120–156 and scrolls; at `Off` the attribution card takes y 120–156 and scrolls, and the first-run hint (minimum 42 pt) is not shown. Panel tops: y 218, 220 or 204; location button y 158–206, 162–210, 164–212 or 148–196.
- A transient notice's bottom is 8 pt above the panel (compact; y 516 at 360 × 800, case (b)) or above the safe area's bottom edge (wide), centred.

**Wide layout.** Left column x L + 8 to L + 8 + W, right column x w − R − 8 − Wr to w − R − 8; uncapped columns end 16 pt from the crosshair's box. Panel W wide, bottom at y h − B − 8, inner width W − 32 pt; location button's bottom-right corner (w − R − 8, h − B − 8), attribution touch box 8 pt left of it.

| Window, insets | Left column | Right column | Gap to the box | Row 1: pill; Settings | Toggle segments | Panel (b): y | Location button | Attribution touch box |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 800 × 360 | x 8–368 | x 432–792 | 16 pt | y 8–56: x 8–312; x 320–368 | 178 pt | 110–352 | x 744–792, y 304–352 | x 688–736 |
| 732 × 412, L 48 | x 56–334 | x 398–724 | 16 pt | y 8–56: x 56–278; x 286–334 | 161 pt | see below | x 676–724, y 356–404 | x 620–668 |
| 1280 × 800 | x 8–368 | x 912–1272 | 256 pt | y 8–56: x 8–312; x 320–368 | 178 pt | 550–792 | x 1224–1272, y 744–792 | x 1168–1216 |
| 820 × 1180, T 24, B 20 | x 8–368 | x 452–812 | 26 pt | y 32–80: x 8–312; x 320–368 | 178 pt | 910–1152 | x 764–812, y 1104–1152 | x 708–756 |

- 800 × 360: panel inner width 328 pt; cases (a), (b) at y 132–352, 110–352. At a launch after the hint was dismissed (`Off`, online, (b)) the attribution card has y 64–102 (38 of 64 pt) and scrolls; with the offline notice (y 64–94) it keeps 32 pt (y 102–134) and the panel takes y 142–352, scrolling 32 pt. With the first-run hint: hint y 64–106 (42 pt), panel y 114–352 scrolling 4 pt; with the offline notice hint y 102–144, panel y 152–352 scrolling 42 pt.
- 732 × 412, L 48: coordinates get 166 pt (`Decimal`, `Swiss grid LV95` on one line; degrees, minutes, seconds wrap after the comma); the offline notice wraps to 48 pt; panel inner width 246 pt, two date/time lines and the headline `Sunshine 10:09–14:51, 15:11–15:52` on three lines (`Sunshine`, `10:09–14:51,`, `15:11–15:52`): 315 pt, y 89–404. Attribution card (four lines, 80 pt) keeps 32 pt (y 64–96), panel y 104–404 scrolling 15 pt; first-run hint (198 pt) keeps 42 pt (y 64–106), panel y 114–404 scrolling 25 pt.
- 1280 × 800: first-run hint y 64–228 above the panel (y 550–792). 820 × 1180: row 1 and the toggle y 32–80.

**Sun line lengths:**

| Map and situation | Length |
| --- | --- |
| Shorter side 400 pt; nearest element in the way begins 60 pt from the centre; or 30 pt | 52 pt; or 40 pt, passing under it |
| 411 × 891 pt, nothing in the way | 123.3 pt |
| 360 × 800, azimuth 90° | (180, 400) to (288, 400), 108 pt |
| 360 × 800, case (b) | 108 pt in every direction |
| 360 × 800, case (c), panel top y 476 | 68 pt at azimuth 180°; shortened between about 131° and 229°; else 108 pt |
| 360 × 800, case (b), details expanded, panel top y 424 | 40 pt southward, its last 16 pt under the panel |
| 400 × 850, case (b), no top card or the attribution card at launch | 120 pt in every direction |
| 400 × 850, three-line headline (panel top y 549) | 116 pt southward |
| 400 × 850, first-run hint y 144–308; or y 182–346 | 109 pt within about 24° of north; or 71 pt |
| 400 × 850, attribution card reopened at y 246–310 | 107 pt within about 26° of north |
| 412 × 915, case (b) | 123.6 pt in every direction |
| 800 × 360 (wide), case (b) | 108 pt from 0° to 180° at `Off`; 56 pt at 210°; 40 pt at 225°, 270°, 315° (left column ends 32 pt left of the centre) |
| 800 × 360, `Sun & shade`, status card y 64–98 from x 432 | shortened between about 16° and 45°, 80 pt at about 21° |
| 800 × 360, status card with a notice y 64–120 from x 432 | 76.9 pt at 45° |
| 732 × 412, L 48; 1280 × 800; 820 × 1180 | nominal 123.6 pt; 240 pt; 246 pt |

**Information panel.** Parts: date/time row 48 pt per line (date chip, 8 pt, time chip, at least 8 pt, `Now`); 8 pt; badge and headline max(28 pt, 25 pt × lines), the headline 10 pt right of the badge, baselines matching; 12 pt; tape 56 pt; footer 48 pt (`Details` in Label, 4 pt, `expand_more`/`expand_less`; progress in Value Slate); details 8 pt below. Height 12 + 48 r + 8 + max(28, 25 n) + 12 + 56 + 48 + 8 pt, plus B when docked: (a) 220, (b) 242, (c) 290 pt; 732 × 412 wide (r 2, n 3) 315 pt. Expanded details add 8 + 4 × 36 + 3 × 8 + 8 + 36 = 220 pt, 26 pt more with the whole-day text; cells (inner width − 12) / 2 wide (158 pt at 360 pt), 12 pt apart, rows 8 pt apart, 36 pt tall, label Secondary Slate over value Value Ink. Pinned row: a 1 pt Rule line under it while content scrolls beneath.

- 360 × 800, Interlaken, 2025-12-21 12:00 (periods 10:09–14:51 and 15:11–15:52), `Off`: date chip `Sunday 21 Dec` x 16–140.1 (124.1 pt), time chip `12:00` x 148.1–210.6, `Now` x 290.2–344; badge x 16–95.5, headline x 105.5–344 (238.5 pt); `Sunshine 10:09–14:51, 15:11–15:52` (295.3 pt) wraps after the comma; panel 276 pt.
- 360 × 800, 2027-10-31, the second 02:30: `Sunday 31 Oct 2027` (162 pt) + 8 + `02:30 UTC+1` (113 pt) + 8 + `Now` (53.8 pt) = 344.8 pt > 328 pt, so `Now` moves to a second line; the row is 96 pt.
- Inner width 246 pt: `Sunday 21 Dec` + `12:00` + `Now` = 256.4 pt, so `Now` moves to a second line; `Sunday 31 Oct 2027` + `02:30 UTC+1` = 283 pt, so the time chip moves down too.

**Time tape.** 56 pt (40 pt plus the line height of Small); from its top: strip 4–28 pt (a 1 pt Paper line between runs of different states, 1 pt Outline border); hour ticks 28–34 pt, 1.5 pt Slate; hour labels from 36 pt, Small Slate, centred on their ticks; needle 0–34 pt, 3 pt Ink, with a Sun circle 10 pt across and a 1.5 pt Ink edge centred on its top end, drawn above the needle. Visible ends 6 pt corners. A 328 pt tape shows 4 h 41 min.

**Cards and badge.** First-run hint: text (Secondary), attribution lines (Small), `Got it` row; height 12 + 18 × text lines + 8 + 16 × attribution lines + 8 + 40 + 12 pt. At 360 × 800 (inner 320 pt): text on two lines (`Drag the map or tap a point to place the crosshair.`, `Drag the timeline to change the time.`), attribution on three, 164 pt, y 144–308, `Got it` x 277.3–340, y 256–296. At 732 × 412, L 48 (inner 254 pt): three and four lines, 198 pt; above a one-line-headline panel (268 pt, y 136–404) it takes y 64–128 and scrolls. Attribution card: at 360 × 800 three lines, `Map data: © OpenStreetMap contributors, SRTM |` (273.8 pt), `Map style: © OpenTopoMap (CC-BY-SA)`, `Elevation: © Mapterhorn and its sources`, 64 pt (y 144–208); at 732 × 412, L 48 four lines (`Map data: © OpenStreetMap contributors,`, `SRTM |`, …), 80 pt; compact windows at least 536 pt wide (inner 496 pt) fit the first line (495.3 pt), 48 pt. The draft gave the links in these lines no touch minimum; for the 24 × 24 pt of LOOK-5, lines that hold links need 24 pt from one to the next (16 pt lines, 8 pt between them), which makes the three-line card 80 pt and the hint at 360 × 800 180 pt (y 182–362 below the offline notice, still above y 376). State badge: fully rounded pill 28 pt tall, Badge role, `Unknown` plus 10 pt each side (79.5 pt); `Unknown` with a 1 pt Ink outline.

**Narrow windows.** 360 pt compact: row 1 x 8–352 (pill x 8–296, 288 pt, 232 pt for the coordinates; Settings x 304–352); toggle x 8–352, segments 170 pt (344 pt less two 1.5 pt outlines and a 1 pt separator, halved). Coordinates of 46.6863° N, 7.8632° E: `46.6863° N, 7.8632° E` 154.7 pt, degrees, minutes, seconds about 181 pt, `Swiss grid LV95` 138.0 pt. `Sun & shade` wraps only in a toggle narrower than 196.4 pt, so never in the wide layout (Wr ≥ 240 pt); segments are 138 pt at 640 × 360 (Wr 280) and 128 pt at 600 × 960 (Wr 260), and both labels stay on one line.

**Pages.** Top bar 64 pt, 4 pt padding left and right, a 1 pt Rule line under it; `arrow_back` 48 pt target, title 4 pt after it in Title. Content padding 16 pt, width min(600, w − L − R − 32) pt, centred above 632 pt (360 × 800: x 16–344; 1280 × 800: x 340–940). Settings: section names in Heading with 24 pt above and 8 pt below, other items 8 pt apart; choice entries label Body over value Secondary Slate; link entries with `chevron_right`, `Offline maps` with `download_for_offline`. Choice dialog rows: radio button, 16 pt, option in Body. Custom resolution: the two slider entries 16 pt apart. `Offline maps` page: items 16 pt apart; `delete` icon; delete confirmation with text buttons `Cancel` (Ink) and `Delete` (Here) at its bottom right. Search page: top bar 64 pt, back arrow 4 pt from the left, the field to 8 pt from the right edge with 8 pt above and below, clear button `close`; notices and `No places found` 16 / 8 pt padding in Secondary Slate; entries at least 56 pt tall, title Body 600 over Secondary Slate, distance Value Slate at least 8 pt from the texts; attribution line Small Slate.

**Controls and icons.** Icons Material Symbols Rounded, weight 500, fill 0, grade 0, 24 pt unless stated: back `arrow_back`, clear `close`, delete `delete`, details `expand_more`/`expand_less`, link entries `chevron_right`, `Offline maps` `download_for_offline`, search pill `search` 20 pt, attribution `info` 20 pt.

| Control | Look |
| --- | --- |
| Date chip, time chip | Paper, 1.5 pt Ink outline, 10 pt corners, Label, 40 pt tall (48 pt to touch), padding 12 pt |
| `Now` | Mist, no outline, 10 pt corners, Label, 40 pt tall, padding 12 pt |
| Primary buttons | Sun, Label Ink, 1.5 pt Ink outline, 10 pt corners; `Download visible area` 52 pt tall, padding 16 pt; `Got it` 40 pt tall, padding 12 pt |
| Outlined buttons | Paper, 1.5 pt Ink outline, Label, 10 pt corners, 48 pt tall, padding 16 pt |
| Text buttons | no fill, Label |
| Disabled buttons | Mist, no outline, Slate text |
| Switch | on: Ink track, Sun thumb; off: Paper track, 2 pt Outline edge, Outline thumb |
| Slider | active track Ink 4 pt, inactive Outline 2 pt, thumb an Ink circle 20 pt |
| Radio button | selected: Ink ring with an Ink dot; unselected: Outline ring |
| Search field | single line, Mist, 10 pt corners, 48 pt tall, Body, placeholder Body Slate |
| Dialogs | Paper, title Heading, text Body |

Pressed: Mist at 50 % (#80EEF1F4) over the fill (under ANDROID-3 and APPLE-3 the controls follow each platform's conventions, which bring their own pressed feedback). Focus: a 2 pt Ink ring 2 pt outside the edge, following its corners, with a 2 pt Paper ring outside it, so that one of the two rings contrasts with any fill and background.

**Motion.** Details 200 ms; tap to centre and double-tap zoom 300 ms; page transitions the platform's default within 100 ms; the waiting pulse: opacity 100 % to 30 % and back, 500 ms each way; under reduce motion a steady 60 % opacity.

## Performance

The measured cost of each computation stands with its notes above: the horizon under "Terrain horizon and sun periods", the overlay under "Sun & shade overlay", the search under "Place search", a region download under "Offline regions (apps)".

**Targets for internal steps.** Steps that meet these targets leave room for the budgets of BUDGET-3 and BUDGET-4. They bind nothing; an agent may use those that fit the CI checks of BUDGET-2 as CI guards. Where a target was measured, its line says so.

- Camera move and altitude (BUDGET-3, BUDGET-4): the work for a camera move on the interactive path constant in the size of the area and under 1 ms (see "Map and camera"); reading one stored elevation tile at most 5 ms (apps), decoding one at most 50 ms.
- Sun and strip (BUDGET-4): the sunshine state at a newly selected time within 1 ms; the colours of a day's 288 strip steps from a computed horizon within 20 ms, an update of the strip's steps within 5 ms (both measured on a desktop JVM, see "Time tape and pickers").
- Kept days (BUDGET-4): with 50 computed days kept, finding the day to show within 1 ms.
- Search (BUDGET-4): parsing or formatting coordinates within 1 ms; the camera for a chosen result within 1 ms (met on a desktop JVM, see "Place search").
- Offline maps page and storage (REG-2, REG-6, REG-7): the page's first frame within 100 ms; its list of 20 regions with their sizes, and its storage lines, within 200 ms; the space freed by a deleted region's elevation tiles shown within 5 s; removing least-recently-used browsed tiles at most 1 s per 100 tiles, off the interactive path; lowering `Browsed tiles limit` or `Clear browsed tiles` finished within 10 s, with `Clear browsed tiles` showing its result line by then. Lowering the limit and clearing were seen working on the device but not timed.
- Settings (STATE-4, CFG-1, EARTH-5, BUDGET-3): reading the settings at start within 50 ms (never measured); a change of `Overlay opacity` shown within 100 ms; a change of `Coordinates` shown in the next frame; the About section open within 100 ms.
- Debug (CFG-4): recording the debug values slows no computation by more than 1 % (never verified: timings with and without the box were not compared); a new value shown in the box within 1 s.

## External limits

### Elevation source (Mapterhorn)

- Mapterhorn answers 500 for an invalid tile coordinate. After a rebuild, values at a point can shift by decimetres. It publishes no usage policy for its tile endpoint; ask the maintainers before a public release (the answer could change pacing or the endpoint, not the behaviour; SRC-1).
- Mapterhorn's PMTiles archives (planet zooms 0–12, regional zooms 13–18) are byte-identical to its tile endpoint; an alternative transport, not used. For a 100 km × 100 km area: 64 zoom-11 tiles (about 8 MiB), 225 zoom-12 tiles (about 31 MiB), 900 zoom-13 tiles (about 126 MiB).
- Rejected sources, against swissALTI3D 2 m: AWS Terrarium, RMSE 19.2 m (Jungfrau −172 m, unmaintained since 2018), horizon errors up to 1.35° RMSE and 6.68° maximum, i.e. 7.8–39 min; AWS Skadi, RMSE 26.6 m, errors up to 347 m; Copernicus GLO 30, a surface model with trees, RMSE 17.1 m with a +6.6 m bias (Finsteraarhorn −287 m). They cut summits by 30–290 m, which shifts first and last sunshine by up to 39 min.

### Place search source (Photon)

- Photon, measured from a server: terms "please be fair - extensive usage will be throttled", no published limits, no availability guarantee; languages `default`, `de`, `en`, `fr` only (others answer HTTP 400), hence no `lang` (NETW-7); `extent` is ordered west, north, east, south; addresses have no `name`, only `street` and `housenumber`. Without `lat`/`lon`, `eig` near Interlaken returned two Finnish regions first; with them, the Eiger first. Photon found Bachalpsee, Blüemlisalphütte and Grosser Mythen, which GeoNames lacks.
- Latency: 1.2–1.7 s per request on one day; on another, 2.6–9.9 s to the first byte (median about 5 s) whatever the text, bias or limit, and 6–8 s for Photon's own status endpoint, while other hosts answered in 0.08–0.3 s. Four concurrent requests each took about 8 s, so cancelled requests do not delay the next one. On the phone one search took about 11 s. Photon's maintainer gives "well below 1 s" as the public server's baseline. The app's own share is the 300 ms pause plus at most 50 ms.
- Rejected geocoders: Nominatim (forbids search while typing, 1 request/s for the whole app, and asks that an app can be switched off without an update) and swisstopo's search service (fast, 0.3–0.7 s, but Switzerland only and weaker matching). Also rejected: Overpass (its policy discourages apps using public instances as a backend), paid geocoders (an API key in the app) and a bundled gazetteer (GeoNames worldwide: 7.4 M rows, 92 MB compressed, 300–551 MB as an index; mountains only 1.09 M rows, 15 MB, 47–85 MB). Searching place names of downloaded regions offline is a possible later feature.

### Requests, headers and pacing

- **Headers observed:** Mapterhorn answers 200 and 404 with `cache-control: public, max-age=604800`, without an ETag, and with a `last-modified` on some answers only (on 2026-12-08: on 548 of the 1057 pinned tiles of `spec/testdata/`, and on none at zoom 14); OpenTopoMap with `max-age=604800`, an `etag` and an `expires`; Photon with `max-age=3600` and no validators. OpenTopoMap's preflight answer allows only the request headers `Origin`, `Authorization` and `Accept` (hence NETW-2: no custom header). A tile without a validator has no conditional request in NETW-5: once expired, it is downloaded again.
- **Rate limiter.** Starts spaced at least 200 ms apart plus 2 slots per server meet NETW-4; a token bucket of 5 would allow bursts of 5 at once. Tested with virtual time; the 200 ms spacing was also seen on the device.

## Platforms

### Android

- Experimental toolkit components were avoided on Android: the top bar is a plain row, and the clock dialog is the platform's own, as the toolkit's time picker was still experimental. Native controls and dialogs keep the platform's look (LOOK-2, ANDROID-3).
- The map engine's tile store and the background work of a region download are under "Offline regions (apps)"; the location layer is under "My location"; `Keep screen on` is under "Settings, About and debug".

### iOS

- The earlier implementations left one iOS note, the idle timer for `Keep screen on`, under "Settings, About and debug"; the last section holds what a first look at the platform found.

### Web

- Text widths on the web: Chromium 153 rounded each glyph's advance to a whole px under `text-rendering: auto`, so layout scenarios failed only on CI; `text-rendering: geometricPrecision`, also on the canvases that measure text, gave the font's unrounded advances (web generation 1).
- Web Workers and the simulated clock: see "Way of working".

## Process

### Tooling and review

Practices of the Weyerguet project, which was generated the same way:

- **Spec tooling.** OpenSpec, the latest stable version at the time of the generation, pinned exactly; one generator of feature files, shared by the three platforms.
- **Tests.** Property-based tests for the calculations. Mutation testing of the calculations late in a generation and in the background, so that no point of GEN-15 waits for it, with the surviving mutants in the generation report; in CI only outside the checks of a pull request.
- **Step definitions** written by the test author against the test ids (LOOK-6) and the case runner, not by the agent that implements the feature they test.
- **Code checks.** Each platform's usual linter and formatter with zero findings, and no suppression without a written reason. Toolchains pinned; dependency updates with a waiting period.

### A recommended order

One way to run a generation (GEN-13), from web generation 1 (23 h, 23 subagents). GEN-13 fixes only the order of its three points; the agent can change the order within them, the split, the names and the way of working below.

**Order.** Each step is one OpenSpec change, proposed, applied, verified and archived. Step 2 writes every requirement and scenario; the changes of the later steps change none, set `skip_specs: true` in their `.openspec.yaml` and are archived without spec updates. The first generation does the calculations first, as the cases check them without a map, a screen or a device.

| # | Step | Delivers | Done when |
| --- | --- | --- | --- |
| 0 | Phase 1 (GEN-12) | What the agent checked, and its questions for the product owner, in one message | The product owner has answered and given the go |
| 1 | Setup with `spec-driven-setup` | The OpenSpec scaffold, CI, the local check script, the roadmap and the instructions for agents | The setup's own check passes |
| 2 | `add-specs` | The requirements and scenarios of every rule, for all three platforms, written with the approved step vocabulary `openspec/STEPS.md` (QA-1) | Strict validation and the rule check of QA-1 pass |
| 3 | `add-test-harness` | A generator of the scenarios' runnable copies and the scenario check (QA-1), the rule check, the lock of QA-5, the report check of QA-3, the CI list of the trust-critical files and the scenarios that a pull request changes (QA-8), the website's case runner (QA-4) | The three proofs of GEN-13, point 2, pass |
| 4 | `web-calculations` | Sun, time, elevation, horizon, sunshine at a point, coordinates and LV95 (section 2), and the calculations of the place search (FIND-4, FIND-6) | Every case of these kinds passes |
| 5 | `web-map-and-time` | The map, the crosshair, time selection, the information panel and the sun line (sections 3.1 to 3.4, 3.10 and 3.11) | Their scenarios pass |
| 6 | `web-overlay` | `Sun & shade` (section 3.5) | Its cases and scenarios pass, and so do the CI timing tests of BUDGET-2 |
| 7 | `web-location-search-settings` | My location, place search, settings, About and debug (sections 3.6, 3.7 and 3.9) | Their scenarios pass |
| 8 | Review and documents | A review by an agent with a fresh context, the fixes, the documents of GEN-10 | Every point of GEN-15 holds, apart from the open pull request |

A spec probe (GEN-14) does steps 0 to 4, with the scenarios checked and the website's step definitions written against a stub, and stops. Web probe 1 took 2 h 11 min after the go and cost $166. Its timed steps: setup and vocabulary 14 min, scenario writing 24 min, checking 12 min, calculations and cases 25 min, step definitions 30 min, consolidation and report 22 min. Web probe 2 took about 4 h 50 min and cost $125: about 1 h for the spec work, and about 3 h for runs of the whole suite against the stub (85 min locally, 1 h 36 min in CI), which GEN-14 does not ask for: there, each step definition runs at least once. A later generation takes steps 1 to 3 from `main` (GEN-11), adds its platform's part of the harness, and does steps 4 to 8 for its platform, with the offline regions of section 3.8 for an app.

### Way of working

- Plan before building: how to split the work, in which order, and how to check each part.
- A team of subagents with different roles: for example an architect, implementers, a test author, a tester and a reviewer with a fresh context.
- Scenarios checked before any app code by agents that did not write them, for example two per group of capabilities. In web generation 1 three checkers fixed 31 scenario defects and found 4 of the 14 gaps that change what a user sees; phase 1, the scenario authors and the checkers together found 61 % of all findings for 22 % of the cost, which is why a probe stops after them. In web probe 1, eight checkers fixed 85 scenario defects and found the most important ones, such as scenarios that a correct app would fail; in web probe 2 the checkers found 105 defects, about 55 of them in scenarios that a correct app would fail.
- OpenSpec 2.2.0's strict validation rejects a requirement text over 500 characters, so a long rule becomes several requirements (QA-1).
- How simulated time passes while the app's own limits hold work back must be settled before the first step definition is written; `openspec/STEPS.md` defines it (QA-6). Web generation 1 lost about 4 h to this question.
- Small contexts: 82 % of web generation 1's spend re-read or re-wrote context. A wait of more than about 5 minutes lets the prompt cache expire, so an agent that waits for a 30–70 min suite pays for its whole context again. Implementers run the scenarios of their task, which take minutes; fixes go to fresh, small agents.
- Full suites in the background or on CI: the functional tests in parallel shards, the timing tests in one serial job. A full web run took 29–38 min; with 4 shards its functional part would take about 10 min.
- Each agent with its own ports and scratch folders, and no reuse of a running preview server: agents collided on test-server ports, a shared scratch folder was overwritten, and a reused `vite preview` served old builds.
- An orchestrator that compacts or restarts its context at step boundaries and keeps a wake-up for each background run; in web generation 1 it ended its turn while a run went on, and the product owner had to nudge it three times.
- Time to fix what the review and the stability runs find. The first full series found most of what repeated runs found (4 app bugs and 3 harness bugs); later series found mainly measurement noise.
- Long series and mutation testing run detached and incrementally, so that a restart of the machine does not lose them: two container restarts cut a series and a mutation run. Mutation testing found no gap in the spec.
- Each finding marked, when it is logged, as a contradiction, an everyday gap or a decision of the agent (GEN-6), so that the report needs no later sorting, and checked by an agent with a fresh context before the report: web probe 2 marked 7 contradictions and 14 gaps, of which such a check kept 1 contradiction and no everyday gap.
- Web Workers do not see Playwright's simulated clock (QA-6); web probe 2 therefore timed every rule on the main thread.

## From the test generations of December 2026

Measured on spec 0.12 on 13 and 14 December 2026 by three test runs in Linux cloud sessions, without GitHub and without CI: a web spec probe, an Android run and an iOS calculation run. None built a whole app.

**Decoding elevation tiles (TERR-1)**

- Web: libwebp compiled to WebAssembly decoded the pinned WebP tiles; the elevation and horizon cases passed with it.
- Android: the cases gave the same results on the JVM, with a JVM WebP decoder, and through Android's own `BitmapFactory` under Robolectric.
- iOS and Linux: the usual iOS path, ImageIO to CGImage to CGContext, colour-manages and premultiplies, and ImageIO does not exist on Linux; libwebp 1.5.0 (decoder only, BSD-3), vendored as a SwiftPM C target, served the app's code and the case runner alike and added 2.3 s of build time.

**Cases and calculations**

- Web probe: the 96 cases took about 15 min, part of which may be the probe's unoptimised code; an overlay case took 15 to 80 s, and `ref-65` about 6 min, after it had run out of memory at 8 GB until its rays were batched.
- Android: the JVM case runner took 2 min 29 s for the 96 cases, and 2 min 52 s through `BitmapFactory` under Robolectric.
- Swift on Linux: the 96 cases took 301 s, of which 293 s went to the 12 overlay cases.
- Swift: tracing a ray per cell took 10 to 40 s per view, against the 500 ms of BUDGET-4; the sweep under "Sun & shade overlay" is the way that worked.
- Web probe: its first night overlay took about 60 ms; without trigonometry per cell it took 13 to 17 ms for 85 626 cells (BUDGET-4: 20 ms).
- Android: the night overlay cases `ref-64-z12` and `ref-64-z17` passed with no tile read (SKY-4).
- With the eye on the ground (TERR-4) no sun-periods case moved; in Swift, `ref-60` gave 10:09:01–14:51:10 and 15:11:13–15:52:24, and the upper bounds of `ref-48` to `ref-51` shifted by less than 0.01°.
- Swift: the calculations of section 2 built on Linux with Swift 6.4.3, Foundation, Dispatch and the vendored libwebp alone (clean release build 19.3 s, debug 7.5 s, incremental 4 s); that the package compiles for iOS was not verified.
- Swift on Linux carries its own time zone data (2025b in 6.4.3), while iOS uses the system's.

**Android without an emulator (GEN-19)**

- The cloud session had no `/dev/kvm`, so no emulator ran; the scenarios ran on Robolectric, 60 sample scenarios in 1 min 39 s.
- A Robolectric test that drives the main activity showed the headline of GEN-15, `10:09–14:51` and `15:11–15:52` at Interlaken on the pinned tiles.
- Only an emulator or a device can check: the system bars' insets, the real permission dialog, the notification shade, an image without Google Play services, the foreground-job policy, the system ending the process, Doze and real location.
- Robolectric records a foreground job's notification also when the permission to notify is refused, where a device hides it from Android 13 on; the step definition has to model the platform there.
- Robolectric picks the Android version per test class or method (`@Config(sdk = …)`), before any step runs; an emulator job picks it by the image it boots.
- Toolchain: the SDK installed in 5 s (command-line tools, `platforms;android-36`, `build-tools;36.0.0`), the first build took 1 min 06 s, and the debug APK was 27.7 MB.
- `androidx.core` 1.9 or later adds `<application id>.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION` to the merged manifest (ANDROID-2 does not count it); removing it breaks `ContextCompat.registerReceiver` with `RECEIVER_NOT_EXPORTED` below Android 13, which WorkManager uses.

**Registries and tools**

- Maven Central (`repo1.maven.org` and `repo.maven.apache.org`) answered 429 for Robolectric's 165 MB native runtime jar; Google's mirror, `https://maven-central.storage-download.googleapis.com/maven2/`, answered 200 and worked as the first repository in Gradle.
- Robolectric downloads its `android-all` runtime jars from Maven Central at the first test run unless `robolectric.dependency.repo.url` names another repository, so the first run needs the network.
- `npx openspec` sends anonymous usage statistics unless `OPENSPEC_TELEMETRY=0` is set.
- Through the session's proxy, `github.com` answered 403 and 400 while `api.github.com` answered 200.

**Clocks, timers and test harnesses (QA-6)**

- Compose runs its double-tap timeout on its own frame clock: with the simulated clock advanced and Compose's test clock not, a single tap never reached the app; advancing `composeTestRule.mainClock` together with the simulated clock fixed it.
- The timeouts of OkHttp and HttpURLConnection and MapLibre's tile retries run on real time and take no clock from outside; a timeout of the app's own, on the app's scheduler, worked for the elevation requests (NETW-6), but cannot reach a map library's own tile loading, whose timers were switched off or set to fire later than the app's.
- On iOS, `URLSession` has no connect timeout, reuses connections and runs its timeouts on the real clock; the reading taken was a timer of the app's own per request.
- Playwright cannot show or observe a browser's permission prompt, answers a routed request before any CORS preflight, and cannot fill the browser's HTTP cache.
- Against a stub with the test ids and no behaviour, 124 of 252 web scenarios passed: many assert an absence or a default state, and prove nothing before the implementation exists.

**iOS without macOS (GEN-19)**

- Xcode, the iOS SDK, the simulator and XCUITest exist only on macOS, so a Linux session builds and tests nothing of the app; only the calculations and their cases ran.
- GitHub's `macos-26` image of 2026-11-30 had Xcode 26.0.1 to 26.6 and simulators of iOS 26.2, 26.4 and 26.5 only; one loop through CI was estimated, not measured, at 5 to 15 min.
- Background downloads, read from Apple's documentation and forums and not tried: a background `URLSession` with one task per tile cannot pace its starts or back off while the app is suspended; `beginBackgroundTask` gives about 30 s; a `BGProcessingTask` runs when the system chooses; a `BGContinuedProcessingTask` fits best (APPLE-3), though developers report that it can expire early with the screen locked.
- An iOS app is not told whether the user or the system ended it; only the system's scene restoration tells the two apart (APPLE-3), and XCUITest has no call that swipes an app away.
- UIKit's pickers follow the device's 12-hour or 24-hour setting; the reading taken for the 24-hour clock of APPLE-3 was a sheet whose picker has the locale `en_GB`.
- iOS reports two free sizes; `volumeAvailableCapacityForImportantUsage` is the one that counts the space the system would purge (APPLE-3).
- iOS backs up `UserDefaults` and offers no exclusion for it; a file can be marked `isExcludedFromBackup`, and whether that also keeps it out of a direct device-to-device transfer was not verified (PRIVACY-3).
- Smart Punctuation, on by default, turns a typed `'` into `’` and `"` into `”`, which is why FIND-6 accepts them.

**Servers**

- Mapterhorn (12 tiles, medium confidence): the Ligurian Sea and the Adriatic answered 200 with flat tiles of 0 m (52 bytes) at zooms 12 and 10; 404 came only farther out, in the mid-Atlantic (zooms 12, 10 and 8) and the North Sea (zoom 12).
- Mapterhorn: Lake Geneva is a flat 372 m, and the coast at Nice holds −1.5 to 228 m, so heights below 0 m occur on coasts.
- Headers on 14 December 2026: Mapterhorn sent `max-age=604800` with `age: 203271` from its CDN, and OpenTopoMap `max-age=604800` with an `Expires` only 2 days ahead (NETW-5).
- Photon reset the TLS connection through the session's proxy on 3 of 9 first attempts in the web run, and a retry worked; in the Android run it timed out. Hermetic tests are not affected; a live smoke check would be flaky.
- Photon's order (5 queries, bias 46.7° N, 7.9° E, limit 10) put the well-known place first in 4 of 5: `eiger`, `eig`, `zermatt` and `oeschinen`, not `sbb`.
- For `zermatt`, the railway station lies about 380 m from the town's node, so a merge distance of 500 m (FIND-4) hides it behind the town; the cable car station, about 850 m away, stays.

**Cost of the runs**

- Web probe: about 2 h (7 046 s, 267 tool calls) for the requirements of 132 rules with 285 scenarios, the checks, the calculations with the 96 cases, and 217 step definitions against a stub; writing the requirements and scenarios took 10 min of it.
- Android run: about 70 min, of which the toolchain took 5 min, the calculations with a JVM case runner for all 16 kinds of case 14 min, and the Robolectric world with its step definitions 14 min.
- iOS calculation run: the calculations in Swift with their case runner took 20 min.
