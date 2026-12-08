# ref-25

**Expected values.** B.4 (analytic, exact): DOM-8 gives the height R × 256 + G + B / 256 − 32768:

- #800000: 128 × 256 − 32768 = 0.0 m;
- #823800: 130 × 256 + 56 − 32768 = 568.0 m;
- #7FFF80: 127 × 256 + 255 + 128 / 256 − 32768 = −0.5 m.

**Catches.**

- Channels in the wrong order (BGR): #823800 gives a height near −18 000 m.
- B / 256 dropped or B treated as whole metres: −1.0 m or 127.0 m for #7FFF80.
- A missing offset of 32768 or a signed interpretation of R.
- Integer division that loses the 1/256 m resolution (ELEV-1).
