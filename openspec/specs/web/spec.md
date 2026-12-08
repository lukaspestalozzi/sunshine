# web Specification

## Purpose

What differs on the website: browsers, distribution, online-only use, own resources, workers, history, storage, pointer and keyboard, location, links, budgets and request limits (spec/SPEC.md section 8).

## Requirements

### Requirement: WEB-1 Supported browsers
The website MUST work in the latest two major versions of Chrome, Edge, Firefox and Safari, on desktop computers and on phones and tablets. Safari on iOS and iPadOS follows the system's version, so there the latest two major system versions SHALL count.

#### Scenario: Manual check: the website works in the desktop browsers
- **PLATFORMS** @web
- **GIVEN** the website published on its static host, and a desktop computer with the latest two major versions each of Chrome, Edge, Firefox and Safari
- **WHEN** in each browser the person loads the page, pans and zooms the map with the mouse, selects `Sun & shade` and waits for the overlay, opens Settings and About, searches `eiger` and chooses the Eiger
- **THEN** in every browser each step works without an error in the console, the overlay and the headline appear, and the map shows the Eiger after the choice

#### Scenario: Manual check: the website works on phones and tablets
- **PLATFORMS** @web
- **GIVEN** the website published on its static host, an Android phone with the latest two major versions of Chrome, Edge and Firefox, and an iPhone and an iPad with Safari on each of the latest two major iOS and iPadOS versions
- **WHEN** on each device and browser the person loads the page, pans, pinches and double-taps the map, drags the time tape, selects `Sun & shade`, taps the location button and allows location, and rotates the device
- **THEN** every step works, the position dot appears, and the layout follows each rotation

### Requirement: WEB-2 Distribution: static files over HTTPS
The website MUST consist of static files that any static web host can serve: it has no server of its own, and every computation runs in the browser. It MUST be served over HTTPS, as browsers offer geolocation and the screen wake lock only to secure pages. The About section's version line SHALL show the website's version name (ABOUT-2).

#### Scenario: The version name appears in the About section
- **PLATFORMS** @web
- **GIVEN** the app's version name is "0.1.0"
- **AND** the app is launched
- **WHEN** the user taps "settings-button"
- **THEN** the text of "about-version" is "Sunshine 0.1.0"

#### Scenario: A session needs no server of the website's own beyond its files
- **PLATFORMS** @web
- **GIVEN** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **WHEN** the user taps "overlay-option-sun-shade"
- **AND** the app settles
- **AND** the user taps "coordinates-label"
- **AND** the user types "eiger" into "search-field"
- **AND** the app settles
- **THEN** every request went to a server of NET-3
- **AND** the request "https://photon.komoot.io/api/?q=eiger&lat=46.7&lon=7.9&limit=10" was sent

#### Scenario: Manual check: the published files run from a plain static host over HTTPS
- **PLATFORMS** @web
- **GIVEN** the website's build output copied unchanged to a plain static web host that serves files only, over HTTPS
- **WHEN** the person opens the site's address with `https://`, taps the location button and allows location, and switches `Keep screen on` on
- **THEN** the page loads and works without any server-side code, the position dot appears, and the browser shows the page as secure

### Requirement: WEB-2 Distribution: no indexing
The website is for the product owner's personal use and is not announced or listed anywhere. It MUST ask search engines not to index it: every page MUST carry the robots directive `noindex, nofollow`, and the site's root MUST serve a `robots.txt` that disallows all crawlers: `User-agent: *` followed by `Disallow: /`.

#### Scenario: Manual check: the robots directive and robots.txt
- **PLATFORMS** @web
- **GIVEN** the website published on its static host
- **WHEN** the person views the source of the page and opens `/robots.txt` at the site's root
- **THEN** the page's `head` holds `<meta name="robots" content="noindex, nofollow">`, and `robots.txt` reads `User-agent: *` on its first line and `Disallow: /` on the next

### Requirement: WEB-3 Online only
The website MUST NOT offer the Settings page's `Offline maps` entry, the Offline page or region downloads (3.8); its Settings page begins with the `Display` section. Its Storage section MUST NOT show `Browsed tiles limit`, its note, `Clear browsed tiles` or its status line, and starts with `Reuse searches for`. Without network an elevation tile not cached SHALL be unavailable, its results unknown.

