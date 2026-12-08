# ref-50-point

**Input (B.6).** Observer at Interlaken, 46.6863° N, 7.8632° E, B.6's default anchor (H = 4810 m
there, REF-52); the terrain of ref-48 (B.6: "As REF-48"). Synthetic sun (B.6): azimuth 90°, upper
edge 20° and 5°. "The point": the state at the observer. The case's `[input]` writes B.6's row field
by field (README 2.5, 2.6).

**Expected values.** B.6 (analytic, exact state): as REF-48 (lower bound 2°, upper bound 12.09° at
90°), with the sun's upper edge at 20° → sun (above the upper bound, DOM-26), at 5° → unknown (above
the lower bound, at or below the upper bound). B.6 also states the overlay cell in the same
situation; that is ref-50-cell-sun and ref-50-cell-unknown.

**Catches.**

- An incomplete horizon treated as its lower bound: sun at 5°.
- Unknown whenever the horizon is incomplete: unknown at 20°.
- The centre instead of the upper edge compared (not visible here, as the sun is synthetic; ref-21
  catches it).
