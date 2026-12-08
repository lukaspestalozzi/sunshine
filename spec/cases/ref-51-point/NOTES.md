# ref-51-point

**Input (B.6).** Observer at Interlaken, 46.6863° N, 7.8632° E, B.6's default anchor (H = 4810 m
there, REF-52); terrain as ref-51-horizon (anchor's ground 2498.3 m, eye 2500 m, otherwise as
ref-48). Synthetic sun (B.6): azimuth 90°, upper edge 8°. "The point": the state at the observer.
The case's `[input]` writes B.6's row field by field (README 2.5, 2.6).

**Expected values.** B.6 (analytic, exact state): eye at 2500 m, otherwise as REF-48; the sun's
upper edge at 8° is above the upper bound 6.51°, so the state is sun (DOM-26).

**Catches.**

- An upper bound computed with the eye at 500 m regardless of the eye (12.09°): unknown.
- The height bound 8849 m: upper bound about 17.5°, unknown.
