# platform-web Specification

## Purpose

What differs on the website, section 6.3 of spec/SPEC.md (SITE-1 to SITE-6): the browsers and the hosting, what the website lacks without offline regions, how it behaves in a browser, with a mouse and a keyboard, how it gets positions, and how it follows the browser's text size.

## Requirements

### Requirement: SITE-1 Browsers and hosting
The website MUST work in the latest two major versions of Chrome, Edge, Firefox and Safari, on desktops, phones and tablets.

#### Scenario: The website works in Firefox
@web
- GIVEN the browser is `Firefox`
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#map-screen` is shown
- AND `#coordinates-text` shows `46.6863° N, 7.8632° E`
- AND `#details-altitude` shows `Altitude 500 m`
- AND the state badge is sun

#### Scenario: The website works in WebKit
@web
- GIVEN the browser is `WebKit`
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#map-screen` is shown
- AND `#coordinates-text` shows `46.6863° N, 7.8632° E`
- AND `#details-altitude` shows `Altitude 500 m`
- AND the state badge is sun

#### Scenario: The website works in Chromium
@web
- GIVEN the browser is `Chromium`
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#map-screen` is shown
- AND `#coordinates-text` shows `46.6863° N, 7.8632° E`
- AND `#details-altitude` shows `Altitude 500 m`
- AND the state badge is sun

#### Scenario: The website works on a phone in portrait and in landscape
@web
- GIVEN the app is launched showing Interlaken at map zoom 12
- THEN the compact layout is shown
- AND no text on the screen is truncated or cut off
- WHEN the device is rotated to landscape
- THEN the wide layout is shown
- AND no text on the screen is truncated or cut off
- AND every floating element lies inside the safe area, at least 0 pt from its edges

#### Scenario: The website works on a tablet in portrait and in landscape
@web
- GIVEN the window is 820 × 1180 pt
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#map-screen` is shown
- AND `#coordinates-label` is fully visible
- AND `#overlay-toggle` is fully visible
- AND `#sun-panel` is shown
- AND no text on the screen is truncated or cut off
- AND every floating element lies inside the safe area, at least 0 pt from its edges
- AND no floating element lies within 0 pt of the crosshair's box
- WHEN the device is rotated to landscape
- THEN the wide layout is shown
- AND no text on the screen is truncated or cut off
- AND every floating element lies inside the safe area, at least 0 pt from its edges

#### Scenario: The website works on a desktop with a mouse and a keyboard
@web
- GIVEN the window is 1440 × 900 pt
- AND the user uses a mouse and keyboard
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN the wide layout is shown
- AND `#coordinates-text` shows `46.6863° N, 7.8632° E`
- AND `#details-altitude` shows `Altitude 500 m`
- AND no text on the screen is truncated or cut off
- AND every floating element lies inside the safe area, at least 0 pt from its edges
- AND no floating element lies within 0 pt of the crosshair's box

#### Scenario: Manual check: the website works in the latest two major versions of the four browsers
@web
- GIVEN the published website, and the latest two major versions of Chrome, Edge, Firefox and Safari, on a desktop, a phone and a tablet
- WHEN the user opens the website in each browser, pans and zooms the map, selects `Sun & shade`, drags the time tape, searches for a place and opens `Settings`
- THEN in every browser the map, the altitude, the headline, the overlay, the search results and the pages show as in the Chromium build of the tests, and nothing is missing or broken

### Requirement: SITE-1 Browsers and hosting – static files
The website MUST be a set of static files served over HTTPS, with no server of its own; every computation runs in the browser. It serves its scripts, styles, fonts and icons from its own origin.

#### Scenario: The website asks its own origin only for its built files
@web
- GIVEN the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#overlay-option-sun-shade`
- AND the user taps `#settings-button`
- AND the user goes back
- AND the user searches for `eiger`
- THEN every request to the website's origin was for one of its built files
- AND exactly 1 search request has been sent

#### Scenario: The sun is computed in the browser without a network
@web
- GIVEN the device is offline
- AND the current time is 2025-12-21 02:00
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN the state badge is night
- AND `#details-sunrise` shows `Sunrise <time>` where:
  | placeholder | value    |
  | time        | any time |
