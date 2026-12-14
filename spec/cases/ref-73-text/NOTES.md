# ref-73-text

**Expected values.** Analytic, exact text: the point 46.6863° N, 7.8632° E is shown as
`2'632'479, 1'170'652` in the `Swiss grid LV95` format (EARTH-5: east, north in whole metres, half
up; `'` U+0027 as thousands separator, SPEC 0.2). It is the example of EARTH-5.

**Catches.**

- Northing first, or a space or locale separator instead of `'` (SPEC 0.2): `2 632 479`,
  `2,632,479`.
- Typographic apostrophe U+2019 instead of U+0027.
- Truncation instead of rounding is not distinguished here (.47 and .02 round down either way).
