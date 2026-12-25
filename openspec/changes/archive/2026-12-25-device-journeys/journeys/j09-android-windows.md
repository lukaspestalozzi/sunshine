## ADDED Requirements

### Requirement: ANDROID-1 Devices and identity
The app MUST run on Android 10 (API level 29) and newer, on phones and tablets, in portrait and landscape, split screen and free windows included, also without Google Play services.

#### Scenario: Journey: Every screen in split screen
@android
- GIVEN the device is offline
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
- AND the app is shown in split screen with about half of the screen
- THEN `#coordinates-label` is fully visible
- AND `#overlay-toggle` is fully visible
- AND `#offline-notice` is fully visible
- AND `#sun-panel` is shown
- AND no text on the screen is truncated or cut off
- WHEN the app is shown in split screen with about one-third of the screen
- THEN the wide layout is shown
- AND `#coordinates-label` is fully visible
- AND `#overlay-toggle` is fully visible
- AND `#offline-notice` is fully visible
- AND `#sun-panel` is shown
- AND the floating elements are at least 0 pt apart and do not overlap
- AND no text on the screen is truncated or cut off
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
- AND no text on the screen is truncated or cut off
- WHEN the user taps `#setting-coordinates`
- THEN `#choice-dialog-cancel` is fully visible
- WHEN the user taps `#choice-dialog-cancel`
- AND the user taps `#settings-offline-maps`
- THEN `#download-button` is fully visible
- AND no text on the screen is truncated or cut off
- WHEN the user taps `#region-1-delete`
- THEN `#delete-dialog-confirm` is fully visible
- AND `#delete-dialog-cancel` is fully visible
- WHEN the user taps `#delete-dialog-cancel`
- AND the user taps `#offline-back`
- AND the user taps `#setting-custom-resolution`
- THEN `#custom-resolution-title` is fully visible
- AND no text on the screen is truncated or cut off
- WHEN the user taps `#custom-resolution-back`
- AND the user taps `#settings-back`
- AND the user taps `#coordinates-label`
- THEN the on-screen keyboard is shown
- AND `#search-field` is fully visible
- AND no text on the screen is truncated or cut off

#### Scenario: Journey: The map screen in split screen in landscape
@android
- GIVEN the device is offline
- AND the stored settings are:
  | setting         | value     |
  | First-run hint  | dismissed |
  | Timings         | on        |
  | Tiles           | on        |
  | Day state       | on        |
  | Agreement check | on        |
- AND the app is launched showing Interlaken at map zoom 10
- WHEN the user taps `#overlay-option-sun-shade`
- AND the device is rotated to landscape
- AND the app is shown in split screen with about half of the screen
- THEN `#coordinates-label` is fully visible
- AND `#overlay-toggle` is fully visible
- AND `#offline-notice` is fully visible
- AND `#sun-panel` is shown
- AND no text on the screen is truncated or cut off
- AND every floating element lies inside the safe area, at least 0 pt from its edges

#### Scenario: Journey: Every screen in a free window on a tablet
@android
- GIVEN the device is offline
- AND the window is 1280 × 800 pt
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
- THEN the text of `#debug-box` is set in `Atkinson Hyperlegible Mono`
- WHEN the app is shown in a free window of 600 × 500 pt
- THEN the wide layout is shown
- AND `#coordinates-label` is fully visible
- AND `#overlay-toggle` is fully visible
- AND `#offline-notice` is fully visible
- AND the floating elements are at least 0 pt apart and do not overlap
- AND no text on the screen is truncated or cut off
- AND every floating element lies inside the safe area, at least 0 pt from its edges
- WHEN the user taps `#date-button`
- THEN `#date-dialog-ok` is fully visible
- AND `#date-dialog-cancel` is fully visible
- WHEN the user taps `#date-dialog-cancel`
- AND the user taps `#selected-time`
- THEN `#time-dialog-ok` is fully visible
- AND `#time-dialog-cancel` is fully visible
- WHEN the user taps `#time-dialog-cancel`
- AND the app is shown in a free window of 360 × 640 pt
- THEN the compact layout is shown
- AND `#coordinates-label` is fully visible
- AND `#overlay-toggle` is fully visible
- AND `#offline-notice` is fully visible
- AND no floating element lies within 0 pt of the crosshair's box
- AND the floating elements are at least 0 pt apart and do not overlap
- AND no text on the screen is truncated or cut off
- AND every floating element lies inside the safe area, at least 0 pt from its edges
- AND the text of `#sunshine-headline` is set in `Atkinson Hyperlegible Next` at least 12 pt
- AND every icon on the screen is a `Material Symbols Rounded` symbol
- WHEN the user taps `#settings-button`
- THEN `#settings-title` is fully visible
- AND no text on the screen is truncated or cut off
- AND every icon on the screen is a `Material Symbols Rounded` symbol
- WHEN the user taps `#setting-coordinates`
- THEN `#choice-dialog-cancel` is fully visible
- WHEN the user taps `#choice-dialog-cancel`
- AND the user taps `#settings-offline-maps`
- THEN `#download-button` is fully visible
- AND no text on the screen is truncated or cut off
- WHEN the user taps `#region-1-delete`
- THEN `#delete-dialog-confirm` is fully visible
- AND `#delete-dialog-cancel` is fully visible
- WHEN the user taps `#delete-dialog-cancel`
- AND the user taps `#offline-back`
- AND the user taps `#setting-custom-resolution`
- THEN `#custom-resolution-title` is fully visible
- AND no text on the screen is truncated or cut off
- WHEN the user taps `#custom-resolution-back`
- AND the user taps `#settings-back`
- AND the user taps `#coordinates-label`
- THEN the on-screen keyboard is shown
- AND `#search-field` is fully visible
- AND no text on the screen is truncated or cut off
