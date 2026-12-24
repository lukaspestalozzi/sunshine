# screens-and-navigation Specification

## Purpose

The screens of Sunshine and the ways between them: the map screen and the full-window pages, the navigation and Back, and what a return to the map, a rotation, a resized window, a return after the system ended the app and a launch keep or reset. It implements the rules VIEW-1 to VIEW-5 of section 3.1 of `spec/SPEC.md`.

## Requirements

### Requirement: VIEW-1 Screens
The app MUST have a map screen and full-window pages: `Settings`, `Search` and `Custom resolution`. A page MUST replace the map while it is open. Besides these, the app MUST show only dialogs (date, clock, a setting's choices, a deletion's confirmation, etc.) and short notices.

#### Scenario: A launch shows the map screen and no page
@android @ios @web
- GIVEN the app is launched
- THEN `#map-screen` is shown
- AND `#settings-page` is not shown
- AND `#search-page` is not shown
- AND `#custom-resolution-page` is not shown
- AND no dialog is shown

#### Scenario: The Settings page replaces the map and fills the window
@android @ios @web
- GIVEN the app is launched
- AND the bounds of `#map-screen` are noted as `window`
- WHEN the user taps `#settings-button`
- THEN `#settings-page` is shown
- AND `#settings-title` shows `Settings`
- AND `#map-screen` is not shown
- AND `#settings-page` has the bounds noted as `window`

#### Scenario: The Search page replaces the map and fills the window
@android @ios @web
- GIVEN the app is launched
- AND the bounds of `#map-screen` are noted as `window`
- WHEN the user taps `#coordinates-label`
- THEN `#search-page` is shown
- AND `#map-screen` is not shown
- AND `#search-page` has the bounds noted as `window`

#### Scenario: The Custom resolution page replaces the map and fills the window
@android @ios @web
- GIVEN the stored settings are:
  | setting          | value  |
  | Shade resolution | Custom |
- AND the app is launched
- AND the bounds of `#map-screen` are noted as `window`
- WHEN the user taps `#settings-button`
- AND the user taps `#setting-custom-resolution`
- THEN `#custom-resolution-page` is shown
- AND `#custom-resolution-title` shows `Custom resolution`
- AND `#map-screen` is not shown
- AND `#custom-resolution-page` has the bounds noted as `window`

#### Scenario: The date and the clock open as dialogs over the map screen
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#date-button`
- THEN `#date-dialog` is shown
- AND `#map-screen` is shown
- WHEN the user taps `#date-dialog-cancel`
- AND the user taps `#selected-time`
- THEN `#time-dialog` is shown
- AND `#map-screen` is shown

#### Scenario: A setting's choices open as a dialog over the Settings page
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#setting-coordinates`
- THEN `#choice-dialog` is shown
- AND `#settings-page` is shown

#### Scenario: A location notice is a short notice on the map screen and no dialog
@android @ios @web
- GIVEN the app's location access is refused for good
- AND the app is launched
- WHEN the user taps `#location-button`
- THEN `#location-notice` is shown
- AND `#map-screen` is shown
- AND no dialog is shown

### Requirement: VIEW-1 Screens – Offline maps page of the apps
Apps: the app MUST also have the full-window page `Offline maps`, which MUST replace the map while it is open. The confirmation of a deletion MUST be a dialog.

#### Scenario: The Offline maps page replaces the map and fills the window
@android @ios
- GIVEN the app is launched
- AND the bounds of `#map-screen` are noted as `window`
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#offline-page` is shown
- AND `#offline-title` shows `Offline maps`
- AND `#map-screen` is not shown
- AND `#offline-page` has the bounds noted as `window`

#### Scenario: The confirmation of a deletion opens as a dialog over the Offline maps page
@android @ios
- GIVEN the device has stored the offline region of Interlaken at map zoom 17, complete, downloaded 1 day ago
- AND the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#region-1-delete`
- THEN `#delete-dialog` is shown
- AND `#offline-page` is shown

### Requirement: VIEW-2 Navigation
The Settings button MUST open `Settings`; the search pill MUST open `Search`. `Settings` MUST lead to `Custom resolution`. Back MUST go up one level; the on-screen back arrow and the platform's back MUST always do the same.

#### Scenario: The Settings button opens Settings and its back arrow leads back to the map
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- THEN `#settings-page` is shown
- WHEN the user taps `#settings-back`
- THEN `#map-screen` is shown
- AND `#settings-page` is not shown