#### Scenario: The Settings page has no offline entries
- **PLATFORMS** @web
- **GIVEN** the app is launched
- **WHEN** the user taps "settings-button"
- **THEN** "settings-offline-maps" is not shown
- **AND** "settings-section-display" is shown
- **AND** "setting-browsed-limit" is not shown
- **AND** "setting-browsed-limit-note" is not shown
- **AND** "clear-browsed-button" is not shown
- **AND** "clear-browsed-message" is not shown
- **AND** "setting-reuse-searches" is shown

#### Scenario: Without network and cache the altitude and the sunshine are unknown
- **PLATFORMS** @web
- **GIVEN** the device is offline
- **AND** the stored setting "Details" is "expanded"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the text of "details-altitude" is "Altitude unknown"
- **AND** the text of "sunshine-headline" is "Sunshine unknown"
- **AND** the text of "offline-notice" is "You are offline. Map tiles may be missing."

### Requirement: WEB-6 Own resources
The website MUST serve its icons and fonts (UI-36, UI-37), scripts and styles from its own origin, never from a font, icon or script service or a content delivery network (NET-3).

#### Scenario: Fonts, icons and scripts come from the website's own origin
- **PLATFORMS** @web
- **GIVEN** the app is launched
- **WHEN** the user taps "settings-button"
- **AND** the user goes back
- **AND** the app settles
- **THEN** every request went to a server of NET-3
- **AND** no request was sent to "fonts.googleapis.com"
- **AND** no request was sent to "fonts.gstatic.com"

#### Scenario: Manual check: the network panel shows only the website's own files
- **PLATFORMS** @web
- **GIVEN** the published website opened in a current Chromium-based browser with the developer tools' network panel open and the cache disabled
- **WHEN** the person reloads the page and opens Settings
- **THEN** every font, icon, script and style sheet is loaded from the website's own origin, and no request goes to a font, icon or script service or a content delivery network

### Requirement: WEB-7 Elevation tiles in the browser
The website MUST read Mapterhorn's tiles across origins (the server allows any origin, Appendix A) and decode them as ELEV-2 specifies: no colour-space conversion, no premultiplied alpha, no resampling.

#### Scenario: Pixels with half-metre values give the altitude at Kleine Scheidegg
- **PLATFORMS** @web
- **GIVEN** the elevation tiles of the set "T-ELE" are served
- **AND** the horizon of every location is a complete 0.0° at every azimuth
- **AND** the stored setting "Details" is "expanded"
- **AND** the stored last view is 46.5853, 7.9610 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the text of "details-altitude" is "Altitude 2061 m"

#### Scenario: The Jungfrau's pixels give its altitude
- **PLATFORMS** @web
- **GIVEN** the elevation tiles of the set "T-ELE" are served
- **AND** the horizon of every location is a complete 0.0° at every azimuth
- **AND** the stored setting "Details" is "expanded"
- **AND** the stored last view is 46.53679, 7.96258 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the text of "details-altitude" is "Altitude 4152 m"

### Requirement: WEB-8 Work off the page's main thread
Horizons, overlays and the agreement check MUST run off the page's main thread. "Half of the processor cores" (SHADE-12) SHALL be half the number of logical processors the browser reports. "Leaving the app" is the page becoming hidden; browsers may slow a hidden page, and computing MUST resume when the page is visible again.

#### Scenario: The Sun & shade day goes on after the page was hidden
- **PLATFORMS** @web
- **GIVEN** the stored setting "Shade resolution" is "Fast"
- **AND** the stored last view is 46.5935, 7.9091 at zoom 12
- **AND** the app is launched
- **AND** the user taps "overlay-option-sun-shade"
- **AND** the app settles
- **WHEN** the app goes to the background
- **AND** the app returns to the foreground
- **AND** the Sun & shade day is complete
- **THEN** the text of "tape-progress" is "100 %"

#### Scenario: Manual check: computations run in workers on half of the logical processors
- **PLATFORMS** @web
- **GIVEN** the web reference laptop, whose browser reports 8 logical processors, with the website at Lauterbrunnen at map zoom 12.0 and the debug switch `Agreement check` on, in a current Chromium-based browser with the performance panel recording
- **WHEN** the person selects `Sun & shade`, waits until the overlay of the selected time is shown, and records 10 s of the background day and the agreement check
- **THEN** the horizon, the overlay and the agreement check run in worker threads, the main thread shows no long task of these computations, and at most 4 workers compute the day at the same time

### Requirement: WEB-9 Launches, reloads and history
Every page load MUST be a launch (UI-8). Pages have no addresses of their own: a reload, or a new tab opened while a page is shown, SHALL start at the map screen. "Going to the background" (MAP-6) is the page becoming hidden or being closed. Opening the Settings, Custom resolution or Search page MUST add an entry to the browser's history, so that the browser's back button acts as the platform back (UI-2).

