# web Specification

## Purpose

What the website does instead of or beyond the common sections, from section 8 of `spec/SPEC.md` (WEB-1 to WEB-22): supported browsers, distribution, online-only use, own resources, elevation tiles in the browser, background work, launches and history, browser storage, pointer and keyboard, location, search, links, screen, debug box, budgets and request limits.

## Requirements

### Requirement: WEB-1 Supported browsers
The website MUST work in the latest two major versions of Chrome, Edge, Firefox and Safari, on desktop computers and on phones and tablets. Safari on iOS and iPadOS follows the system's version, so there the latest two major system versions count.

#### Scenario: The website works with touch in a phone-sized window
@web
- GIVEN the app is launched showing 46.6863° N, 7.8632° E at map zoom 12
- WHEN the user drags the map 100 pt left
- THEN the map centre is 46.6863° N, 7.8804° E (±0.0002°)
- AND the compact layout is shown
- AND `#sunshine-headline` is shown

#### Scenario: The website works with a mouse in a desktop-sized window
@web
- GIVEN the window is 1280 × 800 pt
- AND the user uses a mouse and keyboard
- AND the app is launched showing 46.6863° N, 7.8632° E at map zoom 12
- WHEN the user drags the map 100 pt left
- THEN the map centre is 46.6863° N, 7.8804° E (±0.0002°)
- AND the wide layout is shown
- AND `#sunshine-headline` is shown

#### Scenario: Manual check: the website in the latest two major versions of each browser
@web
- GIVEN the published website, and the latest two major versions of Chrome, Edge and Firefox on a desktop computer, Safari on macOS, Safari on the latest two major versions of iOS and iPadOS, and Chrome on an Android phone and an Android tablet
- WHEN the product owner opens the website in each of them, pans and zooms the map, drags the time tape, selects `Sun & shade`, searches for `eiger`, taps the location button and opens the Settings page
- THEN in each of them the map, the panel, the overlay, the search results, the position dot and the Settings page are shown and respond as in the automated tests, and no error is shown

#### Scenario: The website works in Firefox
@web
- GIVEN the browser is `Firefox`
- AND the app is launched showing 46.6863° N, 7.8632° E at map zoom 12
- THEN `#sunshine-headline` shows `Sunshine <start>–<end>` where:
  | placeholder | value    |
  | start       | any time |
  | end         | any time |
- WHEN the user drags the map 100 pt left
- THEN the map centre is 46.6863° N, 7.880366° E (±0.0002°)
- WHEN the user selects the time 15:00
- THEN `#selected-time` shows `15:00`

#### Scenario: The website works in WebKit
@web
- GIVEN the browser is `WebKit`
- AND the app is launched showing 46.6863° N, 7.8632° E at map zoom 12
- THEN `#sunshine-headline` shows `Sunshine <start>–<end>` where:
  | placeholder | value    |
  | start       | any time |
  | end         | any time |
- WHEN the user drags the map 100 pt left
- THEN the map centre is 46.6863° N, 7.880366° E (±0.0002°)
- WHEN the user selects the time 15:00
- THEN `#selected-time` shows `15:00`

### Requirement: WEB-2 Distribution
The website MUST consist of static files that any static web host can serve: it has no server of its own, and every computation runs in the browser. It MUST be served over HTTPS, as browsers offer geolocation and the screen wake lock only to secure pages. The About section's version line shows the website's version name (ABOUT-2). The website is for the product owner's personal use and is not announced or listed anywhere.

#### Scenario: The About section shows the website's version name
@web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- THEN `#about-version` shows `Sunshine <version>`

#### Scenario: The website computes the panel's values in the browser
@web
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude 500 m`
- AND `#sunshine-headline` shows `Sunshine <start>–<end>` where:
  | placeholder | value    |
  | start       | any time |
  | end         | any time |

#### Scenario: Manual check: the published website is served over HTTPS from a static host
@web
- GIVEN the website published from its build output on a static web host, without a server of its own
- WHEN the product owner opens the website's address with `https://`, then the same address with `http://`
- THEN the page loads over HTTPS with the browser's secure-connection indicator, the `http://` address does not show the website without HTTPS, and a tap of the location button shows the browser's location prompt

#### Scenario: The website asks its own origin for nothing but its built files
@web
- GIVEN the current time is 2025-12-21 02:00
- AND the stored settings are:
  | setting          | value     |
  | Details          | expanded  |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#overlay-option-sun-shade`
- AND the user selects the time 03:00
- THEN `#details-altitude` shows `Altitude 500 m`
- AND the overlay shows shade around 100 pt left of the crosshair
- AND every request to the website's origin was for one of its built files

### Requirement: WEB-2 Distribution – no indexing
The website MUST ask search engines not to index it: every page MUST carry the robots directive `<meta name="robots" content="noindex, nofollow">`, and the site's root MUST serve a `robots.txt` that disallows all crawlers: `User-agent: *` followed by `Disallow: /`.

#### Scenario: Every page carries the robots directive
@web
- GIVEN the app is launched
- THEN the page's robots directive is `noindex, nofollow`
- WHEN the user taps `#settings-button`
- THEN the page's robots directive is `noindex, nofollow`
- WHEN the user reloads the page
- THEN the page's robots directive is `noindex, nofollow`

#### Scenario: The robots.txt disallows all crawlers
@web
- GIVEN the app is launched
- THEN the website's file `robots.txt` has the lines:
  | line          |
  | User-agent: * |
  | Disallow: /   |

### Requirement: WEB-3 Online only
The website MUST NOT offer the Settings page's `Offline maps` entry, the Offline page or region downloads (3.8); its Settings page begins with the `Display` section. Its Storage section MUST NOT show `Browsed tiles limit`, its note, `Clear browsed tiles` or its status line, and starts with `Reuse searches for`.

