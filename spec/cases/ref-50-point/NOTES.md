# ref-50-point

**Input.** Observer at Interlaken, 46.6863° N, 7.8632° E (H = 4810 m there, ref-52); the terrain of
ref-48. Synthetic sun: azimuth 90°, upper edge 20° and 5°. The state at the observer is checked.
README 2.5 defines the fields of the terrain.

**Expected values.** Analytic, exact state: as ref-48 (lower bound 2°, upper bound 12.09° at 90°).
With the sun's upper edge at 20° the state is sun (above 0° and above the upper bound, LIGHT-1); at
5° it is unknown (above 0° and between the bounds). The overlay cell in the same situation is
ref-50-cell-sun and ref-50-cell-unknown. Both upper edges are above 0°, as unknown needs; ref-83 is
the counterpart at night.

**Catches.**

- An incomplete horizon treated as its lower bound: sun at 5°.
- Unknown whenever the horizon is incomplete: unknown at 20°.
- The centre instead of the upper edge compared (not visible here, as the sun is synthetic; ref-21
  catches it).
