# ref-59-point

Interlaken, 2025-12-21 12:00 UTC+1, Europe/Zurich, on the pinned tiles of T-INT.

**Expected values.** B.7: point state sun. Oracle: consistent with REF-60, whose sun periods are
10:09–14:51 and 15:11–15:52 (12:00 lies well inside the first period). Exact state (B.7). The state
follows PSUN-2: the upper edge (DOM-22) against the crosshair's horizon profile (HOR-1 to HOR-8) at
the sun's azimuth, interpolated as DOM-25 says.

**Catches.**

- A horizon raised by a wrong eye height, by terrain heights in feet, or by heights read from the
  wrong tiles: shade.
- The time read as UTC (13:00 local: still sun; not caught).
- The centre compared at the wrong azimuth (e.g. azimuth from south): the sun at 173.5° tested at
  353.5°, where the horizon is about 26.6°: shade.
