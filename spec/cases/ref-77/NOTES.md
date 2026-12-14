# ref-77

**Expected values.** Analytic, exact text: 46.6863° N, 7.8632° E gives `46°41′10.7″ N, 7°51′47.5″ E`
(EARTH-5: tenths of an arcsecond, rounded half away from zero as SPEC 0.2 says; minutes and seconds
with two digits, `′` U+2032 and `″` U+2033, as in the example of EARTH-5). 46.6863° = 46° 41′
10.68″, 7.8632° = 7° 51′ 47.52″.

**Catches.**

- ASCII `'` and `"` instead of U+2032 and U+2033.
- Truncation instead of rounding: `10.6″`.
- No space before the hemisphere letter, or signs instead of letters.