#### Scenario: Reloading on the Settings page shows the map screen
- **PLATFORMS** @web
- **GIVEN** the app is launched
- **AND** the user taps "settings-button"
- **WHEN** the page is reloaded
- **THEN** "map-screen" is shown
- **AND** "settings-page" is not shown

#### Scenario: A reload is a launch with the current time and the overlay off
- **PLATFORMS** @web
- **GIVEN** the app is launched
- **AND** the user taps "overlay-option-sun-shade"
- **AND** the clock advances by 120 s
- **WHEN** the page is reloaded
- **THEN** the text of "selected-time" is "12:02"
- **AND** "overlay-option-off" is selected

#### Scenario: A hidden page stores the last view
- **PLATFORMS** @web
- **GIVEN** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the user drags the map by 100 pt right and 0 pt down
- **WHEN** the app goes to the background
- **THEN** the last view is stored as 46.6863, 7.8460 at zoom 12

#### Scenario: The browser's back button leaves the Settings, Custom resolution and Search pages
- **PLATFORMS** @web
- **GIVEN** the stored setting "Shade resolution" is "Custom"
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user taps "setting-custom-resolution"
- **WHEN** the user goes back
- **THEN** "settings-page" is shown
- **WHEN** the user goes back
- **THEN** "map-screen" is shown
- **WHEN** the user taps "coordinates-label"
- **AND** the user goes back
- **THEN** "map-screen" is shown
- **AND** "search-page" is not shown

#### Scenario: Manual check: the address stays the same on every page
- **PLATFORMS** @web
- **GIVEN** the published website open on the map screen in a current Chromium-based browser
- **WHEN** the person notes the address in the address bar, opens the Settings page, reloads the page, and then opens a new tab with the noted address while the Search page is shown in the first tab
- **THEN** after the reload the map screen is shown and the address bar holds the noted address, and the new tab starts at the map screen

### Requirement: WEB-10 Browser storage
Saved places and saved answers (SRCH-20) MUST be kept in the browser's persistent storage for the site, like the settings (SET-17). Clearing the site's data SHALL be a fresh install. When the browser refuses storage, the search MUST work without saved places and without reusing saved answers, and `Clear saved places` still shows `Saved places cleared` (SRCH-29).

#### Scenario: A saved place survives a reload
- **PLATFORMS** @web
- **GIVEN** Photon's answer for "eiger" holds the result "name=Eiger; osm_type=N; osm_id=31664302; osm_key=natural; osm_value=peak; city=Grindelwald; state=Bern/Berne; countrycode=CH; lat=46.57763; lon=8.00547"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **AND** the user types "eiger" into "search-field"
- **AND** the app settles
- **WHEN** the page is reloaded
- **AND** the device is offline
- **AND** the user taps "coordinates-label"
- **AND** the user types "eig" into "search-field"
- **THEN** the text of "search-result-1-title" is "Eiger"
- **AND** the saved place "N31664302" is stored

#### Scenario: Clearing the site's data removes the saved places
- **PLATFORMS** @web
- **GIVEN** Photon's answer for "eiger" holds the result "name=Eiger; osm_type=N; osm_id=31664302; osm_key=natural; osm_value=peak; city=Grindelwald; state=Bern/Berne; countrycode=CH; lat=46.57763; lon=8.00547"
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **AND** the user types "eiger" into "search-field"
- **AND** the app settles
- **AND** the user closes the app
- **WHEN** the app is freshly installed
- **AND** the device is offline
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **AND** the user types "eig" into "search-field"
- **THEN** "search-result-1" is not shown
- **AND** the text of "search-none-found" is "No places found"
- **AND** 0 saved places are stored

#### Scenario: When the browser refuses storage the search works without reusing answers
- **PLATFORMS** @web
- **GIVEN** the browser refuses storage for the site
- **AND** Photon's answer for "eiger" holds the result "name=Eiger; osm_type=N; osm_id=31664302; osm_key=natural; osm_value=peak; city=Grindelwald; state=Bern/Berne; countrycode=CH; lat=46.57763; lon=8.00547"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **AND** the user types "eiger" into "search-field"
- **AND** the app settles
- **AND** the text of "search-result-1-title" is "Eiger"
- **AND** the user goes back
- **WHEN** the user taps "coordinates-label"
- **AND** the user types "eiger" into "search-field"
- **AND** the app settles
- **THEN** the request "https://photon.komoot.io/api/?q=eiger&lat=46.7&lon=7.9&limit=10" was sent 2 times
- **AND** the text of "search-result-1-title" is "Eiger"
- **WHEN** the user goes back
- **AND** the user taps "settings-button"
- **AND** the user taps "clear-saved-button"
- **THEN** the text of "clear-saved-message" is "Saved places cleared"

