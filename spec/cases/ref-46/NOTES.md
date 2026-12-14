# ref-46

**Input.** Observer at Interlaken, 46.6863° N, 7.8632° E (H = 4810 m there, ref-52); the ground at
the observer is 100 m, and the plain lies at the same height. No azimuth: only h_eye is checked.
README 2.5 defines the fields of the terrain.

**Expected values.** Analytic, exact: TERR-4: "The horizon is seen from the ground itself, not from
eye level: h_eye is the ground height at the position, read at zoom 14." The ground height at the
observer is the synthetic terrain's `ground_m`, 100 m, so `eye_m` is 100.0 m. The runner reads the
height that the app's horizon code uses. "Exact" allows only binary floating-point noise (README
2.7).

**Catches.** An eye 1.7 m above the ground (101.7 m), or any other eye height added to the ground;
h_eye taken as 0 m or from a default.

Not caught: h_eye read at zoom 12 instead of zoom 14. Here every zoom gives 100 m, so that error
shows only on real terrain.
