# ref-83

**Input (B.6).** Observer at Interlaken, 46.6863° N, 7.8632° E, B.6's default anchor (H = 4810 m
there, REF-52); anchor's ground 500 m (eye 501.7 m, HOR-2); the plain at 0 m; missing heights at
3–151 km, 300°–320°, B.6's "tiles beyond 3 km to the north-west are unavailable" (their far end lies
past 150 km, so the ray has no available point beyond the gap, HOR-6). Synthetic sun (B.6): azimuth
310°, upper edge −3.3° and −12°. "The point": the state at the observer. The case's `[input]` writes
B.6's row field by field (README 2.5, 2.6).

The sun reaches both positions (HOR-5): at 46.69° N it crosses azimuth 310° with its upper edge
between −58.8° and −3.08° in the year (highest on 20 June, at about 21:44 UTC+2). It stands at 310.0°
with its upper edge at −3.30° on 2025-06-13 at 21:43:28 UTC+2, and crosses 310° at about −12° in early
May and early August. As the sun never rises above −3.08° there, HOR-5 lets a profile stop early at
310°, but only with the sunshine of the full profile.

**Expected values.** B.6 (analytic, exact state): every available point of the ray at 310° lies on
the plain at 5 m ≤ d < 3 km and appears at α = atan(−(501.7 / d + 6.83 × 10⁻⁸ · d)), which rises with d
up to √(501.7 / 6.83 × 10⁻⁸) ≈ 85.7 km; so the lower bound (HOR-6) is that of the last sample before
3 km: −9.51° (−9.53° to −9.51°, as that sample lies within half a zoom-12 pixel, 6.5 m, of 3 km).
HOR-7: upper = atan(max over d ≥ 3 km of (4810 − 501.7 − d² × 6.83 × 10⁻⁸) / d), largest at d_gap =
3 km (the eye is below H): atan((4308.3 − 0.6) / 3000) = 55.1°. The horizon is incomplete (DOM-25).
Upper edge −3.3°: above the lower bound, at or below the upper bound → unknown (DOM-26); −12°: at or
below the lower bound → shade.

With the first sun the badge reads `Unknown` (the upper edge is at or above −3.5°, SUN-6) and the sun
line is dotted (SUN-9); a profile that records "always blocked" at 310° shows `Night` and a dashed
line instead. The sun periods of the day are the same either way: the instant is night (PSUN-7).

**Catches.**

- A profile that stops early at azimuths the sun reaches only low and records "always blocked" there
  whatever the data: shade at −3.3°. The first web generation did this: it skipped every azimuth
  where the sun's upper edge stays below the horizon of this eye over terrain at −1000 m out to
  150 km (−1.16°), less 0.2°, a horizon that is the lowest possible only where all terrain is known.
  Its code gave shade, shade here before its fix (commit 34022e2 on its branch) and unknown, shade
  after it.
- Missing data read as flat ground, as the plain or as 0 m (HOR-6 forbids a default): a complete
  horizon of −0.67° (the plain about 86 km away), shade at −3.3°.
- A ray that stops at its first missing point and calls the azimuth complete: −9.51°, sun at −3.3°.
- Unknown wherever the horizon is incomplete, the lower bound ignored: unknown at −12°.

Not caught: a wrong upper bound that stays above −3.3° (HOR-5 lets a profile record less above the
−3.08° that the sun reaches there).
