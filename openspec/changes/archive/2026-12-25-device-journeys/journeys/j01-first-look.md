## ADDED Requirements

### Requirement: VIEW-5 Launch – journey
Apps: the first launch on a device MUST open the map screen at the `Start at` view (VIEW-9), at the current time, with the overlay `Off`, and with the details and the first-run hint as stored (STATE-4).

#### Scenario: Journey: A first look at a valley
@android @ios
- GIVEN the horizon at the Alps overview is complete at 0° in every direction
- AND the app is launched
- THEN the map centre is the Alps overview
- AND the map zoom is 10
- AND `#first-run-hint` is shown
- AND `#overlay-option-off` is selected
- AND the location button is idle
- AND `#selected-time` shows `12:00`
- WHEN the user searches for `46.6863, 7.8632`
- AND the terrain is the pinned tile set `T-INT`
- AND the user taps `#search-result-1`
- AND the user pinches the map to zoom in by 1 level
- AND the user pinches the map to zoom in by 2 levels
- THEN the map zoom is 16
- WHEN the user drags the map 103 pt left
- THEN `#coordinates-text` shows `46.6863° N, 7.8643° E` with each number ±0.0002
- AND no strip step is not computed
- WHEN the user taps the map at 103 pt left of the crosshair
- THEN `#coordinates-text` shows `46.6863° N, 7.8632° E` with each number ±0.0002
- AND `#sunshine-headline` shows `Sunshine 10:09–14:51, 15:11–15:52` with each time ±5 min
- WHEN the user drags the time tape until the needle is at 15:00
- THEN `#selected-time` shows `15:00`
- AND `#sun-state` shows `Shade`
- AND the sun line is dashed
- WHEN the user flings the time tape left
- THEN the needle is on a step
- WHEN the user taps `#now-button`
- THEN `#selected-time` shows `12:00`
- AND `#sun-state` shows `Sun`
- AND the sun line points to the azimuth 173.5°
- WHEN the user selects the date 2025-06-21
- AND the user selects the time 08:30
- THEN `#date-button` shows `Saturday 21 Jun`
- AND `#sunshine-headline` shows `Sunshine 06:04–20:09` with each time ±5 min
- WHEN the user taps `#details-toggle`
- THEN `#details-altitude` shows `Altitude 568 m` with each number ±1
- AND `#details-sunrise` shows `Sunrise 05:34` with each time ±2 min
- WHEN the user scrolls `#sun-panel` until `#details-time-zone` is in view
- THEN `#details-time-zone` is fully visible
- AND `#now-button` is fully visible
- WHEN the user taps `#details-toggle`
- AND the terrain is a plain at 500 m
- AND the user double-taps the map at the crosshair
- THEN the map zoom is 17
- WHEN the user pinches the map to zoom out by 3 levels
- AND the user pinches the map to zoom out by 3 levels
- AND the user pinches the map to zoom out by 3 levels
- AND the user pinches the map to zoom out by 3 levels
- THEN the map zoom is 5
- WHEN the user taps `#first-run-hint-got-it`
- THEN `#attribution` is not shown
- WHEN the user taps `#attribution-button`
- AND the user taps `OpenTopoMap` in `#attribution-map`
- THEN the address `https://opentopomap.org` is opened outside the app
- WHEN the app goes to the background
- AND the app returns to the foreground
- THEN `#attribution` is shown
- AND `#selected-time` shows `08:30`
- AND the map zoom is 5
