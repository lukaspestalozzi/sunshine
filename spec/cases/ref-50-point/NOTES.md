# ref-50-point

**Expected values.** B.6 (analytic, exact state): as REF-48 (lower bound 2°, upper bound 12.09° at
90°), with the sun's upper edge at 20° → sun (above the upper bound, DOM-26), at 5° → unknown (above
the lower bound, at or below the upper bound). B.6 also states the overlay cell in the same
situation; that is ref-50-cell-sun and ref-50-cell-unknown.

The sun is synthetic (README 2.6): azimuth 90°, the direction of REF-48, and the given upper edge.

**Readings.** As ref-48. "The tile … away is unavailable" is written as a `missing` ring sector: the
points of the ray at those distances have no height (HOR-6). The near end of the missing range is
the distance B.6 names, which is the d_gap of HOR-7; its far end does not change any expected value.

**Catches.**

- An incomplete horizon treated as its lower bound: sun at 5°.
- Unknown whenever the horizon is incomplete: unknown at 20°.
- The centre instead of the upper edge compared (not visible here, as the sun is synthetic; ref-21
  catches it).
