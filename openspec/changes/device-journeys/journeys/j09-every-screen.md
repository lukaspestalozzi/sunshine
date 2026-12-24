## ADDED Requirements

### Requirement: VIEW-11 Layout – journey
Apps: on narrow portrait windows the controls MUST stand in a column at the top and the information panel MUST be docked to the bottom edge; on other windows they MUST stand in two columns, one on each side of the crosshair. The crosshair and a margin around it MUST be kept clear. The search pill, the overlay toggle and the offline notice MUST never give way; only in a very low window may they come close to the crosshair.

#### Scenario: Journey: Every screen on a small phone in portrait
@android @ios
- GIVEN the device is offline
- AND the window is 375 × 667 pt
- AND the stored settings are:
  | setting          | value     |
  | First-run hint   | dismissed |
  | Shade resolution | Custom    |
  | Timings          | on        |
  | Tiles            | on        |
  | Day state        | on        |
  | Agreement check  | on        |
- AND the device has stored the offline region of Interlaken at map zoom 17, complete, downloaded 1 day ago
- AND the app is launched showing Interlaken at map zoom 10
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the compact layout is shown
- AND `#coordinates-label` is fully visible
- AND `#overlay-toggle` is fully visible
- AND `#offline-notice` is fully visible
- AND no floating element lies within 0 pt of the crosshair's box
- AND the floating elements are at least 0 pt apart and do not overlap
- AND `#settings-button` is at least 48 × 48 pt to touch
- AND `#coordinates-label` is at least 48 × 48 pt to touch
- AND `#overlay-option-sun-shade` is at least 48 × 48 pt to touch
- AND `#now-button` is at least 48 × 48 pt to touch
- AND the bundled typeface `Atkinson Hyperlegible Next` has a glyph for every character of `46°49′05.5″ N, 8°13′39.0″ E 2'632'479, 1'170'652`
- WHEN the user taps `#date-button`
- THEN `#date-dialog-ok` is fully visible
- AND `#date-dialog-cancel` is fully visible
- WHEN the user taps `#date-dialog-cancel`
- AND the user taps `#selected-time`
- THEN `#time-dialog-ok` is fully visible
- AND `#time-dialog-cancel` is fully visible
- WHEN the user taps `#time-dialog-cancel`
- AND the user taps `#settings-button`
- THEN `#settings-title` is fully visible
- WHEN the user taps `#setting-coordinates`
- THEN `#choice-dialog-cancel` is fully visible
- WHEN the user taps `#choice-dialog-cancel`
- AND the user taps `#settings-offline-maps`
- THEN `#download-button` is fully visible
- AND `#region-1-delete` is at least 48 × 48 pt to touch
- WHEN the user taps `#region-1-delete`
- THEN `#delete-dialog-confirm` is fully visible
- AND `#delete-dialog-cancel` is fully visible
- WHEN the user taps `#delete-dialog-cancel`
- AND the user taps `#offline-back`
- AND the user taps `#setting-custom-resolution`
- THEN `#custom-resolution-title` is fully visible
- WHEN the user taps `#custom-resolution-back`
- AND the user taps `#settings-back`
- AND the user taps `#coordinates-label`
- THEN the on-screen keyboard is shown
- AND `#search-field` is fully visible
- WHEN the user types `eig`
- THEN `#search-clear` is at least 48 × 48 pt to touch

#### Scenario: Journey: Every screen on a small phone in landscape
@android @ios
- GIVEN the device is offline
- AND the window is 667 × 375 pt
- AND the stored settings are:
  | setting          | value     |
  | First-run hint   | dismissed |
  | Shade resolution | Custom    |
  | Timings          | on        |
  | Tiles            | on        |
  | Day state        | on        |
  | Agreement check  | on        |