- AND `#details-day-length` shows `Day length <h> h <m> min` where:
  | placeholder | value            |
  | h           | any whole number |
  | m           | any whole number |
- AND every request to the website's origin was for one of its built files

#### Scenario: Fonts and icons come from the website's own files
@web
- GIVEN the app is launched
- THEN the text of `#sunshine-headline` is set in `Atkinson Hyperlegible Next`
- AND every icon on the screen is a `Material Symbols Rounded` symbol
- AND every request to the website's origin was for one of its built files

### Requirement: SITE-1 Browsers and hosting – not listed
The website is for the product owner's personal use and MUST NOT be listed anywhere: every page carries `<meta name="robots" content="noindex, nofollow">`, and the site's root serves a `robots.txt` that disallows all crawlers where the host allows it.

#### Scenario: Every page carries the robots directive
@web
- GIVEN the stored settings are:
  | setting          | value  |
  | Shade resolution | Custom |
- AND the app is launched
- THEN the page's robots directive is `noindex, nofollow`
- WHEN the user taps `#settings-button`
- THEN the page's robots directive is `noindex, nofollow`
- WHEN the user taps `#setting-custom-resolution`
- THEN the page's robots directive is `noindex, nofollow`
- WHEN the user taps `#custom-resolution-back`
- AND the user taps `#settings-back`
- AND the user taps `#coordinates-label`
- THEN the page's robots directive is `noindex, nofollow`

#### Scenario: The robots.txt at the site's root disallows all crawlers
@web
- GIVEN the app is launched
- THEN the website's file `robots.txt` has the lines:
  | line          |
  | User-agent: * |
  | Disallow: /   |

### Requirement: SITE-2 Online only
The website MUST have no offline regions, no `Offline maps`, no `Browsed tiles limit` and no `Clear browsed tiles`.

#### Scenario: The Settings page of the website has no entry for offline maps or browsed tiles
@web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- THEN `#settings-page` is shown
- AND `#settings-offline-maps` is not shown
- AND `Offline maps` is not shown
- AND `#setting-browsed-limit` is not shown
- AND `Browsed tiles limit` is not shown
- AND `#clear-browsed-button` is not shown
- AND `Clear browsed tiles` is not shown
- AND `#offline-page` is not shown
- AND `#setting-reuse-searches` is shown
- AND `#clear-saved-button` is shown

### Requirement: SITE-2 Online only – without network
Without network the website MUST show what the browser has cached.

#### Scenario: Map tiles that the browser has cached show without a network
@web
- GIVEN the device is offline
- AND the browser has cached the map tile `17/68398/46267`, received 1 h ago with the header `Cache-Control: max-age=86400`
- AND the browser has cached the map tile `17/68398/46268`, received 1 h ago with the header `Cache-Control: max-age=86400`
- AND the browser has cached the map tile `17/68398/46269`, received 1 h ago with the header `Cache-Control: max-age=86400`
- AND the app is launched showing 46.68619° N, 7.86209° E at map zoom 17
- THEN `#offline-notice` shows `You are offline. Map tiles may be missing.`
- AND the map shows no pixel of the colour #E1E6EB
- AND no request for the map tile `17/68398/46268` has been sent

#### Scenario: An elevation tile that the browser has cached gives the altitude without a network
@web
- GIVEN the device is offline
- AND the browser has cached the elevation tile `12/2137/1445`, received 1 h ago with the header `Cache-Control: max-age=86400`
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude 500 m`
- AND no request for the elevation tile `12/2137/1445` has been sent

#### Scenario: Without a network and without a cached tile the altitude is unknown
@web
- GIVEN the device is offline
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#offline-notice` shows `You are offline. Map tiles may be missing.`
- AND `#details-altitude` shows `Altitude unknown`

### Requirement: SITE-3 Browser behaviour
Every page load MUST be a launch.

#### Scenario: A reload is a launch
@web
- GIVEN the app is launched showing Interlaken at map zoom 10
- AND the user taps `#overlay-option-sun-shade`
- WHEN 5 min pass
- AND the user reloads the page
- THEN `#map-screen` is shown
- AND `#overlay-option-off` is selected
- AND `#selected-time` shows `12:05`

