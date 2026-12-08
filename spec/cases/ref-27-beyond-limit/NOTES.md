# ref-27-beyond-limit

**Expected values.** B.4 (analytic, exact): at 85.1° N or 85.1° S, beyond the Web-Mercator limit of
85.0511287798° (DOM-2), no tile is requested and the elevation is unknown (ELEV-6).

B.4: "85.1° N or 85.1° S, at any longitude". The case checks four points: both latitudes at
Interlaken's 7.8632° E, 85.1° N at 180° W and 85.1° S at 179.9999° E.

**Catches.**

- A tile requested with a negative row or a row beyond 4095 (y of DOM-6 outside 0 … 2^n − 1).
- The latitude clamped to the limit and the elevation of the clamped point returned.
- A default height (0 m) instead of unknown (ELEV-6).
