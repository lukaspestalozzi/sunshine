# ref-58-point

Interlaken, 2025-12-21 15:00 UTC+1, Europe/Zurich, on the pinned tiles of T-INT.

**Expected values.** B.7: point state shade. Oracle: consistent with REF-60, whose sun periods are
10:09–14:51 and 15:11–15:52 (no sun from 14:51 to 15:11: the sun is behind a peak at about 215°).
Exact state (B.7). The state follows PSUN-2: the upper edge (DOM-22) against the crosshair's horizon
profile (HOR-1 to HOR-8) at the sun's azimuth, interpolated as PSUN-3 says.

**Catches.**

- A horizon that misses the narrow peak between the 210° and 220° samples (azimuth grid coarser than
  0.25°, or no interpolation; B.9's table in `spec/testdata/SETS.md`): sun.
- Terrain read at the wrong data zoom near the observer, or pixel corners instead of centres.
- The time read as UTC (16:00 local: the sun has set behind the terrain; that is shade too, so not
  caught here; ref-60 catches it).