#### Scenario: A reload with a page open opens the map screen
@web
- GIVEN the app is launched
- AND the user taps `#settings-button`
- WHEN the user reloads the page
- THEN `#map-screen` is shown
- AND `#settings-page` is not shown

#### Scenario: A page load in a new tab after the tab was closed is a launch
@web
- GIVEN the app is launched showing Interlaken at map zoom 10
- AND the user taps `#overlay-option-sun-shade`
- WHEN the app is closed
- AND 5 min pass
- AND the app is launched
- THEN `#overlay-option-off` is selected
- AND `#selected-time` shows `12:05`

### Requirement: SITE-3 Browser behaviour – pages and history
Pages MUST have no addresses of their own, but opening one adds a history entry, so that the browser's back acts as back.

#### Scenario: The browser's back goes up one level and the address never changes
@web
- GIVEN the stored settings are:
  | setting          | value  |
  | Shade resolution | Custom |
- AND the app is launched
- WHEN the user taps `#settings-button`
- THEN `#settings-page` is shown
- AND the browser's address is the same as at the launch
- WHEN the user taps `#setting-custom-resolution`
- THEN `#custom-resolution-page` is shown
- AND the browser's address is the same as at the launch
- WHEN the user goes back
- THEN `#settings-page` is shown
- AND `#custom-resolution-page` is not shown
- WHEN the user goes back
- THEN `#map-screen` is shown
- AND `#settings-page` is not shown
- AND the app is in the foreground
- AND the browser's address is the same as at the launch

#### Scenario: The browser's back closes the Search page
@web
- GIVEN the app is launched
- WHEN the user taps `#coordinates-label`
- THEN `#search-page` is shown
- AND the browser's address is the same as at the launch
- WHEN the user goes back
- THEN `#map-screen` is shown
- AND `#search-page` is not shown
- AND the app is in the foreground

#### Scenario: The browser's back still acts as back after a page was left with its back arrow
@web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-back`
- AND the user taps `#settings-button`
- AND the user goes back
- THEN `#map-screen` is shown
- AND `#settings-page` is not shown
- AND the app is in the foreground

### Requirement: SITE-3 Browser behaviour – heavy work
The website MUST meet BUDGET-3 while heavy work runs; running it off the main thread is advised.

#### Scenario: Manual check: the map and the time tape stay responsive while the website computes a day
@web
- GIVEN the website in the browser of the Android reference phone of BUDGET-1 (BUDGET-7), at Lauterbrunnen at map zoom 12, with the resolution `Normal` and a frame-time record running
- WHEN the user selects `Sun & shade` and, while the whole day computes, pans the map, drags the time tape and flings it
- THEN no two frames are more than 100 ms apart

### Requirement: SITE-3 Browser behaviour – hidden page
A hidden page MUST count as the app in the background.

#### Scenario: Positions stop while the page is hidden and the last position is old on return
@web
- GIVEN the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- AND the device reports the position 46.6900° N, 7.8700° E
- WHEN the app goes to the background
- THEN the app is not receiving position updates
- WHEN the app returns to the foreground
- THEN the app is receiving position updates
- AND the position dot is old at 46.6900° N, 7.8700° E
- WHEN the device reports the position 46.6900° N, 7.8700° E
- THEN the position dot is fresh at 46.6900° N, 7.8700° E

#### Scenario: A page that is shown again is no launch
@web
- GIVEN the app is launched showing Interlaken at map zoom 10
- AND the user taps `#overlay-option-sun-shade`
- WHEN the app goes to the background
- AND 5 min pass
- AND the app returns to the foreground
- THEN `#overlay-option-sun-shade` is selected
- AND `#selected-time` shows `12:00`

#### Scenario: A change of time zone takes effect when the page is shown again
@web
- GIVEN the app is launched
- WHEN the device's time zone is `America/New_York`
- THEN `#selected-time` shows `12:00`
- WHEN the app goes to the background
- AND the app returns to the foreground
- THEN `#selected-time` shows `06:00`