#### Scenario: The search pill opens Search and its back arrow leads back to the map
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#coordinates-label`
- THEN `#search-page` is shown
- WHEN the user taps `#search-back`
- THEN `#map-screen` is shown
- AND `#search-page` is not shown

#### Scenario: The platform's back leaves Settings and Search as their back arrows do
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- AND the user goes back
- THEN `#map-screen` is shown
- AND `#settings-page` is not shown
- WHEN the user taps `#coordinates-label`
- AND the user goes back
- THEN `#map-screen` is shown
- AND `#search-page` is not shown

#### Scenario: The back arrows go up one level from Custom resolution
@android @ios @web
- GIVEN the stored settings are:
  | setting          | value  |
  | Shade resolution | Custom |
- AND the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#setting-custom-resolution`
- THEN `#custom-resolution-page` is shown
- WHEN the user taps `#custom-resolution-back`
- THEN `#settings-page` is shown
- AND `#custom-resolution-page` is not shown
- AND `#map-screen` is not shown
- WHEN the user taps `#settings-back`
- THEN `#map-screen` is shown

#### Scenario: The platform's back goes up one level from Custom resolution
@android @ios @web
- GIVEN the stored settings are:
  | setting          | value  |
  | Shade resolution | Custom |
- AND the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#setting-custom-resolution`
- AND the user goes back
- THEN `#settings-page` is shown
- AND `#custom-resolution-page` is not shown
- AND `#map-screen` is not shown
- WHEN the user goes back
- THEN `#map-screen` is shown

### Requirement: VIEW-2 Navigation – Offline maps
Apps: `Settings` MUST lead to `Offline maps`. Back MUST go up one level from it; the on-screen back arrow and the platform's back MUST always do the same.

#### Scenario: Settings leads to Offline maps, and both kinds of back go up one level
@android @ios
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#offline-page` is shown
- WHEN the user taps `#offline-back`
- THEN `#settings-page` is shown
- AND `#offline-page` is not shown
- WHEN the user taps `#settings-offline-maps`
- AND the user goes back
- THEN `#settings-page` is shown
- AND `#offline-page` is not shown
- AND `#map-screen` is not shown

### Requirement: VIEW-2 Navigation – back on the map
Back on the map MUST leave the app as the platform does (Android: ANDROID-3).

#### Scenario: Back on the map screen leaves the app
@android @web
- GIVEN the app is launched
- WHEN the user goes back
- THEN the app is not in the foreground

#### Scenario: Back on the map screen leaves the app after a page was left with its back arrow
@android @web
- GIVEN the app is launched
- AND the user taps `#settings-button`
- AND the user taps `#settings-back`
- THEN `#map-screen` is shown
- WHEN the user goes back
- THEN the app is not in the foreground

#### Scenario: Manual check: the map screen of iOS has no back, and the app is left as iOS apps are
@ios
- GIVEN an iPhone with the app showing the map screen
- WHEN the user swipes from the left edge of the screen, and then leaves the app with the home gesture
- THEN the swipe opens no page and does not leave the app, and the home gesture leaves the app as it leaves any iOS app

### Requirement: VIEW-2 Navigation – links
Apps: links MUST open in the external browser and leave the app as it was.

#### Scenario: A link of the attribution card opens in the external browser and leaves the map as it was
@android @ios
- GIVEN the first-run hint has been dismissed
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `OpenTopoMap` in `#attribution-map`
- THEN the address `https://opentopomap.org` is opened outside the app
- AND `#map-screen` is shown
- AND `#attribution` is shown
- AND the map centre is Interlaken
- AND the map zoom is 12

#### Scenario: A link of the Search page opens in the external browser and leaves the page as it was
@android @ios
- GIVEN the app is launched
- AND the user searches for `46.5935, 7.9091`
- WHEN the user taps `Photon` in `#search-attribution`
- THEN the address `https://photon.komoot.io/` is opened outside the app
- AND `#search-page` is shown
- AND `#search-field` shows `46.5935, 7.9091`

### Requirement: VIEW-2 Navigation – links of the website
Web: links MUST open in a new tab and leave the app as it was.

#### Scenario: A link of the attribution card opens in a new tab and leaves the map as it was
@web
- GIVEN the first-run hint has been dismissed
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `OpenTopoMap` in `#attribution-map`
- THEN the address `https://opentopomap.org` is opened outside the app
- AND `#map-screen` is shown
- AND `#attribution` is shown
- AND the map centre is Interlaken
- AND the map zoom is 12