### Requirement: WEB-11 Pointer and keyboard: mouse
With a mouse, dragging MUST pan the map, the wheel (forward: in) and a double click zoom it, and a single click centres it like a tap (MAP-1, MAP-8); the tape SHALL be dragged and flung with touch and mouse alike (TIME-10).

#### Scenario: Dragging with the mouse pans the map
- **PLATFORMS** @web
- **GIVEN** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **WHEN** the user drags the map with the mouse by 100 pt right and 0 pt down
- **THEN** the map centre is 46.6863, 7.8460 within 0.0001°

#### Scenario: A double click zooms in by one level about the clicked point
- **PLATFORMS** @web
- **GIVEN** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **WHEN** the user double-clicks the map at 100 pt right and 0 pt down from the crosshair
- **AND** the app settles
- **THEN** the map zoom is 13 within 0.01
- **AND** the map centre is 46.6863, 7.8718 within 0.0001°

#### Scenario: A single click centres the map on the clicked point
- **PLATFORMS** @web
- **GIVEN** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **WHEN** the user clicks the map at 100 pt right and 0 pt down from the crosshair
- **AND** the app settles
- **THEN** the map centre is 46.6863, 7.8804 within 0.0001°
- **AND** the map zoom is 12 within 0.01

#### Scenario: The wheel forward zooms in and backward zooms out
- **PLATFORMS** @web
- **GIVEN** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **WHEN** the user turns the mouse wheel forward over the map
- **AND** the app settles
- **THEN** the map zoom is 13 within 0.99
- **WHEN** the map is centred on 46.6863, 7.8632 at zoom 12
- **AND** the user turns the mouse wheel backward over the map
- **AND** the app settles
- **THEN** the map zoom is 11 within 0.99

#### Scenario: Manual check: the tape is dragged and flung with the mouse
- **PLATFORMS** @web
- **GIVEN** the website on the web reference laptop with a mouse, showing 12:00 on the time tape
- **WHEN** the person drags the tape with the mouse 70 px to the left, then drags it quickly to the right and releases while moving
- **THEN** the drag selects 13:00, and the fling keeps the tape moving after the release, slows down and stops with the needle on a step

### Requirement: WEB-11 Pointer and keyboard: keyboard
Every control MUST be reachable with the Tab key, including the links of the attribution card and of the About section. On the focused tape Left and Right MUST act as `Earlier` and `Later`. Escape MUST close an open dialog, as `Cancel` does, or else the open page. On the focused map the arrow keys MUST pan it by 25 % of its width or height, and `+` (also `=`) and `-` zoom by one level about its centre. The focused element MUST show the focus ring of UI-38.

#### Scenario: Arrow keys on the focused tape act as Earlier and Later
- **PLATFORMS** @web
- **GIVEN** the app is launched
- **AND** the user taps "time-tape"
- **AND** "time-tape" has the keyboard focus
- **WHEN** the user presses the key "ArrowRight"
- **THEN** the text of "selected-time" is "12:05"
- **WHEN** the user presses the key "ArrowLeft"
- **AND** the user presses the key "ArrowLeft"
- **THEN** the text of "selected-time" is "11:55"

#### Scenario: Escape closes the date dialog as Cancel does
- **PLATFORMS** @web
- **GIVEN** the app is launched
- **AND** the user taps "date-button"
- **AND** the user picks the date "2025-12-25" in the date dialog
- **WHEN** the user presses the key "Escape"
- **THEN** "date-dialog" is not shown
- **AND** the text of "date-button" is "Sunday 21 Dec"

#### Scenario: Escape closes the open page
- **PLATFORMS** @web
- **GIVEN** the app is launched
- **AND** the user taps "settings-button"
- **WHEN** the user presses the key "Escape"
- **THEN** "map-screen" is shown
- **AND** "settings-page" is not shown