#### Scenario: The Settings page offers no offline maps and no browsed tiles
@web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- THEN `#settings-offline-maps` is not shown
- AND `Offline maps` is not shown
- AND `#setting-browsed-limit` is not shown
- AND `#setting-browsed-limit-note` is not shown
- AND `#clear-browsed-button` is not shown
- AND `#clear-browsed-message` is not shown
- AND `Clear browsed tiles` is not shown
- AND `#settings-section-display` lies below `#settings-back`
- AND `#setting-reuse-searches` lies below `#settings-section-storage`
- AND `#clear-saved-button` lies below `#setting-reuse-searches`

### Requirement: WEB-3 Online only – without network
Without network the website MUST show what the browser happens to have cached (STORE-6): a map tile not cached is blank (MAP-11), and an elevation tile not cached is unavailable, its results unknown (DOM-10).

#### Scenario: Offline, tiles that the browser has not cached leave the map blank and the results unknown
@web
- GIVEN the stored settings are:
  | setting        | value     |
  | Details        | expanded  |
  | First-run hint | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the device goes offline
- AND the user pans the map to Lauterbrunnen
- THEN the pixel at 100 pt right of the crosshair is #E1E6EB
- AND `#details-altitude` shows `Altitude unknown`
- AND `#sunshine-headline` shows `Sunshine unknown`

### Requirement: WEB-6 Own resources
The website MUST serve its icons and fonts (UI-36, UI-37), scripts and styles from its own origin, never from a font, icon or script service or a content delivery network (NET-3).

#### Scenario: The website's fonts and icons come from its own origin
@web
- GIVEN the stored settings are:
  | setting | value |
  | Timings | on    |
- AND the app is launched
- THEN the text of `#coordinates-text` is set in `Atkinson Hyperlegible Next`
- AND the text of `#debug-box` is set in `Atkinson Hyperlegible Mono`
- AND `#settings-button` shows the symbol `settings`
- AND `#location-button` shows the symbol `location_searching`

### Requirement: WEB-7 Elevation tiles in the browser
The website MUST read Mapterhorn's tiles across origins (the server allows any origin, Appendix A) and decode them as ELEV-2 specifies: no colour-space conversion, no premultiplied alpha, no resampling.

#### Scenario: A height with a fractional part is decoded exactly
@web
- GIVEN the terrain is a plain at 500.75 m
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude 501 m`

#### Scenario: A pinned Mapterhorn tile is read across origins and decoded to its height
@web
- GIVEN the terrain is the pinned tile set `T-ELE`
- AND the horizon at Interlaken is complete at 0° in every direction
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude 568 m`
- AND no request to `tiles.mapterhorn.com` needed a CORS preflight

### Requirement: WEB-8 Background work in the browser
The website MUST meet PERF-2 while horizons, overlays and the agreement check run; running them off the page's main thread SHOULD be the means.

#### Scenario: Manual check: the map follows a pan while the overlay is computed in the phone's browser
@web
- GIVEN the Android reference phone's browser (WEB-21), the website at map zoom 12 over Lauterbrunnen with its elevation tiles held, and `Sun & shade` just selected
- WHEN the product owner pans the map and drags the time tape while the overlay and its day are computed, and taps the location button
- THEN no interval between two successive frames exceeds 100 ms during the pan and the drag, and the location button shows its new state within one frame (16 ms) of the tap

### Requirement: WEB-8 Background work in the browser – hidden page
"Leaving the app" (SHADE-12) MUST be the page becoming hidden; browsers may slow a hidden page, and computing MUST resume when the page is visible again.

#### Scenario: The day of the overlay resumes when the page is visible again
@web
- GIVEN the current time is 2025-12-21 02:00
- AND the horizon at Interlaken is complete at 0° in every direction
- AND every elevation tile of zoom 10 to 11 is answered after 10 s
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the overlay shows shade around the crosshair
- WHEN the app goes to the background
- AND 10 min pass
- AND the app returns to the foreground
- AND 10 min pass
- THEN `#tape-progress` shows `100 %`

### Requirement: WEB-9 Launches, reloads and history
Every page load MUST be a launch (UI-8). Pages have no addresses of their own: a reload, or a new tab opened while a page is shown, MUST start at the map screen. "Going to the background" (MAP-6) MUST be the page becoming hidden or being closed.

#### Scenario: A reload on the Settings page shows the map screen at the same address
@web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- THEN the browser's address is the same as at the launch
- WHEN the user reloads the page
- THEN `#map-screen` is shown
- AND `#settings-page` is not shown
- AND the browser's address is the same as at the launch

#### Scenario: A reload is a launch
@web
- GIVEN the first-run hint has been dismissed
- AND the app is launched showing Interlaken at map zoom 12
- AND the user selects the time 15:00
- AND the user pans the map to Lauterbrunnen
- WHEN the user reloads the page
- THEN the map centre is Lauterbrunnen (±0.0002°)
- AND `#selected-time` shows `12:00`
- AND `#overlay-option-off` is selected
- AND `#attribution` is shown

#### Scenario: A new tab opened while a page is shown starts at the map screen
@web
- GIVEN the app is launched
- AND the user taps `#settings-button`
- WHEN the app is launched
- THEN `#map-screen` is shown
- AND `#settings-page` is not shown

#### Scenario: A hidden page has stored the last view
@web
- GIVEN the app is launched showing Interlaken at map zoom 12
- AND the user pans the map to Lauterbrunnen
- WHEN the app goes to the background
- AND the app is launched
- THEN the map centre is Lauterbrunnen (±0.0002°)
- AND the map zoom is 12

### Requirement: WEB-9 Launches, reloads and history – history
Opening the Settings, Custom resolution or Search page MUST add an entry to the browser's history, so that the browser's back button acts as the platform back (UI-2).

