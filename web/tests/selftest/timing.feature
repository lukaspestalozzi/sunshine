# The self-test of the timing and data volume steps (openspec/STEPS.md 6.16: steps 194 to 198).
# Written by hand, in the generator's format; the works of the stub (stage/map-works.js) report known
# durations, so that a measurement's median and the tiles of its cold run are known.
Feature: timing

@web @stage-map-works
Scenario: A measurement is the median of 5 runs after 2, in a page load of the works
Given the timed view is 400 × 850 pt at map zoom 12 centred on Interlaken, at 2025-12-21 12:00 with `Fast`
When the horizon at the timed view's centre is measured as `h`
Then the measurement `h` is at most 4 ms
And the measurement `h` is less than 4.01 ms
And `#debug-box` shows `works, 7 runs`
And `#details-time-zone` shows `Europe/Zurich fast 2025-12-21T11:00:00.000Z 400 × 850 pt at 12 46.6863 7.8632 offline false`

@web @stage-map-works @fails-at-3
Scenario: A median at the bound is not less than it
Given the timed view is 400 × 850 pt at map zoom 12 centred on Interlaken, at 2025-12-21 12:00
When the horizon at the timed view's centre is measured as `h`
Then the measurement `h` is less than 4 ms

@web @stage-map-works @fails-at-3
Scenario: A median above its bound fails
Given the timed view is 400 × 850 pt at map zoom 12 centred on Interlaken, at 2025-12-21 12:00
When the horizon at the timed view's centre is measured as `h`
Then the measurement `h` is at most 3.9 ms

@web @stage-map-works
Scenario: Ratios compare medians of the same page load
Given the timed view is 400 × 850 pt at map zoom 12 centred on Interlaken, at 2025-06-21 12:00
When the horizon at the timed view's centre is measured as `h`
And the sun position, events and day length at the timed view's centre is measured as `s`
Then the measurement `s` is at most 0.125 times the measurement `h`
And the measurement `h` is at most 8 times the measurement `s`
And `#debug-box` shows `works, 14 runs`

@web @stage-map-works @fails-at-4
Scenario: A ratio above its bound fails
Given the timed view is 400 × 850 pt at map zoom 12 centred on Interlaken, at 2025-06-21 12:00
When the horizon at the timed view's centre is measured as `h`
And the sun position, events and day length at the timed view's centre is measured as `s`
Then the measurement `h` is at most 7.9 times the measurement `s`

@web @stage-map-works
Scenario: The cold run's different tiles are counted, by zoom
Given the timed view is 400 × 850 pt at map zoom 12 centred on Interlaken, at 2025-12-21 12:00
When the horizon at the timed view's centre is measured as `h`
And the sun position, events and day length at the timed view's centre is measured as `s`
Then the work measured as `h` read exactly 3 different elevation tiles
And the work measured as `h` read exactly 1 different elevation tiles of zoom 12
And the work measured as `h` read exactly 2 different elevation tiles of zoom 12 and 13
And the work measured as `h` read no different elevation tiles of zoom 14
And the work measured as `s` read exactly 3 different elevation tiles of zoom 11 to 13

@web @stage-map-works @fails-at-3
Scenario: A tile that the cold run asked for and the work does not report fails
Given the timed view is 400 × 850 pt at map zoom 12 centred on Interlaken, at 2025-12-21 12:00
When the altitude at the timed view's centre is measured as `a`
Then the work measured as `a` read at most 4 different elevation tiles

@web @stage-map-works @fails-at-3
Scenario: More tiles than the count fail
Given the timed view is 400 × 850 pt at map zoom 12 centred on Interlaken, at 2025-12-21 12:00
When the horizon at the timed view's centre is measured as `h`
Then the work measured as `h` read at most 2 different elevation tiles

@web @stage-map-works @fails-at-1
Scenario: A resolution that CFG-1 does not name fails
Given the timed view is 400 × 850 pt at map zoom 12 centred on Interlaken, at 2025-12-21 12:00 with `Turbo`

@web @stage-map-works @fails-at-1
Scenario: A work without a timed view fails
When the horizon at the timed view's centre is measured as `h`

@web @stage-map-works @fails-at-3
Scenario: A label names one measurement
Given the timed view is 400 × 850 pt at map zoom 12 centred on Interlaken, at 2025-12-21 12:00
When the horizon at the timed view's centre is measured as `h`
And the horizon at the timed view's centre is measured as `h`

@web @stage-map-works @fails-at-2
Scenario: A measurement that the scenario has not made fails
Given the timed view is 400 × 850 pt at map zoom 12 centred on Interlaken, at 2025-12-21 12:00
Then the measurement `h` is at most 4 ms
