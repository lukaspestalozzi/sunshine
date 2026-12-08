# ref-73-text

**Expected values.** B.10: the point 46.6863° N, 7.8632° E is shown as `2'632'479, 1'170'652` in the
`Swiss grid LV95` format (MAP-10: whole metres, rounded half up, `'` U+0027 as thousands separator,
easting first; DOM-32). Exact text.

**Catches.**

- Northing first, or a space or locale separator instead of `'` (DOM-32): `2 632 479`, `2,632,479`.
- Typographic apostrophe U+2019 instead of U+0027.
- Truncation instead of rounding is not distinguished here (.47 and .02 round down either way).