#### Scenario: The browser's back button leaves the Settings page
@web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- AND the user goes back
- THEN `#map-screen` is shown
- AND `#settings-page` is not shown
- AND the app is in the foreground

#### Scenario: The browser's back button leaves the Custom resolution page for the Settings page
@web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- AND the user chooses `Custom` for `Shade resolution`
- AND the user taps `#setting-custom-resolution`
- AND the user goes back
- THEN `#settings-page` is shown
- AND `#custom-resolution-page` is not shown

#### Scenario: The browser's back button leaves the Search page
@web
- GIVEN the app is launched
- WHEN the user taps `#coordinates-label`
- AND the user goes back
- THEN `#map-screen` is shown
- AND `#search-page` is not shown
- AND the app is in the foreground

### Requirement: WEB-10 Browser storage
Saved places and saved answers (SRCH-20) MUST be kept in the browser's persistent storage for the site, like the settings (SET-17). Clearing the site's data in the browser MUST be a fresh install: every default applies and no place is saved.

#### Scenario: Saved places and saved answers survive a reload
@web
- GIVEN every search is answered with these places:
  | osm       | lat        | lon       | key     | value | name  |
  | N31664302 | 46.5776321 | 8.0054694 | natural | peak  | Eiger |
- AND the app is launched showing Interlaken at map zoom 12
- AND the user searches for `eiger`
- WHEN the user reloads the page
- THEN the app has saved exactly 1 place titled `Eiger`
- AND the app has saved an answer to `eiger`
- WHEN the user searches for `eiger`
- THEN the search results are:
  | title |
  | Eiger |
- AND exactly 1 search request has been sent

#### Scenario: Clearing the site's data is a fresh install
@web
- GIVEN the stored settings are:
  | setting        | value                     |
  | Coordinates    | Degrees, minutes, seconds |
  | First-run hint | dismissed                 |
- AND the app has saved the answer to `eiger` for the rounded crosshair 46.7, 7.9, received 1 day ago, with these places:
  | osm       | lat        | lon       | key     | value | name  |
  | N31664302 | 46.5776321 | 8.0054694 | natural | peak  | Eiger |
- AND the user clears the app's data
- WHEN the app is launched
- THEN `#coordinates-text` shows `46.8182° N, 8.2275° E` with each number ±0.0001
- AND `#first-run-hint` is shown
- AND the app has saved no places
- AND the app has not saved an answer to `eiger`

### Requirement: WEB-10 Browser storage – refused storage
When the browser refuses storage (private browsing, a full quota), the search MUST work without saved places and without reusing saved answers, and `Clear saved places` MUST still show `Saved places cleared` (SRCH-29).

#### Scenario: Without storage the search works but saves and reuses nothing
@web
- GIVEN the browser refuses storage for the site
- AND every search is answered with these places:
  | osm       | lat        | lon       | key     | value | name  |
  | N31664302 | 46.5776321 | 8.0054694 | natural | peak  | Eiger |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eiger`
- THEN the search results are:
  | title |
  | Eiger |
- AND the app has saved no places
- AND the app has not saved an answer to `eiger`
- WHEN the device goes offline
- AND the user replaces the text of `#search-field` with `eig`
- THEN `#search-none-found` shows `No places found`

#### Scenario: Without storage Clear saved places still reports success
@web
- GIVEN the browser refuses storage for the site
- AND the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#clear-saved-button`
- THEN `#clear-saved-message` shows `Saved places cleared`

### Requirement: WEB-11 Pointer and keyboard
The platform conventions of UI-38 MUST be those of native HTML elements: buttons, links, fields and dialogs are the matching HTML elements, so that the browser's keyboard and accessibility behaviour applies to them.

#### Scenario: Buttons and links are announced by their native roles
@web
- GIVEN the app is launched
- THEN `#settings-button` is announced as a button
- AND `#date-button` is announced as a button
- AND `#now-button` is announced as a button
- WHEN the user taps `#settings-button`
- THEN `#settings-back` is announced as a button
- AND `#about-licence` is announced as a link
- AND `#about-search-attribution` is announced as a link

#### Scenario: Buttons, links, fields and dialogs are their native HTML elements
@web
- GIVEN the app is launched
- THEN `#settings-button` is the HTML element `button`
- AND `#date-button` is the HTML element `button`
- AND `#now-button` is the HTML element `button`
- WHEN the user taps `#date-button`
- THEN `#date-dialog` is the HTML element `dialog`
- AND `#date-dialog-ok` is the HTML element `button`
- WHEN the user taps `#date-dialog-cancel`
- AND the user taps `#settings-button`
- THEN `#settings-back` is the HTML element `button`
- AND `#about-licence` is the HTML element `a`
- WHEN the user goes back
- AND the user taps `#coordinates-label`
- THEN `#search-field` is the HTML element `input`

### Requirement: WEB-11 Pointer and keyboard – mouse
With a mouse, dragging MUST pan the map, the wheel (forward: in) and a double click zoom it about the point under the pointer, and a single click centres it like a tap (MAP-1, MAP-8); one wheel notch zooms by at most one level, and a trackpad pinch follows the gesture; the tape is dragged and flung with touch and mouse alike (TIME-10).

#### Scenario: A mouse drag pans the map
@web
- GIVEN the user uses a mouse and keyboard
- AND the app is launched showing 46.6863° N, 7.8632° E at map zoom 12
- WHEN the user drags the map 100 pt left
- THEN the map centre is 46.6863° N, 7.8804° E (±0.0002°)
- AND the map zoom is 12

#### Scenario: A double click zooms in by one level about the clicked point
@web
- GIVEN the user uses a mouse and keyboard
- AND the app is launched showing 46.6863° N, 7.8632° E at map zoom 12
- WHEN the user double-taps the map at 100 pt right of the crosshair
- THEN the map zoom is 13
- AND the map centre is 46.6863° N, 7.8718° E (±0.0002°)

