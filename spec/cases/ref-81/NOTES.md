# ref-81

Viganella church, 46.0519° N, 8.1939° E, 2025-10-15, Europe/Rome, on the pinned tiles of T-VIG.

**Expected values.** At least one sun period (24 days before the computed start of the season, 27
days before the documented start). Oracle: external, the documented sunless season of ref-67: the
date lies outside it. Exact: the periods are known and there is at least one; LIGHT-2 requires every
period of 1 min or more to be found.

**Provenance.** The computed season comes from the reference computation (README 1), on Mapterhorn
tiles fetched in September 2026, with NOAA's sun position, continuous refraction 1.02 / tan(h + 10.3
/ (h + 5.11)) arcmin with h clamped at −1.9°, and the upper limb at +0.266°. The coordinates are
from OpenStreetMap.

**Catches.** Together with ref-63 and ref-67 this brackets the season: an implementation that shows
no sun at Viganella on any winter date (terrain too high: a wrong height of the observer, heights
doubled, a horizon raised by the wrong zoom or by summits of a surface model) fails here.
