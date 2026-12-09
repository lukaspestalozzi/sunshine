# ref-81

Viganella church, 46.0519° N, 8.1939° E, 2025-10-15, Europe/Rome, on the pinned tiles of T-VIG.

**Expected values.** B.8: at least one sun period (24 days before the computed start of the season,
27 days before the documented start). Oracle: (verified: documented sunless season, the date lies
outside it). Exact: at least one known period of at least 1 min (PSUN-6).

**Provenance.** The computed season comes from a reference computation independent of the app, on
Mapterhorn tiles fetched in September 2026 at the reference resolution of PSUN-8, with NOAA's sun
position, continuous refraction 1.02 / tan(h + 10.3 / (h + 5.11)) arcmin with h clamped at −1.9°,
and the upper limb at +0.266°. The coordinates are from OpenStreetMap.

**Catches.** Together with ref-63 and ref-67 this brackets the season: an implementation that shows
no sun at Viganella in any winter date (terrain too high: a wrong eye, heights doubled, a horizon
raised by the wrong zoom or by summits of a surface model) fails here.