#### Scenario: A single click centres the map on the clicked point
@web
- GIVEN the user uses a mouse and keyboard
- AND the app is launched showing 46.6863° N, 7.8632° E at map zoom 12
- WHEN the user taps the map at 100 pt right of the crosshair
- THEN the map centre is 46.6863° N, 7.8804° E (±0.0002°)
- AND the map zoom is 12

#### Scenario: A wheel notch forward zooms in by at most one level about the pointer
@web
- GIVEN the user uses a mouse and keyboard
- AND the app is launched showing 46.6863° N, 7.8632° E at map zoom 12
- WHEN the user scrolls the mouse wheel 1 notch forward over the crosshair
- THEN the map zoom is 12.505 (±0.495)
- AND the map centre is 46.6863° N, 7.8632° E

#### Scenario: A wheel notch backward zooms out by at most one level
@web
- GIVEN the user uses a mouse and keyboard
- AND the app is launched showing 46.6863° N, 7.8632° E at map zoom 12
- WHEN the user scrolls the mouse wheel 1 notch backward over the crosshair
- THEN the map zoom is 11.495 (±0.495)
- AND the map centre is 46.6863° N, 7.8632° E

#### Scenario: A trackpad pinch zooms by the gesture
@web
- GIVEN the user uses a mouse and keyboard
- AND the app is launched showing 46.6863° N, 7.8632° E at map zoom 12
- WHEN the user pinches the map to zoom in by 1 level
- THEN the map zoom is 13
- AND the map centre is 46.6863° N, 7.8632° E

#### Scenario: The time tape is dragged with the mouse
@web
- GIVEN the user uses a mouse and keyboard
- AND the app is launched
- WHEN the user drags the time tape 70 pt left
- THEN `#selected-time` shows `13:00`

### Requirement: WEB-11 Pointer and keyboard – Tab key
With a keyboard, every control MUST be reachable with the Tab key, including the links of the attribution card and of the About section.

#### Scenario: Every control of the map screen can be reached with the Tab key
@web
- GIVEN the first-run hint has been dismissed
- AND the user uses a mouse and keyboard
- AND the app is launched
- THEN `#coordinates-label` can be reached with the Tab key
- AND `#settings-button` can be reached with the Tab key
- AND `#overlay-option-off` can be reached with the Tab key
- AND `#location-button` can be reached with the Tab key
- AND `#date-button` can be reached with the Tab key
- AND `#selected-time` can be reached with the Tab key
- AND `#now-button` can be reached with the Tab key
- AND `#time-tape` can be reached with the Tab key
- AND `#details-toggle` can be reached with the Tab key
- AND `#map` can be reached with the Tab key
- AND `OpenStreetMap` can be reached with the Tab key
- AND `OpenTopoMap` can be reached with the Tab key
- AND `CC-BY-SA` can be reached with the Tab key
- AND `Mapterhorn` can be reached with the Tab key

#### Scenario: The attribution button can be reached with the Tab key once the card has collapsed
@web
- GIVEN the first-run hint has been dismissed
- AND the user uses a mouse and keyboard
- AND the app is launched
- WHEN 5 s pass
- THEN `#attribution-button` can be reached with the Tab key

#### Scenario: The first-run hint's links and button can be reached with the Tab key
@web
- GIVEN the user uses a mouse and keyboard
- AND the app is launched
- THEN `#first-run-hint-got-it` can be reached with the Tab key
- AND `OpenStreetMap` can be reached with the Tab key
- AND `OpenTopoMap` can be reached with the Tab key
- AND `CC-BY-SA` can be reached with the Tab key
- AND `Mapterhorn` can be reached with the Tab key

#### Scenario: The controls and links of the Settings page can be reached with the Tab key
@web
- GIVEN the user uses a mouse and keyboard
- AND the app is launched
- WHEN the user taps `#settings-button`
- THEN `#settings-back` can be reached with the Tab key
- AND `#setting-coordinates` can be reached with the Tab key
- AND `#setting-start-at` can be reached with the Tab key
- AND `#setting-overlay-opacity` can be reached with the Tab key
- AND `#setting-shade-resolution` can be reached with the Tab key
- AND `#setting-reuse-searches` can be reached with the Tab key
- AND `#clear-saved-button` can be reached with the Tab key
- AND `#debug-switch-timings` can be reached with the Tab key
- AND `#about-licence` can be reached with the Tab key
- AND `#about-map-attribution` can be reached with the Tab key
- AND `#about-elevation-attribution` can be reached with the Tab key
- AND `#about-search-attribution` can be reached with the Tab key

#### Scenario: The controls and links of the Search page can be reached with the Tab key
@web
- GIVEN every search is answered with these places:
  | osm       | lat        | lon       | key     | value | name  |
  | N31664302 | 46.5776321 | 8.0054694 | natural | peak  | Eiger |
- AND the user uses a mouse and keyboard
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eiger`
- THEN `#search-back` can be reached with the Tab key
- AND `#search-field` can be reached with the Tab key
- AND `#search-clear` can be reached with the Tab key
- AND `#search-result-1` can be reached with the Tab key
- AND `Photon` can be reached with the Tab key

### Requirement: WEB-11 Pointer and keyboard – time tape keys
With a keyboard, the tape is focusable, and on the focused tape the Left and Right arrow keys MUST act as `Earlier` and `Later` (TIME-12).

#### Scenario: The arrow keys on the focused tape act as Earlier and Later
@web
- GIVEN the user uses a mouse and keyboard
- AND the app is launched
- WHEN the user presses `ArrowRight` on `#time-tape`
- THEN `#selected-time` shows `12:05`
- AND `#time-tape` has the keyboard focus
- AND the accessible value of `#time-tape` is `12:05`
- WHEN the user presses `ArrowLeft`
- AND the user presses `ArrowLeft`
- THEN `#selected-time` shows `11:55`

