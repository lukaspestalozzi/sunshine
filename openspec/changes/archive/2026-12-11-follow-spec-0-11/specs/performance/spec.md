# Spec Delta

## RENAMED Requirements

- FROM: `### Requirement: PERF-10 Day after a pan`
- TO: `### Requirement: PERF-10 Day after a pan – at most 70 %`

## REMOVED Requirements

### Requirement: PERF-10 Day after a pan – at most 70 %
**Reason**: Draft 0.11 (0fb9b3f) sets PERF-10 at 80 %, and the titles of its two scenarios name the limit. OpenSpec 2.3.0 renames no scenario under MODIFIED and refuses REMOVED and ADDED under one name, so the old block is renamed out of the way and removed.
**Migration**: The requirement `PERF-10 Day after a pan` that this delta adds replaces it whole, with the same text at 80 % and its two scenarios at 80 %.

## ADDED Requirements

### Requirement: PERF-10 Day after a pan
After a pan by half a screen at zoom 12, with the earlier area's day complete and kept (SHADE-13),
computing the new area's day MUST take at most 80 % of the time of a fresh day of the same area and
date, on the same device. This MUST be checked on the reference device, and on CI as a ratio on
simulated flat terrain (TEST-6), timing only the app's own work, not the waits for tiles.

#### Scenario: The day after a pan takes at most 80 % of a fresh day on flat terrain
@android @ios @web
- GIVEN the timed view is 400 × 850 pt at map zoom 12 centred on Lauterbrunnen, at 2025-12-21 12:00
- WHEN a fresh day of the timed view after a pan by half its width to the east is measured as `fresh`
- AND the day of the timed view after a pan by half its width to the east is measured as `reused`
- THEN the measurement `reused` is at most 0.8 times the measurement `fresh`

#### Scenario: Manual check: the day after a pan takes at most 80 % of a fresh day on the device
@android @ios @web
- GIVEN the platform's reference device of PERF-1 (web: the reference laptop in a current Chromium-based browser and in Safari, and the Android reference phone's browser, WEB-21), the `Timings` debug switch on, the tiles over Lauterbrunnen stored and the day of the reference view at map zoom 12 complete
- WHEN the user pans by half a screen to the east and the new area's day is computed, and then, after a restart without kept days, the same new area's fresh day is computed, three times each
- THEN the median `Day` timing after the pan is at most 80 % of the median `Day` timing of the fresh day
