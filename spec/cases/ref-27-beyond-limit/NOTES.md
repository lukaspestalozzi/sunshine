# ref-27-beyond-limit

**Expected values.** B.4 (analytic, exact): at 85.1° N or 85.1° S, beyond the Web-Mercator limit of
85.0511287798° (DOM-2), no tile is requested and the elevation is unknown (ELEV-6).

B.4 gives no longitude for these points; any longitude gives the same result. The case uses
Interlaken's 7.8632° E (reading reported as a gap).

**Catches.**

- A tile requested with a negative row or a row beyond 4095 (y of DOM-6 outside 0 … 2^n − 1).
- The latitude clamped to the limit and the elevation of the clamped point returned.
- A default height (0 m) instead of unknown (ELEV-6).
