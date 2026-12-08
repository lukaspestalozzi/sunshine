# ref-19

Tromsø, 69.6492° N, 18.9553° E, 2025-05-16, Europe/Oslo.

**Expected values.** B.2: a sunrise; no sunset; no civil dawn or dusk. B.2's polar cases are
structural: only the presence, absence and order of the events are oracles, not their times (the two
implementations differ by up to 4 min 6 s there). So the sunrise's time is not checked, only that it
occurs within the selected day. Oracle: two implementations.

**Catches.**

- The sunset just after midnight of 2025-05-17 (between 00:03 and 00:08, B.2's REF-20) reported as
  this day's sunset.
- A whole day classed "above the horizon" and the sunrise dropped because one event is missing.
- Civil dawn or dusk invented although the centre never drops below −6°.
