# ref-45

**Input (B.6).** Observer at Interlaken, 46.6863° N, 7.8632° E, B.6's default anchor (H = 4810 m
there, REF-52); anchor's ground 500 m; the plain only; azimuths 90° and 270°. B.6 checks the horizon
"at every azimuth where the sun reaches −0.04° (HOR-5), such as 90° and 270°", as HOR-5 lets a
profile stop early elsewhere: at azimuth 0°, for example, the first sample, 5 m away, already
appears at atan(−1.7 / 5) = −18.8°, above the sun's highest upper edge there in the year (about
−19.6°). The sun reaches −0.04° only at azimuths of about 55° to 125° and 235° to 305°. The case's
`[input]` writes B.6's row field by field (README 2.5, 2.6).

**Expected values.** B.6 (analytic): flat terrain to 150 km at the height of the eye's ground, eye
1.7 m above it; horizon −0.039° at every azimuth where the sun reaches −0.04°, such as 90° and 270°
(±0.01°), its highest sample about 5.0 km away. The angle −(1.7 / d + 6.83 × 10⁻⁸ · d) is largest at
d = √(1.7 / 6.83 × 10⁻⁸) ≈ 4990 m, where it is −6.81 × 10⁻⁴ rad = −0.039°. Checked at azimuths 90°
and 270°.

**Catches.**

- No eye height (eye on the ground): about 0° (the nearest sample at 5 m).
- A flat earth: about −0.0006° (the farthest sample).
- Not caught: k = 0 (−0.042°, within ±0.01°).