### Requirement: WEB-11 Pointer and keyboard – Escape
With a keyboard, Escape MUST close an open dialog, as `Cancel` does, or else the open page, like the back arrow.

#### Scenario: Escape closes the date dialog without a change
@web
- GIVEN the user uses a mouse and keyboard
- AND the app is launched
- WHEN the user taps `#date-button`
- AND the user picks 2025-12-24 in the date dialog
- AND the user presses `Escape`
- THEN no dialog is shown
- AND `#date-button` shows `Sunday 21 Dec`

#### Scenario: Escape closes a choice dialog without a change and keeps the Settings page
@web
- GIVEN the user uses a mouse and keyboard
- AND the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#setting-coordinates`
- AND the user presses `Escape`
- THEN no dialog is shown
- AND `#settings-page` is shown
- AND `#setting-coordinates` shows `Coordinates Decimal`

#### Scenario: Escape closes the Settings page
@web
- GIVEN the user uses a mouse and keyboard
- AND the app is launched
- WHEN the user taps `#settings-button`
- AND the user presses `Escape`
- THEN `#map-screen` is shown
- AND `#settings-page` is not shown

#### Scenario: Escape closes the Custom resolution page for the Settings page
@web
- GIVEN the user uses a mouse and keyboard
- AND the app is launched
- WHEN the user taps `#settings-button`
- AND the user chooses `Custom` for `Shade resolution`
- AND the user taps `#setting-custom-resolution`
- AND the user presses `Escape`
- THEN `#settings-page` is shown
- AND `#custom-resolution-page` is not shown

#### Scenario: Escape closes the Search page also with text in the field
@web
- GIVEN the user uses a mouse and keyboard
- AND the app is launched
- WHEN the user taps `#coordinates-label`
- AND the user types `eig`
- AND the user presses `Escape`
- THEN `#map-screen` is shown
- AND `#search-page` is not shown

### Requirement: WEB-11 Pointer and keyboard – map keys
With a keyboard, the map is focusable; on the focused map the arrow keys MUST pan it by 25 % of the map's width or height (Right: the crosshair lands on the point that was 25 % of the map's width east of it), and `+` (also `=`) and `-` MUST zoom in and out by one level about the map's centre, within MAP-1's limits.

#### Scenario: The Right and Left arrow keys pan the map by a quarter of its width
@web
- GIVEN the user uses a mouse and keyboard
- AND the app is launched showing 46.6863° N, 7.8632° E at map zoom 12
- WHEN the user presses `ArrowRight` on `#map`
- THEN the map centre is 46.6863° N, 7.8804° E (±0.0002°)
- AND the map zoom is 12
- AND `#map` has the keyboard focus
- WHEN the user presses `ArrowLeft`
- AND the user presses `ArrowLeft`
- THEN the map centre is 46.6863° N, 7.8460° E (±0.0002°)

#### Scenario: The Down and Up arrow keys pan the map by a quarter of its height
@web
- GIVEN the user uses a mouse and keyboard
- AND the app is launched showing 46.6863° N, 7.8632° E at map zoom 12
- WHEN the user presses `ArrowDown` on `#map`
- THEN the map centre is 46.6613° N, 7.8632° E (±0.0002°)
- WHEN the user presses `ArrowUp`
- AND the user presses `ArrowUp`
- THEN the map centre is 46.7113° N, 7.8632° E (±0.0002°)

#### Scenario: The plus, equals and minus keys zoom by one level about the centre
@web
- GIVEN the user uses a mouse and keyboard
- AND the app is launched showing 46.6863° N, 7.8632° E at map zoom 12
- THEN `#map` names the key shortcuts `+ -`
- WHEN the user presses `+` on `#map`
- THEN the map zoom is 13
- AND the map centre is 46.6863° N, 7.8632° E
- WHEN the user presses `=`
- THEN the map zoom is 14
- WHEN the user presses `-`
- AND the user presses `-`
- AND the user presses `-`
- THEN the map zoom is 11
- AND the map centre is 46.6863° N, 7.8632° E

#### Scenario: The zoom keys stop at map zoom 17
@web
- GIVEN the user uses a mouse and keyboard
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the user presses `+` on `#map`
- THEN the map zoom is 17

#### Scenario: The zoom keys stop at map zoom 5
@web
- GIVEN the user uses a mouse and keyboard
- AND the app is launched showing Interlaken at map zoom 5
- WHEN the user presses `-` on `#map`
- THEN the map zoom is 5

### Requirement: WEB-11 Pointer and keyboard – focus ring
With a keyboard, the element that has the keyboard focus MUST show the focus ring of UI-38.

#### Scenario: The focused tape and the focused map show the focus ring
@web
- GIVEN the user uses a mouse and keyboard
- AND the app is launched
- WHEN the user presses `ArrowRight` on `#time-tape`
- THEN `#time-tape` shows a focus ring at least 2 pt thick with a contrast of at least 3:1
- WHEN the user presses `+` on `#map`
- THEN `#map` shows a focus ring at least 2 pt thick with a contrast of at least 3:1

### Requirement: WEB-13 Location
Positions MUST come from the browser's geolocation. The platform's dialog of LOC-4 is the browser's own permission prompt, shown when the page first asks for a position.

#### Scenario: The browser's prompt appears at the first tap and its position is drawn
@web
- GIVEN the app is launched
- THEN the location permission dialog is not shown
- WHEN the user taps `#location-button`
- THEN the location permission dialog is shown
- WHEN the user allows precise access in the location permission dialog
- AND the device reports the position 46.8200° N, 8.2300° E
- THEN the position dot is fresh at 46.8200° N, 8.2300° E
- AND the location button is ready