#### Scenario: A link of the Search page opens in a new tab and leaves the page as it was
@web
- GIVEN the app is launched
- AND the user searches for `46.5935, 7.9091`
- WHEN the user taps `Photon` in `#search-attribution`
- THEN the address `https://photon.komoot.io/` is opened outside the app
- AND `#search-page` is shown
- AND `#search-field` shows `46.5935, 7.9091`

### Requirement: VIEW-3 Returning to the map
Coming back from a page MUST show the map as it was left, apart from what a changed setting or a chosen search result changes. `Search` MUST work on the map area that was visible when it was opened.

#### Scenario: The back arrow of Settings shows the map as it was left
@android @ios @web
- GIVEN the stored settings are:
  | setting  | value         |
  | Start at | Alps overview |
- AND the app is launched
- AND the user pans the map to Interlaken
- AND the user selects the date 2025-06-21
- AND the user selects the time 09:30
- AND the user taps `#overlay-option-sun-shade`
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-back`
- THEN `#map-screen` is shown
- AND the map centre is Interlaken
- AND the map zoom is 10
- AND `#date-button` shows `Saturday 21 Jun`
- AND `#selected-time` shows `09:30`
- AND `#overlay-option-sun-shade` is selected
- AND the map has drawn no frame with another camera since the return

#### Scenario: The platform's back from Search shows the map as it was left
@android @ios @web
- GIVEN the stored settings are:
  | setting  | value         |
  | Start at | Alps overview |
- AND the app is launched
- AND the user pans the map to Interlaken
- AND the user selects the time 09:30
- WHEN the user taps `#coordinates-label`
- AND the user types `eig`
- AND the user goes back
- THEN `#map-screen` is shown
- AND the map centre is Interlaken
- AND the map zoom is 10
- AND `#selected-time` shows `09:30`
- AND `#overlay-option-off` is selected
- AND the map has drawn no frame with another camera since the return

#### Scenario: A changed setting shows on the map after the return, and nothing else changes
@android @ios @web
- GIVEN the app is launched showing the Alps overview at map zoom 12
- THEN `#coordinates-text` shows `46.8182° N, 8.2275° E`
- WHEN the user taps `#settings-button`
- AND the user chooses `Degrees, minutes, seconds` for `Coordinates`
- AND the user taps `#settings-back`
- THEN `#coordinates-text` shows `46°49′05.5″ N, 8°13′39.0″ E`
- AND the map centre is the Alps overview
- AND the map zoom is 12

#### Scenario: A chosen search result moves the map and leaves the time and the overlay as they were
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 14
- AND the user selects the time 09:30
- WHEN the user searches for `46.5935, 7.9091`
- AND the user taps `#search-result-1`
- THEN `#map-screen` is shown
- AND the map centre is Lauterbrunnen
- AND the map zoom is 14
- AND `#selected-time` shows `09:30`
- AND `#overlay-option-off` is selected

#### Scenario: Search works on the map area that was visible when it was opened
@android @ios @web
- GIVEN every search is answered with these places:
  | osm       | lat      | lon     | key     | value | name  |
  | N31664302 | 46.57763 | 8.00547 | natural | peak  | Eiger |
- AND the app is launched showing Lauterbrunnen at map zoom 12
- AND the user pans the map to Interlaken
- WHEN the user searches for `eiger`
- THEN the first request for the search `eiger` had the query parameters:
  | name  | value |
  | q     | eiger |
  | lat   | 46.7  |
  | lon   | 7.9   |
  | limit | 10    |
- AND the search results are:
  | title | distance |
  | Eiger | 16 km    |

### Requirement: VIEW-3 Returning to the map – Offline maps
Apps: `Offline maps` MUST work on the map area that was visible when `Settings` was opened.

#### Scenario: A region is added for the map area that was visible when Settings was opened
@android @ios
- GIVEN the app is launched showing Interlaken at map zoom 17
- AND the user drags the map 110 pt left
- THEN `#coordinates-text` shows `46.6863° N, 7.8638° E`
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- THEN `#region-1-name` shows `46.6863° N, 7.8638° E`

### Requirement: VIEW-4 Nothing is lost
Rotating the device or resizing the window MUST lose nothing the user chose or typed. Only the layout and the visible area adapt.

#### Scenario: A rotation keeps the camera, the date, the time, the overlay choice and the details
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 10
- AND the user selects the date 2025-06-21
- AND the user selects the time 09:30
- AND the user taps `#overlay-option-sun-shade`
- AND the user taps `#details-toggle`
- THEN the compact layout is shown
- WHEN the device is rotated to landscape
- THEN the wide layout is shown
- AND the map centre is Interlaken
- AND the map zoom is 10
- AND `#date-button` shows `Saturday 21 Jun`
- AND `#selected-time` shows `09:30`
- AND `#overlay-option-sun-shade` is selected
- AND `#details` is shown
- WHEN the device is rotated to portrait
- THEN the compact layout is shown
- AND the map centre is Interlaken
- AND the map zoom is 10

