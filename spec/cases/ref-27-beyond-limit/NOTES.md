# ref-27-beyond-limit

**Expected values.** Analytic, exact: at 85.1° N or 85.1° S, beyond the map's limit of
85.0511287798° (EARTH-2), no tile is requested and the elevation is unknown, at any longitude. The
case checks four points: both latitudes at Interlaken's 7.8632° E, 85.1° N at 180° W and 85.1° S at
179.9999° E.

**Catches.**

- A tile requested with a negative row or a row beyond 4095.
- The latitude clamped to the limit and the elevation of the clamped point returned.
- A default height (0 m) instead of unknown (EARTH-2).
