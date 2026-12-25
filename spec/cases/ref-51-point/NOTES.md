# ref-51-point

**Input.** Observer at Interlaken, 46.6863° N, 7.8632° E (H = 4810 m there, ref-52); terrain as
ref-51-horizon (the ground at the observer is 2498.3 m, otherwise as ref-48). Synthetic sun: azimuth
90°, upper edge 8°. The state at the observer is checked.

**Expected values.** Analytic, exact state: the sun's upper edge at 8° is above 0° and above the
upper bound 6.52° (ref-51-horizon), so the state is sun (LIGHT-1).

**Catches.**

- An upper bound computed from a fixed height instead of the ground at the observer (from 498.3 m:
  12.09°): unknown.
- The height bound 8849 m: upper bound about 17.5°, unknown.
