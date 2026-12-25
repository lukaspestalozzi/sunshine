## ADDED Requirements

### Requirement: VIEW-4 Nothing is lost – journey
Apps: on a device, rotating MUST lose nothing the user chose or typed. When the system ends the app in the background, its return MUST restore the screen, camera, time, overlay choice and an open settings dialog, and MUST NOT be a launch. A launch after the app was closed or updated MUST keep the last view, the settings and the details (STATE-4) and start the rest fresh (STATE-3).

#### Scenario: Journey: Interrupted and back
@android @ios
- GIVEN the stored settings are:
  | setting          | value     |
  | Shade resolution | Custom    |
  | Sun & shade cell | 8 pt      |
  | Sun & shade step | 30 min    |
  | First-run hint   | dismissed |
- AND the app is launched showing Lauterbrunnen at map zoom 12
- WHEN the user pans the map to Interlaken
- AND the user selects the date 2025-06-21
- AND the user selects the time 09:30
- AND the user taps `#overlay-option-sun-shade`
- AND the user taps `#details-toggle`
- AND the user taps `#settings-button`
- AND the user chooses `Swiss grid LV95` for `Coordinates`
- AND the user taps `#settings-back`
- THEN `#coordinates-text` shows `2'632'<e>, 1'170'<n>` where:
  | placeholder | value            |
  | e           | any whole number |
  | n           | any whole number |
- AND the compact layout is shown
- WHEN the device is rotated to landscape
- THEN the wide layout is shown
- AND the map centre is Interlaken (±0.0002°)
- AND `#date-button` shows `Saturday 21 Jun`
- AND `#selected-time` shows `09:30`
- AND `#overlay-option-sun-shade` is selected
- AND `#details` is shown
- WHEN the device is rotated to portrait
- THEN the compact layout is shown
- WHEN the user taps `#settings-button`
- AND the user taps `#setting-shade-resolution`
- AND the platform ends the app in the background
- AND the app returns to the foreground
- THEN `#settings-page` is shown
- AND the choice dialog `Shade resolution` lists the options `Fast`, `Normal`, `Detailed` and `Custom`, with `Custom` marked
- WHEN the user taps `#choice-dialog-cancel`
- AND the user taps `#settings-back`
- THEN the map centre is Interlaken (±0.0002°)
- AND the map zoom is 12
- AND `#date-button` shows `Saturday 21 Jun`
- AND `#selected-time` shows `09:30`
- AND `#overlay-option-sun-shade` is selected
- WHEN 1 s passes
- THEN `#overlay-notice` is not shown
- AND no strip step is not computed
- AND the overlay shows sun in the whole visible area
- WHEN the user taps `#coordinates-label`
- AND the user types `eig`
- AND the device is rotated to landscape
- THEN `#search-field` shows `eig`
- WHEN the device is rotated to portrait
- AND the app is closed
- AND 5 min pass
- AND the app is launched
- THEN the map centre is Interlaken (±0.0002°)
- AND the map zoom is 12
- AND `#date-button` shows `Sunday 21 Dec`
- AND `#selected-time` shows `12:05`
- AND `#overlay-option-off` is selected
- AND the location button is idle
- AND `#attribution` is shown
- AND `#details` is shown
- WHEN the user drags the map 50 pt left
- THEN `#attribution` is not shown
- WHEN the app goes to the background
- AND the app is closed
- AND the app is updated to a newer version
- AND the app is launched
- THEN the map centre is 46.6863° N, 7.871783° E (±0.0003°)
- WHEN the user taps `#settings-button`
- THEN `#setting-coordinates` shows `Coordinates Swiss grid LV95`
- AND `#setting-shade-resolution` shows `Shade resolution Custom`