### Requirement: SITE-3 Browser behaviour – links
Links MUST open in a new tab.

#### Scenario: The links of the attribution card open in a new tab
@web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- WHEN the user taps `OpenStreetMap` in `#attribution-map`
- THEN the address `https://www.openstreetmap.org/copyright` is opened outside the app
- AND `#map-screen` is shown
- AND the browser's address is the same as at the launch
- WHEN the user taps `Mapterhorn` in `#attribution-elevation`
- THEN the address `https://mapterhorn.com/attribution/` is opened outside the app
- AND `#map-screen` is shown
- AND the browser's address is the same as at the launch

### Requirement: SITE-4 Pointer and keyboard
Buttons, links, fields and dialogs MUST be the matching HTML elements.

#### Scenario: The buttons of the map screen are button elements
@web
- GIVEN the app is launched
- THEN `#settings-button` is the HTML element `button`
- AND `#location-button` is the HTML element `button`
- AND `#coordinates-label` is the HTML element `button`
- AND `#date-button` is the HTML element `button`
- AND `#selected-time` is the HTML element `button`
- AND `#now-button` is the HTML element `button`
- AND `#first-run-hint-got-it` is the HTML element `button`

#### Scenario: The search field is an input element
@web
- GIVEN the app is launched
- WHEN the user taps `#coordinates-label`
- THEN `#search-field` is the HTML element `input`
- AND `#search-back` is the HTML element `button`

#### Scenario: A link is an anchor element and a dialog is a dialog element
@web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- THEN `#about-licence` is the HTML element `a`
- AND `#settings-back` is the HTML element `button`
- AND `#clear-saved-button` is the HTML element `button`
- WHEN the user taps `#setting-coordinates`
- THEN `#choice-dialog` is the HTML element `dialog`
- AND `#choice-dialog-cancel` is the HTML element `button`

### Requirement: SITE-4 Pointer and keyboard – pickers
The date and clock pickers (INFO-4) MUST be the website's own dialogs with `OK` and `Cancel`, and the clock is 24-hour whatever the browser's locale.

#### Scenario: The date picker is a dialog of the website with OK and Cancel
@web
- GIVEN the app is launched
- WHEN the user taps `#date-button`
- THEN the date dialog is open at 2025-12-21
- AND `#date-dialog` is the HTML element `dialog`
- AND `#date-dialog-ok` shows `OK`
- AND `#date-dialog-cancel` shows `Cancel`
- WHEN the user picks 2025-12-24 in the date dialog
- AND the user taps `#date-dialog-cancel`
- THEN no dialog is shown
- AND `#date-button` shows `Sunday 21 Dec`
- WHEN the user taps `#date-button`
- AND the user picks 2025-12-24 in the date dialog
- AND the user taps `#date-dialog-ok`
- THEN `#date-button` shows `Wednesday 24 Dec`

#### Scenario: The clock picker is a dialog of the website with OK and Cancel
@web
- GIVEN the current time is 2025-12-21 15:30
- AND the app is launched
- WHEN the user taps `#selected-time`
- THEN the clock dialog is open at 15:30
- AND `#time-dialog` is the HTML element `dialog`
- AND `#time-dialog-ok` shows `OK`
- AND `#time-dialog-cancel` shows `Cancel`
- WHEN the user picks 21:45 in the clock dialog
- AND the user taps `#time-dialog-cancel`
- THEN no dialog is shown
- AND `#selected-time` shows `15:30`
- WHEN the user taps `#selected-time`
- AND the user picks 21:45 in the clock dialog
- AND the user taps `#time-dialog-ok`
- THEN `#selected-time` shows `21:45`

#### Scenario: The clock is 24-hour in a browser set to a 12-hour locale
@web
- GIVEN the device's language is `English (United States)`
- AND the device's 12-hour clock is on
- AND the current time is 2025-12-21 15:30
- AND the app is launched
- THEN `#selected-time` shows `15:30`
- WHEN the user taps `#selected-time`
- THEN the clock dialog is open at 15:30
- WHEN the user picks 21:45 in the clock dialog
- AND the user taps `#time-dialog-ok`
- THEN `#selected-time` shows `21:45`