#### Scenario: Arrow keys pan the focused map by 25 % and plus and minus zoom it
- **PLATFORMS** @web
- **GIVEN** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the user clicks the map at 0 pt right and 0 pt down from the crosshair
- **AND** "map" has the keyboard focus
- **WHEN** the user presses the key "ArrowRight"
- **AND** the app settles
- **THEN** the map centre is 46.6863, 7.8804 within 0.0001°
- **WHEN** the user presses the key "+"
- **AND** the app settles
- **THEN** the map zoom is 13 within 0.01
- **AND** the map centre is 46.6863, 7.8804 within 0.0001°
- **WHEN** the user presses the key "-"
- **AND** the app settles
- **THEN** the map zoom is 12 within 0.01
- **WHEN** the user presses the key "="
- **AND** the app settles
- **THEN** the map zoom is 13 within 0.01

#### Scenario: The keys zoom the focused map no further than its limit
- **PLATFORMS** @web
- **GIVEN** the stored last view is 46.6863, 7.8632 at zoom 17
- **AND** the app is launched
- **AND** the user clicks the map at 0 pt right and 0 pt down from the crosshair
- **WHEN** the user presses the key "+"
- **AND** the app settles
- **THEN** the map zoom is 17 within 0.01

#### Scenario: Manual check: every control is reachable with Tab and shows the focus ring
- **PLATFORMS** @web
- **GIVEN** the website on the web reference laptop in a current Chromium-based browser and in Safari (with "Press Tab to highlight each item on a webpage" on), with `Sun & shade` selected and the attribution card expanded
- **WHEN** the person presses Tab repeatedly on the map screen, then on the Settings page down to the About section, and on the Search page with results shown
- **THEN** the focus reaches the search pill, the Settings button, both toggle segments, the attribution card's links `OpenStreetMap`, `OpenTopoMap`, `CC-BY-SA` and `Mapterhorn`, the date and time chips, `Now`, the tape, the details toggle, the location button and the map, every Settings entry and every About line with a link, and every result; each focused element shows the focus ring of UI-38

### Requirement: WEB-13 Location: browser prompt and notices
Positions MUST come from the browser's geolocation. The dialog of LOC-4 is the browser's own permission prompt, shown when the page first asks for a position. A refusal the browser remembers SHALL count as refused for good (LOC-5). The website shows no approximate notice (LOC-9). The location notices have no `Settings` button: a refused access shows `Location access is off for Sunshine.` alone, an unavailable position `Location is switched off.` alone (LOC-10).

#### Scenario: The browser's prompt is shown at the first tap, not at launch
- **PLATFORMS** @web
- **GIVEN** the location dialog will be answered with "precise"
- **AND** the app is launched
- **AND** the location dialog was not shown
- **WHEN** the user taps "location-button"
- **THEN** the location dialog was shown

#### Scenario: A remembered refusal shows the notice without a Settings button
- **PLATFORMS** @web
- **GIVEN** location access is "refused for good"
- **AND** the app is launched
- **WHEN** the user taps "location-button"
- **THEN** the text of "location-notice" is "Location access is off for Sunshine."
- **AND** "location-notice-action" is not shown
- **AND** the location dialog was not shown

#### Scenario: An unavailable position shows the switched-off notice without a Settings button
- **PLATFORMS** @web
- **GIVEN** location access is "precise"
- **AND** location is switched off on the device
- **AND** the app is launched
- **WHEN** the user taps "location-button"
- **THEN** the text of "location-notice" is "Location is switched off."
- **AND** "location-notice-action" is not shown

#### Scenario: Approximate access shows no approximate notice
- **PLATFORMS** @web
- **GIVEN** location access is "approximate"
- **AND** the app is launched
- **AND** the device reports the position 46.6863, 7.8632 with an accuracy of 1500 m
- **WHEN** the user taps "location-button"
- **THEN** "location-notice" is not shown
- **AND** the map centre is 46.6863, 7.8632 within 0.0001°

### Requirement: WEB-13 Location: updates and the dot
Where the browser reports, without asking, that access was granted in an earlier visit, the page SHOULD start position updates when the map is shown. "Visible" (LOC-15) SHALL be the page being visible: updates MUST stop while the tab is hidden, the browser is minimised or the screen is off. Where the browser gives no last known position, no grey dot is drawn before the first position (LOC-12).

#### Scenario: Position updates stop while the page is hidden
- **PLATFORMS** @web
- **GIVEN** location access is "precise"
- **AND** the app is launched
- **AND** the user taps "location-button"
- **AND** the app receives position updates
- **WHEN** the app goes to the background
- **THEN** the app receives no position updates
- **WHEN** the app returns to the foreground
- **THEN** the app receives position updates