#### Scenario: A rotation keeps the text typed in the search field
@android @ios @web
- GIVEN the app is launched
- AND the user taps `#coordinates-label`
- AND the user types `eig`
- WHEN the device is rotated to landscape
- THEN `#search-page` is shown
- AND `#search-field` shows `eig`

#### Scenario: A rotation keeps the date picked in the open date dialog
@android @ios @web
- GIVEN the app is launched
- AND the user taps `#date-button`
- AND the user picks 2025-06-21 in the date dialog
- WHEN the device is rotated to landscape
- THEN the date dialog is open at 2025-06-21

#### Scenario: A resized window keeps the camera, the time and the overlay choice
@android @web
- GIVEN the app is launched showing Interlaken at map zoom 10
- AND the user selects the time 09:30
- AND the user taps `#overlay-option-sun-shade`
- THEN the compact layout is shown
- WHEN the window is 700 × 500 pt
- THEN the wide layout is shown
- AND the map centre is Interlaken
- AND the map zoom is 10
- AND `#selected-time` shows `09:30`
- AND `#overlay-option-sun-shade` is selected

#### Scenario: A resized window keeps the open page and a slider value that is not saved yet
@android @web
- GIVEN the stored settings are:
  | setting          | value  |
  | Shade resolution | Custom |
- AND the app is launched
- AND the user taps `#settings-button`
- AND the user taps `#setting-custom-resolution`
- AND the user moves the slider `#custom-sun-shade-cell` to `4 pt`
- WHEN the window is 700 × 500 pt
- THEN `#custom-resolution-page` is shown
- AND `#custom-sun-shade-cell-value` shows `4 pt`

#### Scenario: A resized iPad window keeps the camera, the time and the overlay choice
@ios
- GIVEN the window is 820 × 1180 pt
- AND the app is launched showing Interlaken at map zoom 10
- AND the user selects the time 09:30
- AND the user taps `#overlay-option-sun-shade`
- WHEN the app's iPad window is about 410 × 1180 pt
- THEN the map centre is Interlaken
- AND the map zoom is 10
- AND `#selected-time` shows `09:30`
- AND `#overlay-option-sun-shade` is selected

### Requirement: VIEW-4 Nothing is lost – return after the system ended the app
Apps: when the system ends the app in the background, its return MUST restore the screen, camera, time, overlay choice, the area of an open page and an open settings dialog; the search field is then empty and focused, unsaved custom values are lost, the location button is idle, and overlays may be computed again. Such a return MUST NOT be a launch.

#### Scenario: The return restores the map screen with its camera, time and overlay choice and is no launch
@android @ios
- GIVEN the stored settings are:
  | setting  | value         |
  | Start at | Alps overview |
- AND the app is launched
- AND the user pans the map to Interlaken
- AND the user selects the date 2025-06-21
- AND the user selects the time 09:30
- AND the user taps `#overlay-option-sun-shade`
- WHEN the platform ends the app in the background
- AND the app returns to the foreground
- THEN `#map-screen` is shown
- AND the map centre is Interlaken
- AND the map zoom is 10
- AND `#date-button` shows `Saturday 21 Jun`
- AND `#selected-time` shows `09:30`
- AND `#overlay-option-sun-shade` is selected

#### Scenario: The return restores the Settings page with its open choice dialog
@android @ios
- GIVEN the app is launched
- AND the user taps `#settings-button`
- AND the user taps `#setting-coordinates`
- WHEN the platform ends the app in the background
- AND the app returns to the foreground
- THEN `#settings-page` is shown
- AND `#map-screen` is not shown
- AND `#choice-dialog` is shown
- AND `#choice-option-decimal` is selected
- WHEN the user taps `#choice-option-swiss-grid-lv95`
- THEN `#setting-coordinates` shows `Coordinates Swiss grid LV95`

#### Scenario: The return restores the Search page with an empty, focused field and the area it was opened on
@android @ios
- GIVEN the stored settings are:
  | setting  | value         |
  | Start at | Alps overview |
- AND the app is launched
- AND the user pans the map to Interlaken
- AND the user taps `#coordinates-label`
- AND the user types `eig`
- WHEN the platform ends the app in the background
- AND the app returns to the foreground
- THEN `#search-page` is shown
- AND `#search-field` shows `Search places or coordinates`
- AND `#search-field` has the keyboard focus
- WHEN the user types `eiger`
- AND 1 s passes
- THEN the first request for the search `eiger` had the query parameters:
  | name  | value |
  | q     | eiger |
  | lat   | 46.7  |
  | lon   | 7.9   |
  | limit | 10    |

