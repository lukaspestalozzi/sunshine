# ref-77

**Expected values.** B.10 (analytic, exact text): 46.6863° N, 7.8632° E → `46°41′10.7″ N, 7°51′47.5″
E` (MAP-10: tenths of an arcsecond rounded half away from zero, minutes and seconds with two digits,
`′` U+2032, `″` U+2033, DOM-34). 46.6863° = 46° 41′ 10.68″, 7.8632° = 7° 51′ 47.52″.

**Catches.**

- ASCII `'` and `"` instead of U+2032 and U+2033 (DOM-34).
- Truncation instead of rounding: `10.6″`.
- No space before the hemisphere letter, or `+`/`-` signs instead of letters.