### Requirement: WEB-13 Location – refusals
A refusal the browser remembers MUST count as refused for good (LOC-5). A prompt that the user closes or ignores without a remembered decision MUST be a refusal after which the dialog would be shown again.

#### Scenario: A remembered refusal counts as refused for good
@web
- GIVEN the app is launched
- WHEN the user taps `#location-button`
- AND the user refuses for good in the location permission dialog
- THEN `#location-notice` shows `Location access is off for Sunshine.`
- AND the location button is idle
- WHEN the user taps `#location-button`
- THEN the location permission dialog is not shown
- AND `#location-notice` shows `Location access is off for Sunshine.`
- AND the location button is idle

#### Scenario: A refusal remembered from an earlier visit shows the notice at the first tap
@web
- GIVEN the app's location access is refused for good
- AND the app is launched
- WHEN the user taps `#location-button`
- THEN the location permission dialog is not shown
- AND `#location-notice` shows `Location access is off for Sunshine.`

#### Scenario: A prompt closed without deciding is asked again at the next tap
@web
- GIVEN the app is launched
- WHEN the user taps `#location-button`
- AND the user closes the prompt without deciding in the location permission dialog
- THEN `#location-notice` is not shown
- AND the location button is idle
- WHEN the user taps `#location-button`
- THEN the location permission dialog is shown

### Requirement: WEB-13 Location – notices
Browsers do not tell precise from approximate access: the website MUST show no approximate notice (LOC-9). The location notices MUST have no `Settings` button. When access is refused, a tap of the location button MUST show `Location access is off for Sunshine.` alone (LOC-5). When the browser reports the position as unavailable, which is how it reports a switched-off location, a tap MUST show `Location is switched off.` alone (LOC-10).

#### Scenario: Approximate access shows no approximate notice
@web
- GIVEN the app's location access is approximate
- AND the app is launched
- WHEN the user taps `#location-button`
- AND the device reports the position 46.8200° N, 8.2300° E
- AND the user taps `#location-button`
- THEN the map centre is 46.8200° N, 8.2300° E
- AND `#location-notice` is not shown
- AND `Approximate location only. Allow precise location for your exact position.` is not shown

#### Scenario: The access-off notice has no Settings button
@web
- GIVEN the app's location access is refused for good
- AND the app is launched
- WHEN the user taps `#location-button`
- THEN `#location-notice` shows `Location access is off for Sunshine.`
- AND `#location-notice-action` is not shown

#### Scenario: A switched-off location shows its notice alone
@web
- GIVEN the app's location access is precise
- AND location is switched off on the device
- AND the app is launched
- WHEN the user taps `#location-button`
- THEN `#location-notice` shows `Location is switched off.`
- AND `#location-notice-action` is not shown
- AND the location button is idle

### Requirement: WEB-13 Location – earlier grant
Where the browser reports, without asking, that access was granted in an earlier visit, the page MUST start position updates when the map is shown, so that the dot appears without a tap (LOC-11); where the browser cannot tell, it waits for the first tap.

#### Scenario: Access granted in an earlier visit shows the dot without a tap
@web
- GIVEN the app's location access is precise
- AND the app is launched
- THEN the app is receiving position updates
- AND the location permission dialog is not shown
- WHEN the device reports the position 46.8200° N, 8.2300° E
- THEN the position dot is fresh at 46.8200° N, 8.2300° E
- AND the location button is ready

### Requirement: WEB-13 Location – visibility
"Visible" (LOC-15) MUST be the page being visible: updates stop while the tab is hidden, the browser is minimised or the screen is off. Where the browser gives no last known position, no grey dot MUST be drawn before the first position (LOC-12).

#### Scenario: Position updates stop while the page is hidden
@web
- GIVEN the app's location access is precise
- AND the app is launched
- THEN the app is receiving position updates
- WHEN the app goes to the background
- THEN the app is not receiving position updates
- WHEN the app returns to the foreground
- THEN the app is receiving position updates

#### Scenario: Position updates stop while the screen is off
@web
- GIVEN the app's location access is precise
- AND the app is launched
- WHEN the screen turns off
- THEN the app is not receiving position updates
- WHEN the screen turns on
- THEN the app is receiving position updates

#### Scenario: No dot is drawn before the first position
@web
- GIVEN the app's location access is precise
- AND the app is launched
- THEN `#position-dot` is not shown
- WHEN the device reports the position 46.8200° N, 8.2300° E
- THEN the position dot is fresh at 46.8200° N, 8.2300° E

### Requirement: WEB-14 Place search
Search requests MUST go from the browser directly to Photon. On phones the keyboard opens where the browser allows focusing the search field from the tap that opened the page (SRCH-4).

#### Scenario: The search request goes from the browser directly to Photon
@web
- GIVEN the app is launched showing 46.6863° N, 7.8632° E at map zoom 12
- WHEN the user searches for ` Eiger  `
- THEN a request to `https://photon.komoot.io/api/?q=eiger&lat=46.7&lon=7.9&limit=10` has been sent
- AND exactly 1 request to `photon.komoot.io` has been sent
- AND no request to `photon.komoot.io` needed a CORS preflight
- AND every request to `photon.komoot.io` carried a header `Referer` that starts with `<origin>`

#### Scenario: The tap that opens the Search page focuses the search field
@web
- GIVEN the app is launched
- WHEN the user taps `#coordinates-label`
- THEN `#search-field` has the keyboard focus

### Requirement: WEB-16 Links and attributions
Links (ABOUT-1, ABOUT-2, SRCH-3) MUST open in a new browser tab; the website's own tab stays as it is.