#### Scenario: The return restores the Offline maps page with the area it was opened on
@android @ios
- GIVEN the app is launched showing Interlaken at map zoom 17
- AND the user drags the map 110 pt left
- AND the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- WHEN the platform ends the app in the background
- AND the app returns to the foreground
- THEN `#offline-page` is shown
- WHEN the user taps `#download-button`
- THEN `#region-1-name` shows `46.6863° N, 7.8638° E`

#### Scenario: The return restores the Custom resolution page without its unsaved values
@android @ios
- GIVEN the stored settings are:
  | setting          | value  |
  | Shade resolution | Custom |
- AND the app is launched
- AND the user taps `#settings-button`
- AND the user taps `#setting-custom-resolution`
- AND the user moves the slider `#custom-sun-shade-cell` to `4 pt`
- WHEN the platform ends the app in the background
- AND the app returns to the foreground
- THEN `#custom-resolution-page` is shown
- AND `#custom-sun-shade-cell-value` shows `2 pt`

#### Scenario: The location button is idle after the return
@android @ios
- GIVEN the app's location access is precise
- AND the app is launched
- AND the user taps `#location-button`
- THEN the location button is waiting
- WHEN the platform ends the app in the background
- AND the app returns to the foreground
- THEN the location button is idle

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

### Requirement: VIEW-5 Launch
Every launch MUST open the map screen at the `Start at` view (VIEW-9), at the current time, with the overlay `Off`, and with the details and the first-run hint as stored (STATE-4).

#### Scenario: The first launch opens the map screen at the start view, at the current time, with the overlay off
@android @ios @web
- GIVEN the current time is 2025-06-21 14:37:40
- AND the app is launched
- THEN `#map-screen` is shown
- AND the map centre is the Alps overview
- AND the map zoom is 10
- AND the map has drawn no frame with another camera since the launch
- AND `#date-button` shows `Saturday 21 Jun`
- AND `#selected-time` shows `14:37`
- AND `#overlay-option-off` is selected
- AND `#details` is not shown
- AND `#first-run-hint` is shown

#### Scenario: A launch shows the details and the first-run hint as they are stored
@android @ios @web
- GIVEN the stored settings are:
  | setting        | value                                |
  | Details        | expanded                             |
  | First-run hint | dismissed                            |
  | Last view      | 46.6863° N, 7.8632° E at map zoom 12 |
- AND the app is launched
- THEN `#map-screen` is shown
- AND `#details` is shown
- AND `#first-run-hint` is not shown
- AND the map centre is Interlaken
- AND the map zoom is 12
- AND the map has drawn no frame with another camera since the launch

#### Scenario: A later launch opens the map screen again, at the current time and with the overlay off
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 10
- AND the user taps `#first-run-hint-got-it`
- AND the user taps `#details-toggle`
- AND the user selects the time 09:30
- AND the user taps `#overlay-option-sun-shade`
- AND the user taps `#settings-button`
- WHEN the app is closed
- AND 5 min pass
- AND the app is launched
- THEN `#map-screen` is shown
- AND `#settings-page` is not shown
- AND the map centre is Interlaken
- AND the map zoom is 10
- AND `#selected-time` shows `12:05`
- AND `#overlay-option-off` is selected
- AND `#details` is shown
- AND `#first-run-hint` is not shown

### Requirement: VIEW-5 Launch – page load of the website
Web: every page load MUST be a launch: it MUST open the map screen at the `Start at` view (VIEW-9), at the current time, with the overlay `Off`, and with the details and the first-run hint as stored (STATE-4).

#### Scenario: A reload of the page opens the map screen at the current time with the overlay off
@web
- GIVEN the app is launched showing Interlaken at map zoom 10
- AND the user taps `#first-run-hint-got-it`
- AND the user taps `#details-toggle`
- AND the user selects the time 09:30
- AND the user taps `#overlay-option-sun-shade`
- AND the user taps `#settings-button`
- WHEN 5 min pass
- AND the user reloads the page
- THEN `#map-screen` is shown
- AND `#settings-page` is not shown
- AND the map centre is Interlaken
- AND the map zoom is 10
- AND `#selected-time` shows `12:05`
- AND `#overlay-option-off` is selected
- AND `#details` is shown
- AND `#first-run-hint` is not shown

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
