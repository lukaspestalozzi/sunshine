## ADDED Requirements

### Requirement: OVL-7 The whole day – journey
Apps: once the selected time is shown, the app MUST compute the other steps of the selected day in the background, and scrubbing to a ready step MUST show it at once, without a notice.
The work MUST stop when the overlay is switched off or the date, the resolution or the resting area changes; computed steps MUST be kept.

#### Scenario: Journey: A day of sun and shade
@android @ios
- GIVEN the terrain around Interlaken is:
  | part   | from   | to     | azimuths | height |
  | ground |        |        |          | 500 m  |
  | band   | -400 m | -300 m |          | 1500 m |
- AND the horizon at Interlaken is complete at 0° in every direction
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- THEN the strip step at 12:00 is sun
- WHEN every elevation tile is not answered
- AND the user taps `#overlay-option-sun-shade`
- THEN `#overlay-notice` shows `Computing sun and shade …`
- WHEN every elevation tile is answered normally again
- AND every elevation tile of zoom 14 is answered with HTTP 500
- AND the held requests to `tiles.mapterhorn.com` are answered
- THEN the overlay shows unknown in the whole visible area
- AND the hatching around 40 pt left of the crosshair is #A3AAB1 on #EDF0F3
- WHEN every elevation tile of zoom 14 is answered normally again
- AND the device goes offline
- AND the device goes online
- AND 5 s pass
- THEN the overlay shows shade around (-40, -60) pt from the crosshair
- AND the pixel at (-40, -60) pt from the crosshair is #89A2C0 (±2 per channel)
- AND the overlay shows sun around (-40, 100) pt from the crosshair
- AND the strip step at 12:00 is shade
- AND no strip step is not computed
- WHEN 1 s passes
- AND the user drags the time tape until the needle is at 02:00
- THEN the overlay shows shade in the whole visible area
- AND `#overlay-notice` is not shown
- WHEN the user drags the time tape until the needle is at 12:00
- THEN the overlay shows sun around (-40, 100) pt from the crosshair
- AND no Sun & shade computations have started between 7 s and 9 s
- WHEN the user drags the map 100 pt right
- THEN the overlay shows shade around (-100, -60) pt from the crosshair
- WHEN the user drags the map 100 pt up
- THEN the strip step at 12:00 is sun
- WHEN every elevation tile is not answered
- AND the user drags the map from (-100, -50) pt from the crosshair to (100, 50) pt from the crosshair
- THEN `#overlay-notice` shows `Computing sun and shade …`
- AND the overlay shows shade around (60, -60) pt from the crosshair
- AND the pixel at (-60, -60) pt from the crosshair is #FFFFFF
- WHEN every elevation tile is answered normally again
- AND the held requests to `tiles.mapterhorn.com` are answered
- THEN `#overlay-notice` is not shown
- AND the overlay shows shade around (0, -60) pt from the crosshair
- WHEN the user pinches the map to zoom in by 1 level
- THEN the overlay shows shade around (-40, -60) pt from the crosshair
- AND the overlay shows sun around (-40, 100) pt from the crosshair
- WHEN the user pinches the map to zoom out by 3 levels
- THEN `#overlay-notice` shows `Zoom in to see sun and shade`
- AND the map shows no pixel of the colour #89A2C0
- WHEN the user taps `#settings-button`
- AND the user chooses `Detailed` for `Shade resolution`
- AND the user taps `#settings-back`
- THEN the strip has 288 steps of 5 min
- WHEN the user taps `#settings-button`
- AND the user chooses `Custom` for `Shade resolution`
- AND the user taps `#setting-custom-resolution`
- AND the user moves the slider `#custom-sun-shade-cell` to `8 pt`
- AND the user moves the slider `#custom-sun-shade-step` to `30 min`
- AND the user taps `#custom-resolution-back`
- AND the user taps `#settings-back`
- AND the user pinches the map to zoom in by 2 levels
- THEN the strip has 48 steps of 30 min
- AND the overlay shows shade around (-40, -60) pt from the crosshair
- WHEN 1 s passes
- AND the user taps `#settings-button`
- AND the user moves the slider `#setting-overlay-opacity` to `30 %`
- AND the user taps `#settings-back`
- THEN the pixel at (-40, -60) pt from the crosshair is #C4D1E0 (±2 per channel)
- AND no Sun & shade computations have started between 16 s and 16 s
- WHEN the user taps `#settings-button`
- AND the user chooses `Fast` for `Shade resolution`
- AND the user taps `#settings-back`
- THEN the strip has 144 steps of 10 min
- AND the overlay shows shade around (-40, -60) pt from the crosshair
- WHEN the user selects the date 2025-12-22
- AND the user selects the date 2025-12-23
- AND 1 s passes
- AND the user selects the date 2025-12-21
- THEN the overlay shows shade around (-40, -60) pt from the crosshair
- AND no strip step is not computed
- AND no Sun & shade computations have started between 17 s and 17 s
- WHEN the user taps `#settings-button`
- AND the user turns `#debug-switch-timings` on
- AND the user turns `#debug-switch-tiles` on
- AND the user turns `#debug-switch-day-state` on
- AND the user turns `#debug-switch-agreement` on
- AND the user taps `#settings-back`
- THEN `#debug-box` is shown
- AND the debug box counts no unavailable tiles for the overlay
- AND `#debug-box` cannot be scrolled
- AND no floating element lies within 0 pt of the crosshair's box
- WHEN the user taps `#overlay-option-off`
- AND 1 s passes
- AND the user drags the map 100 pt right
- THEN the map shows no pixel of the colour #C4D1E0
- AND `#overlay-status-card` is not shown
- AND no Sun & shade computations have started between 18 s and 19 s