#### Scenario: The links of the attribution card open in a new tab
@web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- WHEN the user taps `OpenStreetMap` in `#attribution`
- THEN the address `https://www.openstreetmap.org/copyright` is opened outside the app
- AND `#attribution` is shown
- AND the browser's address is the same as at the launch
- WHEN the user taps `OpenTopoMap` in `#attribution`
- THEN the address `https://opentopomap.org` is opened outside the app
- WHEN the user taps `CC-BY-SA` in `#attribution`
- THEN the address `https://creativecommons.org/licenses/by-sa/3.0/` is opened outside the app
- WHEN the user taps `Mapterhorn` in `#attribution`
- THEN the address `https://mapterhorn.com/attribution/` is opened outside the app
- AND `#map-screen` is shown

#### Scenario: The links of the About section open in a new tab
@web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#about-licence`
- THEN the address `https://www.apache.org/licenses/LICENSE-2.0` is opened outside the app
- AND `#settings-page` is shown
- WHEN the user taps `#about-search-attribution`
- THEN the address `https://photon.komoot.io/` is opened outside the app
- AND `#settings-page` is shown

#### Scenario: The links of the search attribution open in a new tab
@web
- GIVEN every search is answered with these places:
  | osm       | lat        | lon       | key     | value | name  |
  | N31664302 | 46.5776321 | 8.0054694 | natural | peak  | Eiger |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eiger`
- AND the user taps `Photon` in `#search-attribution`
- THEN the address `https://photon.komoot.io/` is opened outside the app
- AND `#search-page` is shown
- AND `#search-result-1` is shown

### Requirement: WEB-19 Screen and windows
The platform's text size setting (UI-47) MUST be the browser's font size and zoom (default: 16 px at 100 %); UI-47 applies up to 200 % of the default, and beyond it the layout is best effort.

#### Scenario: At the browser's default font size body text has its default size
@web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- THEN the text of `#about-version` is set in `Atkinson Hyperlegible Next` at least 16 pt

#### Scenario: A larger browser font size enlarges the website's texts
@web
- GIVEN the text size is 200 %
- AND the app is launched
- WHEN the user taps `#settings-button`
- THEN the text of `#about-version` is set in `Atkinson Hyperlegible Next` at least 32 pt
- AND no text on the screen is truncated or cut off

### Requirement: WEB-19 Screen and windows – safe area
On devices with a notch the safe area (UI-10) MUST follow the viewport's safe-area insets.

#### Scenario: Floating elements keep inside the safe-area insets in portrait
@web
- GIVEN the window is 400 × 850 pt with the insets T 47 pt and B 34 pt
- AND the app is launched
- THEN every floating element lies inside the safe area, at least 8 pt from its edges

#### Scenario: Floating elements keep inside the safe-area insets in landscape
@web
- GIVEN the window is 850 × 400 pt with the insets L 47 pt and R 47 pt and B 21 pt
- AND the app is launched
- THEN every floating element lies inside the safe area, at least 8 pt from its edges

### Requirement: WEB-20 Debug box
In the `Tiles` lines (DEBUG-5), a tile that the browser's cache answered without the page being able to tell MUST count as one from the network.

#### Scenario: The Tiles lines count the horizon's tiles after a reload whose tiles the browser's cache can answer
@web
- GIVEN every elevation tile is answered with the header `Cache-Control: max-age=3600`
- AND the stored settings are:
  | setting        | value     |
  | Tiles          | on        |
  | First-run hint | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user reloads the page
- THEN `#debug-box` shows `Grid tiles – Horizon tiles <n><rest>` where:
  | placeholder | value            |
  | n           | any whole number |
  | rest        | any text         |

#### Scenario: Tiles that the browser's cache answers after a reload count as from the network
@web
- GIVEN every elevation tile is answered with the header `Cache-Control: max-age=3600`
- AND the stored settings are:
  | setting        | value     |
  | Tiles          | on        |
  | First-run hint | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user reloads the page
- THEN the debug box's `Horizon tiles` line counts at least 1 network tile
- AND the debug box's `Horizon tiles` line counts no memory tiles
- AND the debug box's `Horizon tiles` line counts no storage tiles

### Requirement: WEB-21 Budgets
The budgets of section 5 MUST apply to the website on its reference devices (PERF-1): the responsiveness budgets of PERF-2 on the Android reference phone's browser; every other budget on the web reference laptop, in a current Chromium-based browser and in Safari; in addition, the time budgets of PERF-5 to PERF-11 on the Android reference phone's browser, at twice their value; ratios and data volumes stay as they are.

#### Scenario: Manual check: the overlay of one time within 500 ms on the laptop in a Chromium-based browser
@web
- GIVEN the web reference laptop of PERF-1 in a current Chromium-based browser, the `Timings` debug switch on, `Normal`, the tiles of Lauterbrunnen held
- WHEN the user selects `Sun & shade` at map zoom 12 over Lauterbrunnen, then changes the time three times
- THEN the median of the three `Grid` timings plus their `image` timings is at most 500 ms

#### Scenario: Manual check: the overlay of one time within 500 ms on the laptop in Safari
@web
- GIVEN the web reference laptop of PERF-1 in Safari, the `Timings` debug switch on, `Normal`, the tiles of Lauterbrunnen held
- WHEN the user selects `Sun & shade` at map zoom 12 over Lauterbrunnen, then changes the time three times
- THEN the median of the three `Grid` timings plus their `image` timings is at most 500 ms

#### Scenario: Manual check: the overlay of one time within 1 s in the phone's browser
@web
- GIVEN the Android reference phone's browser, the `Timings` debug switch on, `Normal`, the tiles of Lauterbrunnen held
- WHEN the user selects `Sun & shade` at map zoom 12 over Lauterbrunnen, then changes the time three times
- THEN the median of the three `Grid` timings plus their `image` timings is at most 1 s