- AND the device has stored the offline region of Interlaken at map zoom 17, complete, downloaded 1 day ago
- AND the app is launched showing Interlaken at map zoom 10
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the wide layout is shown
- AND `#coordinates-label` is fully visible
- AND `#overlay-toggle` is fully visible
- AND `#offline-notice` is fully visible
- AND no floating element lies within 0 pt of the crosshair's box
- AND the floating elements are at least 0 pt apart and do not overlap
- WHEN 6 s pass
- AND the user taps `#attribution-button`
- THEN `#attribution` is shown
- AND `#overlay-toggle` is fully visible
- AND `#offline-notice` is fully visible
- WHEN the user taps `#attribution-button`
- AND the user taps `#date-button`
- THEN `#date-dialog-ok` is fully visible
- AND `#date-dialog-cancel` is fully visible
- WHEN the user taps `#date-dialog-cancel`
- AND the user taps `#selected-time`
- THEN `#time-dialog-ok` is fully visible
- AND `#time-dialog-cancel` is fully visible
- WHEN the user taps `#time-dialog-cancel`
- AND the user taps `#settings-button`
- THEN `#settings-title` is fully visible
- WHEN the user taps `#setting-coordinates`
- THEN `#choice-dialog-cancel` is fully visible
- WHEN the user taps `#choice-dialog-cancel`
- AND the user taps `#settings-offline-maps`
- THEN `#download-button` is fully visible
- WHEN the user taps `#region-1-delete`
- THEN `#delete-dialog-confirm` is fully visible
- AND `#delete-dialog-cancel` is fully visible
- WHEN the user taps `#delete-dialog-cancel`
- AND the user taps `#offline-back`
- AND the user taps `#setting-custom-resolution`
- THEN `#custom-resolution-title` is fully visible
- WHEN the user scrolls `#custom-resolution-page` until `#custom-sun-shade-step` is in view
- THEN `#custom-sun-shade-step-value` is fully visible
- WHEN the user taps `#custom-resolution-back`
- AND the user taps `#settings-back`
- AND the user taps `#coordinates-label`
- THEN the on-screen keyboard is shown
- AND `#search-field` is fully visible

#### Scenario: Journey: Every screen at the largest text size
@android @ios
- GIVEN the device is offline
- AND the text size is 200 %
- AND the stored settings are:
  | setting          | value     |
  | First-run hint   | dismissed |
  | Shade resolution | Custom    |
  | Timings          | on        |
  | Tiles            | on        |
  | Day state        | on        |
  | Agreement check  | on        |
  | Details          | expanded  |
- AND the device has stored the offline region of Interlaken at map zoom 17, complete, downloaded 1 day ago
- AND the app is launched showing Interlaken at map zoom 10
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the compact layout is shown
- AND `#coordinates-label` is fully visible
- AND `#overlay-toggle` is fully visible
- AND `#offline-notice` is fully visible
- AND no floating element lies within 0 pt of the crosshair's box
- AND the floating elements are at least 0 pt apart and do not overlap
- WHEN the user scrolls `#sun-panel` until `#details-time-zone` is in view
- THEN `#details-time-zone` is fully visible
- AND `#date-button` is fully visible
- WHEN the user taps `#date-button`
- THEN `#date-dialog-ok` is fully visible
- AND `#date-dialog-cancel` is fully visible
- WHEN the user taps `#date-dialog-cancel`
- AND the user taps `#selected-time`
- THEN `#time-dialog-ok` is fully visible
- AND `#time-dialog-cancel` is fully visible
- WHEN the user taps `#time-dialog-cancel`
- AND the user taps `#settings-button`
- THEN `#settings-title` is fully visible
- WHEN the user taps `#setting-coordinates`
- THEN `#choice-dialog-cancel` is fully visible
- WHEN the user taps `#choice-dialog-cancel`
- AND the user taps `#settings-offline-maps`
- THEN `#download-button` is fully visible
- WHEN the user taps `#region-1-delete`
- THEN `#delete-dialog-confirm` is fully visible
- AND `#delete-dialog-cancel` is fully visible
- WHEN the user taps `#delete-dialog-cancel`
- AND the user taps `#offline-back`
- AND the user taps `#setting-custom-resolution`
- THEN `#custom-resolution-title` is fully visible
- WHEN the user scrolls `#custom-resolution-page` until `#custom-sun-shade-step` is in view
- THEN `#custom-sun-shade-step-value` is fully visible
- WHEN the user taps `#custom-resolution-back`
- AND the user scrolls `#settings-page` until `#about-version` is in view
- THEN `#about-version` is fully visible
- WHEN the user taps `#settings-back`
- AND the user taps `#coordinates-label`
- THEN the on-screen keyboard is shown
- AND `#search-field` is fully visible

