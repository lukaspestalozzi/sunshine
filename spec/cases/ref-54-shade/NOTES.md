# ref-54-shade

**Expected values.** B.6 (analytic, exact state): the only terrain above a cell's eye is a peak 4000
m higher, 100 km away towards the sun; horizon 1.90° (as ref-44) → shade with the upper edge at
1.80°, sun at 2.00°. Here: upper edge 1.80° → shade.

**Readings.** The overlay of a 400 × 850 pt map at map zoom 12 centred on Interlaken, `Normal` (2 pt
cells), with the synthetic terrain anchored at the map centre: B.6 names only "an overlay cell"; the
checked cell is the one that contains the map centre. Its sample point lies within about one cell
(26 m) of the anchor, which changes the angles involved by less than 0.01°. The sun is synthetic,
azimuth 90°. The peak is a ring sector 100 m deep at 100 km over azimuths 80°–100°, as in ref-44;
wider than SHADE-3's allowed sideways offset at 100 km (d · tan 0.125° = 218 m).

**Catches.**

- Terrain beyond some distance (e.g. the 20–30 km of a cut computed for higher sun) ignored: sun at
  1.80°.
- No curvature and refraction (horizon 2.29°): shade at 2.00°.
- The cell's horizon taken from far data offset sideways by more than SHADE-3 allows (it misses a
  narrower peak; not caught with this wide sector).
