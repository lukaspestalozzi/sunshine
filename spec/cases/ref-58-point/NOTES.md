# ref-58-point

Interlaken, 2025-12-21 15:00 UTC+1, Europe/Zurich, on the pinned tiles of T-INT.

**Expected values.** Point state shade, exact. Oracle: consistency with ref-60, whose sun periods
are 10:09–14:51 and 15:11–15:52 (no sun from 14:51 to 15:11: the sun is behind a peak at about
215°). The state follows LIGHT-1: the upper edge (SKY-2) against the horizon of the position
(TERR-4, TERR-5) at the sun's azimuth, interpolated between grid azimuths as TERR-4 says.

**Catches.**

- A horizon that misses the narrow peak between the 210° and 220° samples of the plausibility
  horizons in `spec/testdata/SETS.md` (an azimuth grid coarser than 0.25°, or no interpolation):
  sun.
- Terrain read at the wrong data zoom near the observer, or pixel corners instead of centres.
- The time read as UTC (16:00 local: the sun has set behind the terrain; that is shade too, so not
  caught here; ref-60 catches it).
