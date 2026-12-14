# ref-54-shade

**Input.** A 400 × 850 pt map view at map zoom 12, `Normal` (2 pt cells, about 26 m), centred on the
anchor at Interlaken, 46.6863° N, 7.8632° E; the ground at the anchor is 500 m; the sector of ref-44
(100.0–100.1 km, 80°–100°, 4000 m above h_eye, the anchor's ground); the plain elsewhere. Synthetic
sun: azimuth 90°, upper edge 1.80°, used for every cell. "The cell" is the one that contains the map
centre; its sample point lies within about one cell of the anchor, which changes the angles involved
by less than 0.01°. The sector spans 80° to 100°, about 35 km across at 100 km, so every cell near
the centre sees it at azimuth 90°. README 2.5 defines the fields of the terrain.

**Expected values.** Analytic, exact state: the only terrain above a cell is a peak 4000 m higher,
100 km away towards the sun; the horizon there is 1.90° (as ref-44). With the upper edge at 1.80°
the cell is in shade (above 0°, at or below the horizon, LIGHT-1); at 2.00° it is in sun
(ref-54-sun).

**Catches.**

- Terrain beyond some distance (e.g. the 20–30 km of a cut computed for higher sun) ignored: sun at
  1.80°.
- Far terrain taken from a line beside the cell's own direction: it could miss a narrower peak; not
  caught with this wide sector.
