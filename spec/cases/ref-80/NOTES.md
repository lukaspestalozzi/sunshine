# ref-80

**Expected values.** Analytic (haversine on the sphere of radius 6371 km, EARTH-3, EARTH-6):
Interlaken to the Eiger (46.57763° N, 8.00547° E) 16 249 m, to Eigerstrasse (46.68377° N, 7.84393°
E) 1497 m (±1 m). Unrounded: about 16 248.7 m and 1496.6 m.

**Catches.**

- The WGS84 ellipsoid (Vincenty or a platform's geodesic distance) instead of the sphere: typically
  tens of metres off for the Eiger.
- An equirectangular approximation without cos φ: kilometres off.
- Degrees passed to trigonometric functions that expect radians.