#### Scenario: No grey dot before the first position
- **PLATFORMS** @web
- **GIVEN** location access is "precise"
- **AND** the device's last known position is 46.6863, 7.8632 with an accuracy of 20 m
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** "position-dot" is not shown

#### Scenario: Manual check: updates start at once after access granted in an earlier visit
- **PLATFORMS** @web
- **GIVEN** a current Chromium-based browser in which the website's location access was allowed in an earlier visit
- **WHEN** the person loads the page outdoors or with a position simulated in the developer tools' sensors panel, without tapping the location button
- **THEN** the position dot appears without a prompt and without a tap

### Requirement: WEB-14 Place search
Search requests MUST go from the browser directly to Photon. On phones the keyboard SHALL open where the browser allows focusing the search field from the tap that opened the page (SRCH-4).

#### Scenario: The browser sends the search request to Photon itself
- **PLATFORMS** @web
- **GIVEN** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **WHEN** the user taps "coordinates-label"
- **AND** the user types "eiger" into "search-field"
- **AND** the app settles
- **THEN** the request "https://photon.komoot.io/api/?q=eiger&lat=46.7&lon=7.9&limit=10" was sent
- **AND** "search-field" has the keyboard focus

#### Scenario: Manual check: the keyboard opens on phones where the browser allows it
- **PLATFORMS** @web
- **GIVEN** the website on the Android reference phone in Chrome and on an iPhone in Safari
- **WHEN** the person taps the search pill
- **THEN** in Chrome on Android the search field is focused and the on-screen keyboard opens with the tap; where a browser does not open it, the field is focused and one tap on it opens the keyboard

### Requirement: WEB-16 Links and attributions
Links (ABOUT-1, ABOUT-2, SRCH-3) MUST open in a new browser tab; the website's own tab SHALL stay as it is.

#### Scenario: The licence line opens in a new tab
- **PLATFORMS** @web
- **GIVEN** the app is launched
- **AND** the user taps "settings-button"
- **WHEN** the user taps "about-licence"
- **THEN** the link "https://www.apache.org/licenses/LICENSE-2.0" was opened outside the app
- **AND** "settings-page" is shown

#### Scenario: The search attribution line in About opens in a new tab
- **PLATFORMS** @web
- **GIVEN** the app is launched
- **AND** the user taps "settings-button"
- **WHEN** the user taps "about-search-attribution"
- **THEN** the link "https://photon.komoot.io/" was opened outside the app
- **AND** "settings-page" is shown

### Requirement: WEB-19 Screen and windows
The platform's text size setting (UI-47) SHALL be the browser's font size and zoom (default: 16 px at 100 %). On devices with a notch the safe area (UI-10) MUST follow the viewport's safe-area insets.

#### Scenario: The browser's default font size scales the texts
- **PLATFORMS** @web
- **GIVEN** the text size is 200 %
- **WHEN** the app is launched
- **THEN** the text of "sunshine-headline" is set in "Atkinson Hyperlegible Next" at 38 pt with weight 600

#### Scenario: At 16 px the headline has its default size
- **PLATFORMS** @web
- **GIVEN** the text size is 100 %
- **WHEN** the app is launched
- **THEN** the text of "sunshine-headline" is set in "Atkinson Hyperlegible Next" at 19 pt with weight 600

#### Scenario: The safe-area insets of a notched phone move row 1 down
- **PLATFORMS** @web
- **GIVEN** the window is 390 × 844 pt with the insets top 47, bottom 34, left 0 and right 0
- **WHEN** the app is launched
- **THEN** "settings-button" spans y 55 to 103 pt within 0.5 pt
- **AND** "settings-button" lies inside the safe area
- **AND** "location-button" lies inside the safe area

#### Scenario: Manual check: browser zoom enlarges the texts
- **PLATFORMS** @web
- **GIVEN** the website on the web reference laptop in a current Chromium-based browser
- **WHEN** the person sets the browser's zoom to 200 % and opens the map screen, the Settings page and the Search page
- **THEN** every text is twice as large as at 100 %, nothing is cut off or overlaps, and content that does not fit scrolls

### Requirement: WEB-20 Debug box
In the `Tiles` lines (DEBUG-5), tiles that the browser's cache answered without the page being able to tell MUST count as `network`; a source that does not exist on the web SHALL count 0, and the line formats stay unchanged.