#### Scenario: Journey: Every screen in a wide window
@android @ios
- GIVEN the device is offline
- AND the window is 820 × 1180 pt
- AND the stored settings are:
  | setting          | value     |
  | First-run hint   | dismissed |
  | Shade resolution | Custom    |
  | Timings          | on        |
  | Tiles            | on        |
  | Day state        | on        |
  | Agreement check  | on        |
- AND the device has stored the offline region of Interlaken at map zoom 17, complete, downloaded 1 day ago
- AND the app is launched showing Interlaken at map zoom 10
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the wide layout is shown
- AND `#coordinates-label` is fully visible
- AND `#overlay-toggle` is fully visible
- AND `#offline-notice` is fully visible
- AND no floating element lies within 0 pt of the crosshair's box
- AND the floating elements are at least 0 pt apart and do not overlap
- AND the contrast of the foreground of `#offline-notice` against its background is at least 7:1
- AND the contrast of the foreground of `#sunshine-headline` against its background is at least 7:1
- WHEN 6 s pass
- THEN `#overlay-status-card` is fully visible
- AND `#debug-box` is fully visible
- WHEN the user taps `#attribution-button`
- THEN `OpenStreetMap` is at least 24 × 24 pt to touch
- WHEN the device is rotated to landscape
- THEN the wide layout is shown
- AND no floating element lies within 0 pt of the crosshair's box
- AND the floating elements are at least 0 pt apart and do not overlap
- WHEN the user taps `#date-button`
- THEN `#date-dialog-ok` is fully visible
- AND `#date-dialog-cancel` is fully visible
- WHEN the user taps `#date-dialog-cancel`
- AND the user taps `#selected-time`
- THEN `#time-dialog-ok` is fully visible
- AND `#time-dialog-cancel` is fully visible
- WHEN the user taps `#time-dialog-cancel`
- AND the user taps `#settings-button`
- THEN `#settings-title` is fully visible
- WHEN the user taps `#setting-coordinates`
- THEN `#choice-dialog-cancel` is fully visible
- WHEN the user taps `#choice-dialog-cancel`
- AND the user taps `#settings-offline-maps`
- THEN `#download-button` is fully visible
- WHEN the user taps `#region-1-delete`
- THEN `#delete-dialog-confirm` is fully visible
- AND `#delete-dialog-cancel` is fully visible
- AND the contrast of the foreground of `#delete-dialog-confirm` against its background is at least 5:1
- WHEN the user taps `#delete-dialog-cancel`
- AND the user taps `#offline-back`
- AND the user taps `#setting-custom-resolution`
- THEN `#custom-resolution-title` is fully visible
- WHEN the user taps `#custom-resolution-back`
- AND the user taps `#settings-back`
- AND the user taps `#coordinates-label`
- THEN the on-screen keyboard is shown
- AND `#search-field` is fully visible

#### Scenario: Journey: Every screen with the screen reader on
@android @ios
- GIVEN the device is offline
- AND the device's screen reader is on
- AND the stored settings are:
  | setting          | value     |
  | First-run hint   | dismissed |
  | Shade resolution | Custom    |
  | Timings          | on        |
  | Tiles            | on        |
  | Day state        | on        |
  | Agreement check  | on        |