### Requirement: SITE-4 Pointer and keyboard – mouse
With a mouse, dragging MUST pan the map, the wheel and a double click zoom about the pointer (one notch at most one level), and a click centres.

#### Scenario: Dragging with the mouse pans the map
@web
- GIVEN the user uses a mouse and keyboard
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user drags the map 100 pt left
- THEN the map centre is 46.6863° N, 7.880366° E (±0.0002°)
- AND the map zoom is 12

#### Scenario: A click centres the map on the clicked point
@web
- GIVEN the user uses a mouse and keyboard
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps the map at 100 pt right of the crosshair
- THEN the map centre is 46.6863° N, 7.880366° E (±0.0002°)
- AND the map zoom is 12

#### Scenario: A double click zooms in by one level about the pointer
@web
- GIVEN the user uses a mouse and keyboard
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user double-taps the map at 100 pt right of the crosshair
- THEN the map zoom is 13 (±0.01)
- AND the map centre is 46.6863° N, 7.871783° E (±0.0002°)

#### Scenario: One notch of the wheel forward zooms in by at most one level about the pointer
@web
- GIVEN the user uses a mouse and keyboard
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user scrolls the mouse wheel 1 notch forward over 100 pt right of the crosshair
- THEN the map zoom is 12.51 (±0.5)
- WHEN the user taps the map at 100 pt right of the crosshair
- THEN the map centre is 46.6863° N, 7.880366° E (±0.0002°)

#### Scenario: One notch of the wheel backward zooms out by at most one level about the pointer
@web
- GIVEN the user uses a mouse and keyboard
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user scrolls the mouse wheel 1 notch backward over 100 pt right of the crosshair
- THEN the map zoom is 11.49 (±0.5)
- WHEN the user taps the map at 100 pt right of the crosshair
- THEN the map centre is 46.6863° N, 7.880366° E (±0.0002°)

### Requirement: SITE-4 Pointer and keyboard – keyboard
With a keyboard, every control MUST be reachable with Tab; on the focused tape, Left and Right act as `Earlier` and `Later`; Escape closes a dialog, else the page; on the focused map, the arrow keys pan by a quarter of the view and `+` and `-` zoom by one level.

#### Scenario: Every control of the map screen is reachable with Tab
@web
- GIVEN the user uses a mouse and keyboard
- AND the app is launched
- THEN `#map` can be reached with the Tab key
- AND `#coordinates-label` can be reached with the Tab key
- AND `#settings-button` can be reached with the Tab key
- AND `#overlay-option-off` can be reached with the Tab key
- AND `#first-run-hint-got-it` can be reached with the Tab key
- AND `#location-button` can be reached with the Tab key
- AND `#date-button` can be reached with the Tab key
- AND `#selected-time` can be reached with the Tab key
- AND `#now-button` can be reached with the Tab key
- AND `#time-tape` can be reached with the Tab key
- AND `#details-toggle` can be reached with the Tab key

#### Scenario: Every control of the Settings page is reachable with Tab
@web
- GIVEN the user uses a mouse and keyboard
- AND the app is launched
- WHEN the user taps `#settings-button`
- THEN `#settings-back` can be reached with the Tab key
- AND `#setting-coordinates` can be reached with the Tab key
- AND `#setting-keep-screen-on` can be reached with the Tab key
- AND `#setting-start-at` can be reached with the Tab key
- AND `#setting-overlay-opacity` can be reached with the Tab key
- AND `#setting-shade-resolution` can be reached with the Tab key
- AND `#setting-reuse-searches` can be reached with the Tab key
- AND `#clear-saved-button` can be reached with the Tab key
- AND `#debug-switch-timings` can be reached with the Tab key
- AND `#debug-switch-tiles` can be reached with the Tab key
- AND `#debug-switch-day-state` can be reached with the Tab key
- AND `#debug-switch-agreement` can be reached with the Tab key
- AND `#about-open-source-licences` can be reached with the Tab key

#### Scenario: Every control of the Search page and of the Custom resolution page is reachable with Tab
@web
- GIVEN the user uses a mouse and keyboard
- AND the stored settings are:
  | setting          | value  |
  | Shade resolution | Custom |