#### Scenario: The disk source counts 0 on the web
- **PLATFORMS** @web
- **GIVEN** the elevation tiles of the set "T-INT" are served
- **AND** the stored setting "Tiles" is "on"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the app settles
- **THEN** the text of "debug-box" contains ", 0 disk,"
- **WHEN** the page is reloaded
- **AND** the app settles
- **THEN** the text of "debug-box" contains ", 0 disk,"
- **AND** the text of "debug-box" contains "Memory "

### Requirement: WEB-21 Budgets
The budgets of section 5 SHALL apply to the website on its reference devices (PERF-1): the responsiveness budgets of PERF-2 on the Android reference phone's browser; every other budget on the web reference laptop, in a current Chromium-based browser and in Safari; in addition, the time budgets of PERF-5 to PERF-11 on the Android reference phone's browser at twice their value, ratios and data volumes unchanged.

#### Scenario: Manual check: the Normal overlay at zoom 12 on the laptop and in the phone's browser
- **PLATFORMS** @web
- **GIVEN** the website at Lauterbrunnen (search `46.5935, 7.9091`), map zoom 12.0, `Normal`, `Sun & shade` selected with its tiles held and the debug switch `Timings` on, on the web reference laptop in a current Chromium-based browser and in Safari, and in the Android reference phone's browser
- **WHEN** in each browser the person selects the next day in the date dialog three times, so that each time the overlay of the same time on a new date is computed for the whole visible area with its tiles held, waiting each time for the overlay
- **THEN** the median `Grid` duration is at most 500 ms on the laptop, in both browsers, and at most 1 s in the Android reference phone's browser

#### Scenario: Manual check: the responsiveness budgets on the phone's browser and a ratio unchanged
- **PLATFORMS** @web
- **GIVEN** the Android reference phone's browser with the website at Lauterbrunnen, map zoom 12.0, `Sun & shade` selected with its day being computed, and the debug switches `Timings` and `Day state` on
- **WHEN** the person pans the map and drags the time tape for 5 s each while a performance trace records, then pans by half a screen and lets the new day complete, and compares it with a fresh day at the panned position
- **THEN** no interval between two frames exceeds 100 ms, and the day after the pan takes at most 70 % of the fresh day, the same ratio as on the other devices

### Requirement: WEB-22 Request limits of the website: limits
On top of NET-5, the website MUST limit the requests it starts to each server, per page: `tile.opentopomap.org` at most 150 in any 10 s and 3000 in any 60 min; `tiles.mapterhorn.com` at most 150 in any 10 s and 2000 in any 60 min; `photon.komoot.io` at most 10 in any 10 s, at most 1 in any 1 s and 120 in any 60 min. A request counts when the page starts it, whether the server or the browser's cache answers it.

#### Scenario: Many map tiles in a short time are started at most 150 in any 10 s
- **PLATFORMS** @web
- **GIVEN** the window is 1600 × 1000 pt
- **AND** the horizon of every location is a complete 0.0° at every azimuth
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the app settles
- **WHEN** the user drags the map by -800 pt right and 0 pt down
- **AND** the app settles
- **AND** the user drags the map by -800 pt right and 0 pt down
- **AND** the app settles
- **AND** the user drags the map by -800 pt right and 0 pt down
- **AND** the app settles
- **AND** the user drags the map by -800 pt right and 0 pt down
- **AND** the app settles
- **AND** the user drags the map by -800 pt right and 0 pt down
- **AND** the app settles
- **AND** the user drags the map by -800 pt right and 0 pt down
- **AND** the app settles
- **AND** the user drags the map by -800 pt right and 0 pt down
- **AND** the app settles
- **AND** the user drags the map by -800 pt right and 0 pt down
- **AND** the app settles
- **THEN** "slowed-notice" is shown within 10 s
- **AND** the text of "slowed-notice" is "Loading slowed to spare the free map servers."
- **AND** "slowed-notice" disappears within 30 s
- **AND** at most 150 requests to "tile.opentopomap.org" were started in any 10 s

#### Scenario: Elevation tiles of a cold horizon are started at most 150 in any 10 s
- **PLATFORMS** @web
- **GIVEN** every elevation tile is served as a flat tile at 500.0 m
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **AND** the clock advances by 30 s
- **AND** the app settles
- **THEN** at most 150 requests to "tiles.mapterhorn.com" were started in any 10 s