#### Scenario: Manual check: a horizon with its tiles held within 600 ms in the phone's browser
@web
- GIVEN the Android reference phone's browser, the `Timings` debug switch on, the tiles of Interlaken's horizon held
- WHEN the user pans the map away from Interlaken and back to it, three times, letting the camera rest each time
- THEN the median of the three `Horizon` timings is at most 600 ms

#### Scenario: The website's altitude reads at most four elevation tiles of zoom 12
@web
- GIVEN the terrain is the pinned tile set `T-ELE`
- AND the timed view is 400 × 850 pt at map zoom 12 centred on 46.55886° N, 7.91016° E, at 2025-12-21 12:00
- WHEN the altitude at the timed view's centre is measured as `corner`
- THEN the work measured as `corner` read at most 4 different elevation tiles of zoom 12

### Requirement: WEB-22 Request limits of the website
On top of NET-5, the website MUST limit the requests it starts to each server, per page (browser tab); each page load (WEB-9) starts with no request counted. Started requests in any 10 s and in any 60 min window: `tile.opentopomap.org` at most 150 and 3000; `tiles.mapterhorn.com` at most 400 and 2000; `photon.komoot.io` at most 10, and at most 1 in any 1 s, and 120. A request counts when the page starts it, whether the server or the browser's cache then answers it.

#### Scenario: At most 150 map tile requests start in any 10 s window
@web
- GIVEN the window is 4000 × 3000 pt
- AND the app is launched showing Interlaken at map zoom 12
- WHEN 20 s pass
- THEN at most 150 requests to `tile.opentopomap.org` were sent in any 10 s window
- AND no map tile requests have been sent between 0.5 s and 9.9 s
- AND at least 151 map tile requests have been sent

#### Scenario: Each page load starts with no request counted
@web
- GIVEN the window is 4000 × 3000 pt
- AND every map tile is answered with the header `Cache-Control: no-store`
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user reloads the page
- THEN at least 150 map tile requests have been sent between 1 s and 1.5 s
- AND at most 150 requests to `tile.opentopomap.org` were sent in any 10 s window

#### Scenario: A search request is sent when due but not less than 1 s after the previous one
@web
- GIVEN the app is launched
- AND the user taps `#coordinates-label`
- WHEN the user types `eig`
- AND the clock reaches 0.1 s after the first request for the search `eig`
- AND the user types `e`
- AND 2 s pass
- THEN the first request for the search `eige` was sent at 1.05 s after the first request for the search `eig` (±0.05 s)
- AND exactly 2 search requests have been sent

### Requirement: WEB-22 Request limits of the website – waiting requests
A request over a limit MUST wait until the window allows it. It is not dropped, and it does not count as failed (NET-9): a result that waits for it is not unknown because of the wait. A waiting request that is no longer needed (a map tile that left the view, a search text that changed) MUST be dropped without being sent.

#### Scenario: A waiting search request whose text changed is dropped unsent
@web
- GIVEN the app is launched
- AND the user taps `#coordinates-label`
- WHEN the user types `eig`
- AND the clock reaches 0.1 s after the first request for the search `eig`
- AND the user types `e`
- AND the clock reaches 0.95 s after the first request for the search `eig`
- AND the user types `r`
- AND 2 s pass
- THEN no requests for the search `eige` have been sent
- AND exactly 1 request for the search `eiger` has been sent
- AND the first request for the search `eiger` was sent at least 1 s after the first request for the search `eig`

#### Scenario: Waiting map tiles that left the view are dropped unsent
@web
- GIVEN the window is 4000 × 3000 pt
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user pinches the map to zoom out by 1 level
- AND 30 s pass
- THEN at most 150 map tile requests of zoom 13 have been sent
- AND at least 1 map tile request of zoom 12 has been sent

### Requirement: WEB-22 Request limits of the website – slowed notice
While a limit has held a needed request back for 2 s or longer, the map screen MUST show the slowed notice of MAP-12. It disappears when no needed request has been held back for 2 s or longer any more. On the search page, `Searching…` MUST stay shown while a search request waits (SRCH-6).

#### Scenario: The slowed notice shows while map tiles wait 2 s or longer
@web
- GIVEN the window is 4000 × 3000 pt
- AND the first-run hint has been dismissed
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#slowed-notice` is not shown
- WHEN 1.5 s pass
- THEN `#slowed-notice` shows `Loading slowed to spare the free map servers.`
- AND no map tile requests have been sent between 0.5 s and 2.5 s
- WHEN 10 s pass
- THEN `#slowed-notice` is not shown

#### Scenario: Map tiles needed after 150 have started wait until 10 s, with the slowed notice from 5 s
@web
- GIVEN the window is 3584 × 2410 pt
- AND the first-run hint has been dismissed
- AND the app is launched showing Interlaken at map zoom 12
- WHEN 2 s pass
- AND the user drags the map 512 pt left
- AND the clock reaches 4.9 s
- THEN `#slowed-notice` is not shown
- AND exactly 150 map tile requests have been sent
- WHEN the clock reaches 5.1 s
- THEN `#slowed-notice` shows `Loading slowed to spare the free map servers.`
- AND no map tile requests have been sent between 0.5 s and 9.9 s
- WHEN the clock reaches 10.5 s
- THEN at least 20 map tile requests have been sent between 10 s and 10.5 s
- AND `#slowed-notice` is not shown

#### Scenario: Searching… is shown once the next search request is due
@web
- GIVEN every search is not answered
- AND the app is launched
- AND the user taps `#coordinates-label`
- WHEN the user types `eig`
- AND the clock reaches 0.1 s after the first request for the search `eig`
- AND the user types `e`
- AND the clock reaches 1.1 s after the first request for the search `eig`
- THEN `#search-notice` shows `Searching…`
- AND `#search-none-found` is not shown