- AND the app is launched
- WHEN the user taps `#coordinates-label`
- AND the user types `ei`
- THEN `#search-back` can be reached with the Tab key
- AND `#search-field` can be reached with the Tab key
- AND `#search-clear` can be reached with the Tab key
- WHEN the user taps `#search-back`
- AND the user taps `#settings-button`
- AND the user taps `#setting-custom-resolution`
- THEN `#custom-resolution-back` can be reached with the Tab key
- AND `#custom-sun-shade-cell` can be reached with the Tab key
- AND `#custom-sun-shade-step` can be reached with the Tab key

#### Scenario: The buttons of the dialogs are reachable with Tab
@web
- GIVEN the user uses a mouse and keyboard
- AND the app is launched
- WHEN the user taps `#date-button`
- THEN `#date-dialog-ok` can be reached with the Tab key
- AND `#date-dialog-cancel` can be reached with the Tab key
- WHEN the user taps `#date-dialog-cancel`
- AND the user taps `#selected-time`
- THEN `#time-dialog-ok` can be reached with the Tab key
- AND `#time-dialog-cancel` can be reached with the Tab key
- WHEN the user taps `#time-dialog-cancel`
- AND the user taps `#settings-button`
- AND the user taps `#setting-coordinates`
- THEN `#choice-dialog-cancel` can be reached with the Tab key

#### Scenario: The attribution button is reachable with Tab once the attribution card has collapsed
@web
- GIVEN the user uses a mouse and keyboard
- AND the first-run hint has been dismissed
- AND the app is launched
- WHEN 5 s pass
- THEN `#attribution` is not shown
- AND `#attribution-button` can be reached with the Tab key

#### Scenario: Left and Right on the focused tape act as Earlier and Later
@web
- GIVEN the user uses a mouse and keyboard
- AND the app is launched
- WHEN the user presses `ArrowRight` on `#time-tape`
- THEN `#selected-time` shows `12:05`
- WHEN the user presses `ArrowLeft` on `#time-tape`
- AND the user presses `ArrowLeft` on `#time-tape`
- THEN `#selected-time` shows `11:55`
- AND the accessible value of `#time-tape` is `11:55`

#### Scenario: Escape closes a dialog and then the page
@web
- GIVEN the user uses a mouse and keyboard
- AND the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#setting-coordinates`
- THEN `#choice-dialog` is shown
- WHEN the user presses `Escape`
- THEN no dialog is shown
- AND `#settings-page` is shown
- AND `#setting-coordinates` shows `Coordinates Decimal`
- WHEN the user presses `Escape`
- THEN `#map-screen` is shown
- AND `#settings-page` is not shown

#### Scenario: Escape closes a picker without a change
@web
- GIVEN the user uses a mouse and keyboard
- AND the app is launched
- WHEN the user taps `#date-button`
- AND the user picks 2025-12-24 in the date dialog
- AND the user presses `Escape`
- THEN no dialog is shown
- AND `#date-button` shows `Sunday 21 Dec`
- AND `#map-screen` is shown

#### Scenario: Escape closes the Search page and the Custom resolution page
@web
- GIVEN the user uses a mouse and keyboard
- AND the stored settings are:
  | setting          | value  |
  | Shade resolution | Custom |
- AND the app is launched
- WHEN the user taps `#coordinates-label`
- AND the user presses `Escape`
- THEN `#map-screen` is shown
- AND `#search-page` is not shown
- WHEN the user taps `#settings-button`
- AND the user taps `#setting-custom-resolution`
- THEN `#custom-resolution-page` is shown
- WHEN the user presses `Escape`
- THEN `#custom-resolution-page` is not shown

#### Scenario: The left and right arrow keys pan the focused map by a quarter of the view
@web
- GIVEN the user uses a mouse and keyboard
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user presses `ArrowRight` on `#map`
- THEN the map centre is 46.6863° N, 7.880366° E (±0.0002°)
- AND the map zoom is 12
- WHEN the user presses `ArrowLeft` on `#map`
- AND the user presses `ArrowLeft` on `#map`
- THEN the map centre is 46.6863° N, 7.846034° E (±0.0002°)