#### Scenario: Searches typed quickly start at most 1 Photon request in any 1 s and 10 in any 10 s
- **PLATFORMS** @web
- **GIVEN** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user sets the text of "search-field" to "aaa"
- **AND** the clock advances by 0.4 s
- **AND** the user sets the text of "search-field" to "bbb"
- **AND** the clock advances by 0.4 s
- **AND** the user sets the text of "search-field" to "ccc"
- **AND** the clock advances by 0.4 s
- **AND** the user sets the text of "search-field" to "ddd"
- **AND** the clock advances by 0.4 s
- **AND** the user sets the text of "search-field" to "eee"
- **AND** the clock advances by 0.4 s
- **AND** the user sets the text of "search-field" to "fff"
- **AND** the clock advances by 0.4 s
- **AND** the user sets the text of "search-field" to "ggg"
- **AND** the clock advances by 0.4 s
- **AND** the user sets the text of "search-field" to "hhh"
- **AND** the clock advances by 0.4 s
- **AND** the user sets the text of "search-field" to "iii"
- **AND** the clock advances by 0.4 s
- **AND** the user sets the text of "search-field" to "jjj"
- **AND** the clock advances by 0.4 s
- **AND** the user sets the text of "search-field" to "kkk"
- **AND** the clock advances by 0.4 s
- **AND** the user sets the text of "search-field" to "lll"
- **AND** the clock advances by 3 s
- **THEN** at most 1 requests to "photon.komoot.io" were started in any 1 s
- **AND** at most 10 requests to "photon.komoot.io" were started in any 10 s
- **AND** the request "https://photon.komoot.io/api/?q=lll&lat=46.8&lon=8.2&limit=10" was sent

### Requirement: WEB-22 Request limits of the website: waiting requests
A request over a limit MUST wait until the window allows it; it is not dropped and does not count as failed (NET-9). A waiting request that is no longer needed MUST be dropped without being sent. While a limit has held a needed request back for more than 2 s, the map screen MUST show the slowed notice of MAP-12, until no needed request has been held back for more than 2 s. On the search page, `Searching…` SHALL stay shown while a search request waits (SRCH-6).

#### Scenario: A search request held by the 1-second limit is sent 1 s after the previous one
- **PLATFORMS** @web
- **GIVEN** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **AND** the recorded requests are cleared
- **WHEN** the user types "eig"
- **AND** the clock advances by 0.35 s
- **THEN** the request "https://photon.komoot.io/api/?q=eig&lat=46.7&lon=7.9&limit=10" was sent
- **WHEN** the clock advances by 0.25 s
- **AND** the user types "e"
- **AND** the clock advances by 0.35 s
- **THEN** the text of "search-notice" is "Searching…"
- **AND** the request "https://photon.komoot.io/api/?q=eige&lat=46.7&lon=7.9&limit=10" was not sent
- **WHEN** the clock advances by 0.45 s
- **THEN** the request "https://photon.komoot.io/api/?q=eige&lat=46.7&lon=7.9&limit=10" was sent 1.0 s after the request "https://photon.komoot.io/api/?q=eig&lat=46.7&lon=7.9&limit=10" within 0.05 s
- **AND** no request was sent to "photon.komoot.io" from 0.4 s to 1.2 s

#### Scenario: A waiting search request whose text changed is dropped unsent
- **PLATFORMS** @web
- **GIVEN** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **AND** the recorded requests are cleared
- **WHEN** the user types "eig"
- **AND** the clock advances by 0.6 s
- **AND** the user types "e"
- **AND** the clock advances by 0.4 s
- **AND** the user types "r"
- **AND** the clock advances by 1.5 s
- **THEN** the request "https://photon.komoot.io/api/?q=eige&lat=46.7&lon=7.9&limit=10" was not sent
- **AND** the request "https://photon.komoot.io/api/?q=eiger&lat=46.7&lon=7.9&limit=10" was sent
- **AND** the request "https://photon.komoot.io/api/?q=eiger&lat=46.7&lon=7.9&limit=10" was sent 1.0 s after the request "https://photon.komoot.io/api/?q=eig&lat=46.7&lon=7.9&limit=10" within 0.05 s

#### Scenario: Manual check: the slowed notice on a fast browsing session
- **PLATFORMS** @web
- **GIVEN** the website on the web reference laptop in a current Chromium-based browser, maximised on a large screen, with the developer tools' network panel open and the cache disabled
- **WHEN** the person zooms in and out and pans quickly across the Alps for 10 s, then stops
- **THEN** the network panel shows at most 150 requests to `tile.opentopomap.org` in any 10 s; while requests are held back for more than 2 s the map screen shows `Loading slowed to spare the free map servers.` below the toggle, and the notice disappears once the held tiles have loaded
