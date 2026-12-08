# ref-46

**Input (B.6).** Observer at Interlaken, 46.6863° N, 7.8632° E, B.6's default anchor (H = 4810 m
there, REF-52); anchor's ground 100 m, and the plain at the same height (B.6: the plain lies at the
anchor's ground height unless the row gives another). No azimuth: only the eye is checked. The
case's `[input]` writes B.6's row field by field (README 2.5, 2.6).

**Expected values.** B.6 (analytic, exact): ground at 100 m → eye at 101.7 m (HOR-2). The ground
height at the observer is the synthetic terrain's `ground_m`; the runner reads the eye height that
the app's horizon code uses. "Exact" allows only binary floating-point noise (README 2.7).

**Catches.** An eye of 1.6 m or 2 m, an eye at the ground (0 m), an eye height added twice (103.4
m), or an eye taken from the zoom-12 altitude (here all zooms give 100 m, so that error shows only
on real terrain).