#### Scenario: The up and down arrow keys pan the focused map by a quarter of the view
@web
- GIVEN the user uses a mouse and keyboard
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user presses `ArrowUp` on `#map`
- THEN the map centre is 46.71132° N, 7.8632° E (±0.0002°)
- AND the map zoom is 12
- WHEN the user presses `ArrowDown` on `#map`
- AND the user presses `ArrowDown` on `#map`
- THEN the map centre is 46.66127° N, 7.8632° E (±0.0002°)

#### Scenario: Plus and minus zoom the focused map by one level
@web
- GIVEN the user uses a mouse and keyboard
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user presses `+` on `#map`
- THEN the map zoom is 13
- WHEN the user presses `-` on `#map`
- AND the user presses `-` on `#map`
- THEN the map zoom is 11

### Requirement: SITE-4 Pointer and keyboard – visible focus
The focus MUST always be visible.

#### Scenario: A control of the map screen that gets the focus with Tab shows it
@web
- GIVEN the user uses a mouse and keyboard
- AND the app is launched
- WHEN the user presses `Shift+Tab` on `#settings-button`
- AND the user presses `Tab`
- THEN `#settings-button` shows a focus indicator
- WHEN the user presses `Shift+Tab` on `#now-button`
- AND the user presses `Tab`
- THEN `#now-button` shows a focus indicator
- WHEN the user presses `Shift+Tab` on `#time-tape`
- AND the user presses `Tab`
- THEN `#time-tape` shows a focus indicator
- WHEN the user presses `Shift+Tab` on `#map`
- AND the user presses `Tab`
- THEN `#map` shows a focus indicator

#### Scenario: A control of a page and of a dialog that gets the focus with Tab shows it
@web
- GIVEN the user uses a mouse and keyboard
- AND the app is launched
- WHEN the user taps `#settings-button`
- AND the user presses `Shift+Tab` on `#clear-saved-button`
- AND the user presses `Tab`
- THEN `#clear-saved-button` shows a focus indicator
- WHEN the user taps `#setting-coordinates`
- AND the user presses `Shift+Tab` on `#choice-dialog-cancel`
- AND the user presses `Tab`
- THEN `#choice-dialog-cancel` shows a focus indicator

### Requirement: SITE-5 Location
Positions MUST come from the browser's geolocation.

#### Scenario: A tap asks the browser for a position and shows the position it gives
@web
- GIVEN the app is launched showing Interlaken at map zoom 12
- THEN the app is not receiving position updates
- WHEN the user taps `#location-button`
- THEN the location permission dialog is shown
- WHEN the user allows precise access in the location permission dialog
- THEN the app is receiving position updates
- AND the location button is waiting
- WHEN the device reports the position 46.6900° N, 7.8700° E with an accuracy of 20 m
- THEN the position dot is fresh at 46.6900° N, 7.8700° E
- AND the accuracy circle has a radius of 20 m
- AND the location button is ready

### Requirement: SITE-5 Location – remembered refusal
A refusal that the browser remembers MUST count as refused for good.

#### Scenario: A refusal remembered from an earlier visit shows the notice without asking
@web
- GIVEN the app's location access is refused for good
- AND the app is launched
- WHEN the user taps `#location-button`
- THEN the location permission dialog is not shown
- AND `#location-notice` shows `Location access is off for Sunshine.`

#### Scenario: A refusal that the browser remembers is not asked again at the next tap
@web
- GIVEN the app is launched
- WHEN the user taps `#location-button`
- AND the user refuses for good in the location permission dialog
- AND the user taps `#location-button`
- THEN the location permission dialog is not shown
- AND `#location-notice` shows `Location access is off for Sunshine.`

### Requirement: SITE-5 Location – no approximate notice and no Settings action
The website MUST show no approximate notice and no `Settings` action.

#### Scenario: Approximate access shows no approximate notice on the website
@web
- GIVEN the app's location access is approximate
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- THEN the location button is waiting
- AND `#location-notice` is not shown
- WHEN the device reports the position 46.6900° N, 7.8700° E with an accuracy of 3 km
- AND the user taps `#location-button`
- THEN the map centre is 46.6900° N, 7.8700° E
- AND `#location-notice` is not shown