- AND the device has stored the offline region of Interlaken at map zoom 17, complete, downloaded 1 day ago
- AND the app is launched showing Interlaken at map zoom 10
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the compact layout is shown
- AND `#coordinates-label` is fully visible
- AND `#overlay-toggle` is fully visible
- AND `#offline-notice` is fully visible
- AND no floating element lies within 0 pt of the crosshair's box
- AND the floating elements are at least 0 pt apart and do not overlap
- AND the screen holds no control other than `#map`, `#coordinates-label`, `#settings-button`, `#overlay-toggle`, `#attribution`, `#sun-panel`, `#location-button` and `#attribution-button`
- AND the accessible name of `#settings-button` is `Settings`
- AND the accessible name of `#location-button` is `My location`
- AND the accessible name of `#attribution-button` is `Map information`
- AND the accessible name of `#coordinates-label` is `Search places`
- AND the accessible name of `#details-toggle` is `Show details`
- AND `#details` is not shown
- AND `#map` offers the accessibility actions `Zoom in` and `Zoom out`
- AND `#time-tape` is announced as an adjustable control
- AND the accessible name of `#time-tape` is `Timeline`
- WHEN the user performs the accessibility action `Later` on `#time-tape`
- THEN the accessible value of `#time-tape` is `12:05`
- WHEN the user taps `#date-button`
- THEN `#date-dialog-ok` is fully visible
- AND `#date-dialog-cancel` is fully visible
- WHEN the user taps `#date-dialog-cancel`
- AND the user taps `#selected-time`
- THEN `#time-dialog-ok` is fully visible
- AND `#time-dialog-cancel` is fully visible
- WHEN the user taps `#time-dialog-cancel`
- AND the user taps `#settings-button`
- THEN `#settings-title` is fully visible
- AND the accessible name of `#settings-back` is `Back`
- WHEN the user taps `#setting-coordinates`
- THEN `#choice-dialog-cancel` is fully visible
- WHEN the user taps `#choice-dialog-cancel`
- AND the user taps `#settings-offline-maps`
- THEN `#download-button` is fully visible
- AND the screen holds no control other than `#offline-back`, `#download-button` and `#region-1-delete`
- AND the accessible name of `#offline-back` is `Back`
- AND the accessible name of `#region-1-delete` is `Delete region`
- WHEN the user taps `#region-1-delete`
- THEN `#delete-dialog-confirm` is fully visible
- AND `#delete-dialog-cancel` is fully visible
- WHEN the user taps `#delete-dialog-cancel`
- AND the user taps `#offline-back`
- AND the user taps `#setting-custom-resolution`
- THEN `#custom-resolution-title` is fully visible
- AND `#custom-sun-shade-cell` is announced as a slider
- WHEN the user taps `#custom-resolution-back`
- AND the user taps `#settings-back`
- AND the user taps `#coordinates-label`
- THEN the on-screen keyboard is shown
- AND `#search-field` is fully visible
- WHEN the user types `eig`
- THEN the accessible name of `#search-back` is `Back`
- AND the accessible name of `#search-clear` is `Clear`

### Requirement: VIEW-11 Layout – journey on Android
Android: text MUST wrap and MUST never be cut off, on every screen and at every font scale that the system offers.

#### Scenario: Journey: No text is cut at the largest text size on Android
@android
- GIVEN the device is offline
- AND the text size is 200 %
- AND the stored settings are:
  | setting          | value     |
  | First-run hint   | dismissed |
  | Shade resolution | Custom    |
  | Timings          | on        |
  | Tiles            | on        |
  | Day state        | on        |
  | Agreement check  | on        |
- AND the device has stored the offline region of Interlaken at map zoom 17, complete, downloaded 1 day ago
- AND the app is launched showing Interlaken at map zoom 10
- WHEN the user taps `#overlay-option-sun-shade`
- THEN no text on the screen is truncated or cut off
- AND the text of `#coordinates-text` is set in `Atkinson Hyperlegible Next` at least 24 pt
- AND the text of `#sunshine-headline` is set in `Atkinson Hyperlegible Next` at least 24 pt
- AND the text of `#tape-progress` is set in `Atkinson Hyperlegible Next` at least 24 pt
- WHEN the user taps `#settings-button`
- THEN no text on the screen is truncated or cut off
- AND the text of `#settings-title` is set in `Atkinson Hyperlegible Next` at least 24 pt
- AND the text of `#setting-coordinates` is set in `Atkinson Hyperlegible Next` at least 24 pt
- WHEN the user taps `#settings-offline-maps`
- THEN no text on the screen is truncated or cut off
- WHEN the user taps `#offline-back`
- AND the user taps `#setting-custom-resolution`
- THEN no text on the screen is truncated or cut off
- WHEN the user taps `#custom-resolution-back`
- AND the user scrolls `#settings-page` until `#about-version` is in view
- THEN `#about-version` is fully visible
- AND no text on the screen is truncated or cut off
- WHEN the user taps `#settings-back`
- AND the user searches for `eiger`
- THEN `#search-none-found` shows `No places found`
- AND no text on the screen is truncated or cut off
