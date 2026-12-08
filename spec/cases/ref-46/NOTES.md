# ref-46

**Expected values.** B.6 (analytic, exact): ground at 100 m → eye at 101.7 m (HOR-2). The ground
height at the observer is the synthetic terrain's `ground_m`; the runner reads the eye height that
the app's horizon code uses. "Exact" allows only binary floating-point noise (README 2.7).

**Readings.** Observer at Interlaken, 46.6863° N, 7.8632° E: B.6 gives no location; it matters only
for the height bound H, which is 4810 m there (REF-52). No azimuth is needed: only the eye is
checked.

**Catches.** An eye of 1.6 m or 2 m, an eye at the ground (0 m), an eye height added twice (103.4
m), or an eye taken from the zoom-12 altitude (here all zooms give 100 m, so that error shows only
on real terrain).