#### Scenario: The notice of refused access has no Settings action on the website
@web
- GIVEN the app's location access is refused for good
- AND the app is launched
- WHEN the user taps `#location-button`
- THEN `#location-notice` shows `Location access is off for Sunshine.`
- AND `#location-notice-action` is not shown

#### Scenario: The notice of switched-off location has no Settings action on the website
@web
- GIVEN location is switched off on the device
- AND the app's location access is precise
- AND the app is launched
- WHEN the user taps `#location-button`
- THEN `#location-notice` shows `Location is switched off.`
- AND `#location-notice-action` is not shown

### Requirement: SITE-5 Location – access granted in an earlier visit
Where the browser reports access granted in an earlier visit, positions MUST start when the map shows, without a tap.

#### Scenario: Positions start at the launch where access was granted in an earlier visit
@web
- GIVEN the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- THEN the app is receiving position updates
- AND the location permission dialog is not shown
- AND the location button is idle
- WHEN the device reports the position 46.6900° N, 7.8700° E
- THEN the position dot is fresh at 46.6900° N, 7.8700° E
- AND the location button is ready

#### Scenario: Without access from an earlier visit a launch asks for nothing and starts no positions
@web
- GIVEN the app is launched showing Interlaken at map zoom 12
- THEN the app is not receiving position updates
- AND the location permission dialog is not shown
- AND `#position-dot` is not shown

### Requirement: SITE-6 Text size
The text size MUST be the browser's font size and zoom; the layout holds up to 200 %.

#### Scenario: The map screen holds at a browser font size of 200 % on a phone
@web
- GIVEN the text size is 200 %
- AND the app is launched showing Interlaken at map zoom 12
- THEN the text of `#sunshine-headline` is set in `Atkinson Hyperlegible Next` at least 24 pt
- AND no text on the screen is truncated or cut off
- AND `#coordinates-label` is fully visible
- AND `#overlay-toggle` is fully visible
- AND `#sun-panel` is shown
- AND every floating element lies inside the safe area, at least 0 pt from its edges
- AND the floating elements are at least 0 pt apart and do not overlap
- AND no floating element lies within 0 pt of the crosshair's box

#### Scenario: The map screen holds at a browser font size of 200 % on a desktop
@web
- GIVEN the window is 1440 × 900 pt
- AND the text size is 200 %
- AND the app is launched showing Interlaken at map zoom 12
- THEN the wide layout is shown
- AND the text of `#sunshine-headline` is set in `Atkinson Hyperlegible Next` at least 24 pt
- AND no text on the screen is truncated or cut off
- AND every floating element lies inside the safe area, at least 0 pt from its edges
- AND the floating elements are at least 0 pt apart and do not overlap
- AND no floating element lies within 0 pt of the crosshair's box

#### Scenario: The pages hold at a browser font size of 200 %
@web
- GIVEN the text size is 200 %
- AND the app is launched
- WHEN the user taps `#settings-button`
- THEN the text of `#settings-title` is set in `Atkinson Hyperlegible Next` at least 24 pt
- AND no text on the screen is truncated or cut off
- WHEN the user scrolls `#settings-page` until `#about-version` is in view
- THEN `#about-version` is fully visible
- AND no text on the screen is truncated or cut off
- WHEN the user taps `#settings-back`
- AND the user taps `#coordinates-label`
- THEN no text on the screen is truncated or cut off

#### Scenario: The layout holds at a browser zoom of 200 % on a desktop
@web
- GIVEN the window is 720 × 450 pt
- AND the display has 2 pixels per pt
- AND the app is launched showing Interlaken at map zoom 12
- THEN the wide layout is shown
- AND no text on the screen is truncated or cut off
- AND `#coordinates-label` is fully visible
- AND `#overlay-toggle` is fully visible
- AND `#sun-panel` is shown
- AND every floating element lies inside the safe area, at least 0 pt from its edges
- AND the floating elements are at least 0 pt apart and do not overlap
- AND no floating element lies within 0 pt of the crosshair's box
