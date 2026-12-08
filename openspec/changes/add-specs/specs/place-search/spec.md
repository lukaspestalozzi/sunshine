## ADDED Requirements

### Requirement: SRCH-1 Search entry
The search pill (MAP-9) MUST show a search icon to the left of the coordinates (size and place in UI-14 and UI-17, symbol in UI-37). Icon and coordinates together MUST be one touch target; a tap anywhere on it MUST open the search page, online and offline.

#### Scenario: The search icon sits left of the coordinates
- **PLATFORMS** @android @ios @web
- **WHEN** the app is launched
- **THEN** "coordinates-search-icon" shows the icon "search"
- **AND** "coordinates-search-icon" spans x 22 to 42 pt within 0.5 pt
- **AND** the text of "coordinates-label" is "46.8182° N, 8.2275° E"

#### Scenario: A tap on the icon opens the search page
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **WHEN** the user taps "coordinates-search-icon"
- **THEN** "search-page" is shown

#### Scenario: A tap on the right part of the pill opens the search page
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **WHEN** the user taps "coordinates-label" at 120 pt right of its centre
- **THEN** "search-page" is shown

#### Scenario: The search page opens offline
- **PLATFORMS** @android @ios @web
- **GIVEN** the device is offline
- **AND** the app is launched
- **WHEN** the user taps "coordinates-label"
- **THEN** "search-page" is shown

### Requirement: SRCH-3 Search page
The search page MUST fill the window (UI-26, UI-31). The field's placeholder MUST be `Search places or coordinates`; its clear button, shown while the field is not empty, empties it. While the list shows at least one entry it MUST end with the attribution line `Search: Photon by komoot, © OpenStreetMap contributors`, `Photon` linking to https://photon.komoot.io/ and `OpenStreetMap` to https://www.openstreetmap.org/copyright (web: in a new tab, WEB-16).

#### Scenario: The empty field shows the placeholder and no clear button
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **WHEN** the user taps "coordinates-label"
- **THEN** the placeholder of "search-field" is "Search places or coordinates"
- **AND** "search-clear" is not shown
- **AND** "search-attribution" is not shown

#### Scenario: The clear button empties the field
- **PLATFORMS** @android @ios @web
- **GIVEN** Photon's answer for "eiger" holds the result "name=Eiger; osm_type=N; osm_id=31664302; osm_key=natural; osm_value=peak; city=Grindelwald; state=Bern/Berne; countrycode=CH; lat=46.5776321; lon=8.0054694"
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **AND** the user types "eiger" into "search-field"
- **AND** the app settles
- **AND** "search-clear" is shown
- **WHEN** the user taps "search-clear"
- **THEN** the text field "search-field" is empty
- **AND** "search-clear" is not shown
- **AND** "search-result-1" is not shown

#### Scenario: The list ends with the attribution line
- **PLATFORMS** @android @ios @web
- **GIVEN** Photon's answer for "eiger" holds the result "name=Eiger; osm_type=N; osm_id=31664302; osm_key=natural; osm_value=peak; city=Grindelwald; state=Bern/Berne; countrycode=CH; lat=46.5776321; lon=8.0054694"
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user types "eiger" into "search-field"
- **AND** the app settles
- **THEN** the text of "search-attribution" is "Search: Photon by komoot, © OpenStreetMap contributors"
- **AND** "search-result-1" lies above "search-attribution"

#### Scenario: The coordinates entry also ends with the attribution line
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user types "46.6863, 7.8632" into "search-field"
- **THEN** the text of "search-attribution" is "Search: Photon by komoot, © OpenStreetMap contributors"

#### Scenario: No attribution line without an entry
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user types "xyzzy" into "search-field"
- **AND** the app settles
- **THEN** the text of "search-none-found" is "No places found"
- **AND** "search-attribution" is not shown

#### Scenario: The attribution's links open Photon and the OpenStreetMap copyright
- **PLATFORMS** @android @ios @web
- **GIVEN** Photon's answer for "eiger" holds the result "name=Eiger; osm_type=N; osm_id=31664302; osm_key=natural; osm_value=peak; city=Grindelwald; state=Bern/Berne; countrycode=CH; lat=46.5776321; lon=8.0054694"
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **AND** the user types "eiger" into "search-field"
- **AND** the app settles
- **WHEN** the user taps the link "Photon" in "search-attribution"
- **THEN** the link "https://photon.komoot.io/" was opened outside the app
- **WHEN** the user taps the link "OpenStreetMap" in "search-attribution"
- **THEN** the link "https://www.openstreetmap.org/copyright" was opened outside the app
- **AND** "search-page" is shown

### Requirement: SRCH-4 Opening and leaving the page
Each time the search page opens, the field MUST be empty and focused, with the keyboard shown (web: where the browser allows focusing from the tap, WEB-14). Leaving the page and rotating follow UI-2, UI-3 and UI-6. The crosshair of this section SHALL be the centre of the page's area (UI-4), used for the bias, the distances and the order.

#### Scenario: The page opens with an empty, focused field and the keyboard
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **WHEN** the user taps "coordinates-label"
- **THEN** the text field "search-field" is empty
- **AND** "search-field" has the keyboard focus
- **AND** the keyboard is shown

#### Scenario: The page opens empty again after leaving it with a text
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the user taps "coordinates-label"
- **AND** the user types "eiger" into "search-field"
- **AND** the user goes back
- **WHEN** the user taps "coordinates-label"
- **THEN** the text field "search-field" is empty
- **AND** "search-field" has the keyboard focus

#### Scenario: Back returns to the map screen
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user taps "search-back"
- **THEN** "map-screen" is shown
- **AND** "search-page" is not shown
- **AND** the map centre is 46.6863, 7.8632 within 0.0001°

#### Scenario: A rotation keeps the text and the results
- **PLATFORMS** @android @ios
- **GIVEN** Photon's answer for "eiger" holds the result "name=Eiger; osm_type=N; osm_id=31664302; osm_key=natural; osm_value=peak; city=Grindelwald; state=Bern/Berne; countrycode=CH; lat=46.5776321; lon=8.0054694"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **AND** the user types "eiger" into "search-field"
- **AND** the app settles
- **WHEN** the device is rotated to 850 × 400 pt with the insets top 0, bottom 0, left 0 and right 0
- **THEN** the text of "search-field" is "eiger"
- **AND** the text of "search-result-1-title" is "Eiger"
- **AND** the text of "search-result-1-distance" is "16 km"

#### Scenario: On the website a window resize keeps the text and the results
- **PLATFORMS** @web
- **GIVEN** Photon's answer for "eiger" holds the result "name=Eiger; osm_type=N; osm_id=31664302; osm_key=natural; osm_value=peak; city=Grindelwald; state=Bern/Berne; countrycode=CH; lat=46.5776321; lon=8.0054694"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **AND** the user types "eiger" into "search-field"
- **AND** the app settles
- **WHEN** the window is resized to 850 × 400 pt
- **THEN** the text of "search-field" is "eiger"
- **AND** the text of "search-result-1-title" is "Eiger"
- **AND** the text of "search-result-1-distance" is "16 km"

#### Scenario: The search uses the crosshair of the page's area
- **PLATFORMS** @android @ios @web
- **GIVEN** Photon's answer for "eiger" holds the result "name=Eiger; osm_type=N; osm_id=31664302; osm_key=natural; osm_value=peak; city=Grindelwald; state=Bern/Berne; countrycode=CH; lat=46.5776321; lon=8.0054694"
- **AND** the app is launched
- **AND** the map is centred on 46.6863, 7.8632 at zoom 12
- **AND** the user taps "coordinates-label"
- **WHEN** the user types "eiger" into "search-field"
- **AND** the app settles
- **THEN** the request "https://photon.komoot.io/api/?q=eiger&lat=46.7&lon=7.9&limit=10" was sent
- **AND** the text of "search-result-1-distance" is "16 km"

### Requirement: SRCH-5 Handling the text: steps
After every change of the text, and after every change between online and offline while the page is shown, the page MUST handle the text: field empty or only spaces, no entries; coordinates (SRCH-22), the coordinates entry only, no request; otherwise at once the saved matches (SRCH-19), then, only online and with a normalized text of at least 3 characters, 300 ms (±50 ms) after the change unless a further change comes first, a reusable saved answer's entries (SRCH-21) or else a request to Photon.

#### Scenario: Only spaces give no entries and no request
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user types "   " into "search-field"
- **AND** the app settles
- **THEN** "search-result-1" is not shown
- **AND** "search-none-found" is not shown
- **AND** no request was sent to "photon.komoot.io"

#### Scenario: Coordinates give the coordinates entry and no request
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user types "46.6863, 7.8632" into "search-field"
- **AND** the app settles
- **THEN** 1 entries "search-result" are shown
- **AND** the text of "search-result-1-line" is "coordinates"
- **AND** no request was sent to "photon.komoot.io"

#### Scenario: Saved matches are listed at once and the request follows 300 ms after the change
- **PLATFORMS** @android @ios @web
- **GIVEN** the device holds the saved place "name=Eiger; osm_type=N; osm_id=31664302; osm_key=natural; osm_value=peak; city=Grindelwald; state=Bern/Berne; countrycode=CH; lat=46.5776321; lon=8.0054694" received 2.0 days ago
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **AND** the recorded requests are cleared
- **WHEN** the user types "eig" into "search-field"
- **THEN** the text of "search-result-1-title" is "Eiger"
- **WHEN** the clock advances by 0.25 s
- **THEN** the request "https://photon.komoot.io/api/?q=eig&lat=46.7&lon=7.9&limit=10" was not sent
- **WHEN** the clock advances by 0.1 s
- **THEN** the request "https://photon.komoot.io/api/?q=eig&lat=46.7&lon=7.9&limit=10" was sent

#### Scenario: A text of fewer than 3 characters sends no request
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user types "  ei  " into "search-field"
- **AND** the app settles
- **THEN** no request was sent to "photon.komoot.io"

#### Scenario: Spaces between words count towards the 3 characters
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user types "a b" into "search-field"
- **AND** the app settles
- **THEN** the request "https://photon.komoot.io/api/?q=a%20b&lat=46.8&lon=8.2&limit=10" was sent

#### Scenario: A further change within 300 ms replaces the pending request
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user types "eig" into "search-field"
- **AND** the clock advances by 0.2 s
- **AND** the user types "e"
- **AND** the app settles
- **THEN** the request "https://photon.komoot.io/api/?q=eig&lat=46.7&lon=7.9&limit=10" was not sent
- **AND** the request "https://photon.komoot.io/api/?q=eige&lat=46.7&lon=7.9&limit=10" was sent

#### Scenario: Going online while the page is shown handles the text again
- **PLATFORMS** @android @ios @web
- **GIVEN** the device is offline
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **AND** the user types "eiger" into "search-field"
- **AND** the app settles
- **AND** the text of "search-notice" is "Offline · showing saved places"
- **WHEN** the device is online
- **AND** the app settles
- **THEN** the request "https://photon.komoot.io/api/?q=eiger&lat=46.7&lon=7.9&limit=10" was sent
- **AND** "search-notice" is not shown

### Requirement: SRCH-5 Handling the text: cancelling and no retry
Each change of the text MUST cancel the handling of the previous one, including a request in progress, whose answer MUST NOT be shown, so that at most one request to Photon is in progress (NET-5). A failed request MUST NOT be retried (NET-10). Web: the request limits of WEB-22 delay a due request, while `Searching…` stays shown.

#### Scenario: A change cancels the request in progress and its answer is not shown
- **PLATFORMS** @android @ios @web
- **GIVEN** Photon's answer for "eig" holds the result "name=Eiger; osm_type=N; osm_id=31664302; osm_key=natural; osm_value=peak; city=Grindelwald; state=Bern/Berne; countrycode=CH; lat=46.5776321; lon=8.0054694"
- **AND** Photon's answer for "eige" holds the result "name=Eiger Nordwand; osm_type=N; osm_id=3008; osm_key=place; osm_value=locality; city=Grindelwald; state=Bern/Berne; countrycode=CH; lat=46.5798674; lon=8.0036078"
- **AND** the server "photon.komoot.io" answers every request after 2.0 s
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user types "eig" into "search-field"
- **AND** the clock advances by 0.35 s
- **AND** the user types "e"
- **AND** the clock advances by 3.0 s
- **THEN** the request "https://photon.komoot.io/api/?q=eig&lat=46.7&lon=7.9&limit=10" was cancelled
- **AND** at most 1 requests to "photon.komoot.io" were in progress at once
- **AND** 1 entries "search-result" are shown
- **AND** the text of "search-result-1-title" is "Eiger Nordwand"

#### Scenario: A failed request is not retried
- **PLATFORMS** @android @ios @web
- **GIVEN** the server "photon.komoot.io" fails every request with a network error
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user types "eiger" into "search-field"
- **AND** the app settles
- **AND** the clock advances by 60.0 s
- **THEN** 1 requests were sent to "photon.komoot.io"

#### Scenario: On the website a request due within 1 s of the last one waits and Searching… is shown
- **PLATFORMS** @web
- **GIVEN** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **AND** the user types "eig" into "search-field"
- **AND** the clock advances by 0.3 s
- **AND** the clock advances by 0.3 s
- **WHEN** the user types "e"
- **AND** the clock advances by 0.35 s
- **THEN** the text of "search-notice" is "Searching…"
- **WHEN** the clock advances by 0.5 s
- **THEN** the request "https://photon.komoot.io/api/?q=eige&lat=46.7&lon=7.9&limit=10" was sent 1.0 s after the request "https://photon.komoot.io/api/?q=eig&lat=46.7&lon=7.9&limit=10" within 0.05 s

### Requirement: SRCH-6 Notices and the empty result
The notice line and `No places found` MUST follow SRCH-6's table: empty field or coordinates, `Offline · showing saved places` when offline; a name text right after the change, saved matches, that notice when offline and `No places found` only offline without a saved match; a reusable saved answer or an answer, no notice and `No places found` for no entry; a request in progress, `Searching…`; a failed request, `Search unavailable · showing saved places` and `No places found` without a saved match.

#### Scenario: Empty field online shows no notice
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **WHEN** the user taps "coordinates-label"
- **THEN** "search-notice" is not shown
- **AND** "search-none-found" is not shown
- **AND** "search-results" is not shown

#### Scenario: Empty field offline shows the offline notice
- **PLATFORMS** @android @ios @web
- **GIVEN** the device is offline
- **AND** the app is launched
- **WHEN** the user taps "coordinates-label"
- **THEN** the text of "search-notice" is "Offline · showing saved places"
- **AND** "search-none-found" is not shown

#### Scenario: Coordinates online show no notice, offline the offline notice
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user types "46.6863, 7.8632" into "search-field"
- **THEN** "search-notice" is not shown
- **WHEN** the device is offline
- **THEN** the text of "search-notice" is "Offline · showing saved places"
- **AND** 1 entries "search-result" are shown
- **AND** "search-none-found" is not shown

#### Scenario: A name text online right after the change shows saved matches without a notice
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user types "eiger" into "search-field"
- **THEN** "search-notice" is not shown
- **AND** "search-none-found" is not shown

#### Scenario: A name text offline without a saved match
- **PLATFORMS** @android @ios @web
- **GIVEN** the device is offline
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user types "eiger" into "search-field"
- **AND** the app settles
- **THEN** the text of "search-notice" is "Offline · showing saved places"
- **AND** the text of "search-none-found" is "No places found"
- **AND** no request was sent to "photon.komoot.io"

#### Scenario: A name text offline with a saved match
- **PLATFORMS** @android @ios @web
- **GIVEN** the device holds the saved place "name=Eiger; osm_type=N; osm_id=31664302; osm_key=natural; osm_value=peak; city=Grindelwald; state=Bern/Berne; countrycode=CH; lat=46.5776321; lon=8.0054694" received 2.0 days ago
- **AND** the device is offline
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user types "eiger" into "search-field"
- **AND** the app settles
- **THEN** the text of "search-notice" is "Offline · showing saved places"
- **AND** the text of "search-result-1-title" is "Eiger"
- **AND** "search-none-found" is not shown

#### Scenario: A request in progress shows Searching… over the saved matches
- **PLATFORMS** @android @ios @web
- **GIVEN** the device holds the saved place "name=Eiger; osm_type=N; osm_id=31664302; osm_key=natural; osm_value=peak; city=Grindelwald; state=Bern/Berne; countrycode=CH; lat=46.5776321; lon=8.0054694" received 2.0 days ago
- **AND** the server "photon.komoot.io" answers every request after 5.0 s
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user types "eiger" into "search-field"
- **AND** the clock advances by 0.4 s
- **THEN** the text of "search-notice" is "Searching…"
- **AND** the text of "search-result-1-title" is "Eiger"
- **AND** "search-none-found" is not shown

#### Scenario: An answered request shows its entries without a notice
- **PLATFORMS** @android @ios @web
- **GIVEN** Photon's answer for "eiger" holds the result "name=Eiger; osm_type=N; osm_id=31664302; osm_key=natural; osm_value=peak; city=Grindelwald; state=Bern/Berne; countrycode=CH; lat=46.5776321; lon=8.0054694"
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user types "eiger" into "search-field"
- **AND** the app settles
- **THEN** "search-notice" is not shown
- **AND** 1 entries "search-result" are shown
- **AND** "search-none-found" is not shown

#### Scenario: An empty answer shows No places found
- **PLATFORMS** @android @ios @web
- **GIVEN** Photon's answer for "xyzzy" holds no result
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user types "xyzzy" into "search-field"
- **AND** the app settles
- **THEN** "search-notice" is not shown
- **AND** the text of "search-none-found" is "No places found"

#### Scenario: A reusable empty saved answer shows No places found without a notice
- **PLATFORMS** @android @ios @web
- **GIVEN** the device holds a saved answer for "xyzzy" around "46.7, 7.9" received 1.0 days ago, listing ""
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user types "xyzzy" into "search-field"
- **AND** the app settles
- **THEN** "search-notice" is not shown
- **AND** the text of "search-none-found" is "No places found"
- **AND** no request was sent to "photon.komoot.io"

#### Scenario: A failed request shows the saved matches with the unavailable notice
- **PLATFORMS** @android @ios @web
- **GIVEN** the device holds the saved place "name=Eiger; osm_type=N; osm_id=31664302; osm_key=natural; osm_value=peak; city=Grindelwald; state=Bern/Berne; countrycode=CH; lat=46.5776321; lon=8.0054694" received 2.0 days ago
- **AND** the server "photon.komoot.io" answers every request with status 503
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user types "eiger" into "search-field"
- **AND** the app settles
- **THEN** the text of "search-notice" is "Search unavailable · showing saved places"
- **AND** the text of "search-result-1-title" is "Eiger"
- **AND** "search-none-found" is not shown

#### Scenario: A failed request without a saved match shows No places found
- **PLATFORMS** @android @ios @web
- **GIVEN** the server "photon.komoot.io" fails every request with a network error
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user types "eiger" into "search-field"
- **AND** the app settles
- **THEN** the text of "search-notice" is "Search unavailable · showing saved places"
- **AND** the text of "search-none-found" is "No places found"

#### Scenario: A request without an answer within 10 s has failed
- **PLATFORMS** @android @ios @web
- **GIVEN** the server "photon.komoot.io" answers every request after 30.0 s
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **AND** the user types "eiger" into "search-field"
- **AND** the clock advances by 0.3 s
- **WHEN** the clock advances by 9.9 s
- **THEN** the text of "search-notice" is "Searching…"
- **AND** the text of "search-notice" becomes "Search unavailable · showing saved places" within 0.2 s

### Requirement: SRCH-8 Request form
A request MUST be an HTTPS GET of `https://photon.komoot.io/api/?q=<text>&lat=<lat>&lon=<lon>&limit=10`, with no other parameters: `<text>` the normalized text (trimmed, runs of whitespace as one space, lower case independent of the device language, percent-encoded as UTF-8, a space as `%20`); `<lat>` and `<lon>` the crosshair rounded half up to one decimal, written with one decimal. The exact crosshair MUST NOT be sent.

#### Scenario: Eiger with spaces around it near Interlaken
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user types " Eiger  " into "search-field"
- **AND** the app settles
- **THEN** the request "https://photon.komoot.io/api/?q=eiger&lat=46.7&lon=7.9&limit=10" was sent
- **AND** 1 requests were sent to "photon.komoot.io"
- **AND** no request contained the text "46.6863"
- **AND** no request contained the text "7.8632"

#### Scenario: Blüemlisalp Hütte is lower-cased and percent-encoded
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user types "Blüemlisalp  Hütte" into "search-field"
- **AND** the app settles
- **THEN** the request "https://photon.komoot.io/api/?q=bl%C3%BCemlisalp%20h%C3%BCtte&lat=46.8&lon=8.2&limit=10" was sent

#### Scenario: A crosshair in the south-west is rounded half up
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored last view is -32.65, -70.65 at zoom 12
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user types "aconcagua" into "search-field"
- **AND** the app settles
- **THEN** the request "https://photon.komoot.io/api/?q=aconcagua&lat=-32.6&lon=-70.6&limit=10" was sent

#### Scenario: Lower case does not depend on the device language
- **PLATFORMS** @android @ios @web
- **GIVEN** the device's language and region are "tr-TR"
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user types "IGLU" into "search-field"
- **AND** the app settles
- **THEN** the request "https://photon.komoot.io/api/?q=iglu&lat=46.8&lon=8.2&limit=10" was sent

### Requirement: SRCH-11 Results of an answer
The app MUST read Photon's results in their order, using `name`, `street`, `housenumber`, `osm_type` with `osm_id` (the key), `osm_key`, `osm_value`, `type`, `city`, `county`, `state`, `countrycode`, the position and, when present, `extent`. Empty or blank values count as missing. A result MUST be left out when it has neither a name nor a street, or when its latitude is beyond the Web-Mercator limit (DOM-2). Every kind of place is listed.

#### Scenario: Results without a name and a street, or beyond the limit, are left out
- **PLATFORMS** @android @ios @web
- **GIVEN** Photon's answer for "spot" holds the result "osm_type=N; osm_id=7001; osm_key=place; osm_value=locality; city=Grindelwald; lat=46.62; lon=8.04"
- **AND** Photon's answer for "spot" holds the result "name=South Spot; osm_type=N; osm_id=7002; osm_key=natural; osm_value=peak; lat=-85.2; lon=8.0"
- **AND** Photon's answer for "spot" holds the result "name=Spot Car Park; osm_type=W; osm_id=7003; osm_key=amenity; osm_value=parking; city=Grindelwald; lat=46.6242; lon=8.0414"
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user types "spot" into "search-field"
- **AND** the app settles
- **THEN** 1 entries "search-result" are shown
- **AND** the text of "search-result-1-title" is "Spot Car Park"
- **AND** the text of "search-result-1-line" is "parking · Grindelwald"

#### Scenario: An empty name counts as missing
- **PLATFORMS** @android @ios @web
- **GIVEN** Photon's answer for "hoeheweg 37" holds the result "name=; street=Höheweg; housenumber=37; osm_type=N; osm_id=7004; osm_key=place; osm_value=house; city=Interlaken; state=Bern/Berne; countrycode=CH; lat=46.6863; lon=7.8632"
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user types "hoeheweg 37" into "search-field"
- **AND** the app settles
- **THEN** the text of "search-result-1-title" is "Höheweg 37"
- **AND** the text of "search-result-1-line" is "address · Interlaken, Bern/Berne, CH"

### Requirement: SRCH-12 Entry title
An entry's title MUST be the result's name; without a name, its street, a space and its house number, or the street alone when there is no house number.

#### Scenario: Titles from name, street and house number, and street alone
- **PLATFORMS** @android @ios @web
- **GIVEN** Photon's answer for "hoeheweg" holds the result "name=Hoeheweg Hotel; osm_type=N; osm_id=7101; osm_key=tourism; osm_value=hotel; lat=46.6870; lon=7.8632"
- **AND** Photon's answer for "hoeheweg" holds the result "street=Höheweg; housenumber=37; osm_type=N; osm_id=7102; osm_key=place; osm_value=house; lat=46.6880; lon=7.8632"
- **AND** Photon's answer for "hoeheweg" holds the result "street=Höheweg; osm_type=W; osm_id=7103; osm_key=highway; osm_value=residential; type=street; lat=46.6890; lon=7.8632"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user types "hoeheweg" into "search-field"
- **AND** the app settles
- **THEN** the text of "search-result-1-title" is "Hoeheweg Hotel"
- **AND** the text of "search-result-2-title" is "Höheweg 37"
- **AND** the text of "search-result-3-title" is "Höheweg"

### Requirement: SRCH-13 Type label
An entry's type label MUST be, the first rule that applies: `address` for a result without a name but with a house number; `street` when `osm_key` is `highway` and `type` is `street`; `osm_key` with `_` replaced by spaces when `osm_value` is `yes`; `osm_value` with `_` replaced by spaces.

#### Scenario: The four rules of the type label in order
- **PLATFORMS** @android @ios @web
- **GIVEN** Photon's answer for "label" holds the result "street=Labelweg; housenumber=5; osm_type=N; osm_id=7201; osm_key=highway; osm_value=residential; type=street; lat=46.6870; lon=7.8632"
- **AND** Photon's answer for "label" holds the result "name=Labelstrasse; osm_type=W; osm_id=7202; osm_key=highway; osm_value=residential; type=street; lat=46.6880; lon=7.8632"
- **AND** Photon's answer for "label" holds the result "name=Label Pass; osm_type=N; osm_id=7203; osm_key=mountain_pass; osm_value=yes; lat=46.6890; lon=7.8632"
- **AND** Photon's answer for "label" holds the result "name=Label Hut; osm_type=N; osm_id=7204; osm_key=tourism; osm_value=alpine_hut; lat=46.6900; lon=7.8632"
- **AND** Photon's answer for "label" holds the result "name=Label Lane; housenumber=9; osm_type=W; osm_id=7205; osm_key=highway; osm_value=service; lat=46.6910; lon=7.8632"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user types "label" into "search-field"
- **AND** the app settles
- **THEN** the text of "search-result-1-line" is "address"
- **AND** the text of "search-result-2-line" is "street"
- **AND** the text of "search-result-3-line" is "mountain pass"
- **AND** the text of "search-result-4-line" is "alpine hut"
- **AND** the text of "search-result-5-line" is "service"

### Requirement: SRCH-14 Second line
An entry's second line MUST be its type label, then ` · ` and its place, region and country code joined by `, `, each left out when missing; the label alone when all three are missing. The place SHALL be the result's `city`, else its `county`; the region its `state`; the country code its `countrycode` as Photon gives it.

#### Scenario: The Eiger's second line
- **PLATFORMS** @android @ios @web
- **GIVEN** Photon's answer for "eiger" holds the result "name=Eiger; osm_type=N; osm_id=31664302; osm_key=natural; osm_value=peak; city=Grindelwald; state=Bern/Berne; countrycode=CH; lat=46.5776321; lon=8.0054694"
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user types "eiger" into "search-field"
- **AND** the app settles
- **THEN** the text of "search-result-1-line" is "peak · Grindelwald, Bern/Berne, CH"

#### Scenario: The county replaces a missing city and missing parts are left out
- **PLATFORMS** @android @ios @web
- **GIVEN** Photon's answer for "line" holds the result "name=Line One; osm_type=N; osm_id=7301; osm_key=natural; osm_value=peak; county=Interlaken-Oberhasli; state=Bern/Berne; countrycode=CH; lat=46.6870; lon=7.8632"
- **AND** Photon's answer for "line" holds the result "name=Line Two; osm_type=N; osm_id=7302; osm_key=natural; osm_value=peak; city=Grindelwald; county=Interlaken-Oberhasli; countrycode=CH; lat=46.6880; lon=7.8632"
- **AND** Photon's answer for "line" holds the result "name=Line Three; osm_type=N; osm_id=7303; osm_key=natural; osm_value=peak; state=Bern/Berne; lat=46.6890; lon=7.8632"
- **AND** Photon's answer for "line" holds the result "name=Line Four; osm_type=N; osm_id=7304; osm_key=natural; osm_value=peak; lat=46.6900; lon=7.8632"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user types "line" into "search-field"
- **AND** the app settles
- **THEN** the text of "search-result-1-line" is "peak · Interlaken-Oberhasli, Bern/Berne, CH"
- **AND** the text of "search-result-2-line" is "peak · Grindelwald, CH"
- **AND** the text of "search-result-3-line" is "peak · Bern/Berne"
- **AND** the text of "search-result-4-line" is "peak"

### Requirement: SRCH-15 Distance
An entry's distance MUST be the great-circle distance (DOM-3) from the crosshair to its position, written as DOM-32 specifies and rounded half up: whole tens of metres when it rounds to less than 1000 m in tens of metres; else kilometres with one decimal when it rounds to less than 10.0 km in tenths; else whole kilometres. Proven by the case ref-80.

#### Scenario: Case ref-80 proves SRCH-15
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-80`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: The distances of SRCH-15's examples
- **PLATFORMS** @android @ios @web
- **GIVEN** Photon's answer for "point" holds the result "name=Point E; osm_type=N; osm_id=7405; osm_key=natural; osm_value=peak; lat=46.7758724; lon=7.8632"
- **AND** Photon's answer for "point" holds the result "name=Point A; osm_type=N; osm_id=7401; osm_key=natural; osm_value=peak; lat=46.686336; lon=7.8632"
- **AND** Photon's answer for "point" holds the result "name=Point F; osm_type=N; osm_id=7406; osm_key=natural; osm_value=peak; lat=46.8324308; lon=7.8632"
- **AND** Photon's answer for "point" holds the result "name=Point C; osm_type=N; osm_id=7403; osm_key=natural; osm_value=peak; lat=46.6952572; lon=7.8632"
- **AND** Photon's answer for "point" holds the result "name=Point B; osm_type=N; osm_id=7402; osm_key=natural; osm_value=peak; lat=46.6878172; lon=7.8632"
- **AND** Photon's answer for "point" holds the result "name=Point D; osm_type=N; osm_id=7404; osm_key=natural; osm_value=peak; lat=46.6997628; lon=7.8632"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user types "point" into "search-field"
- **AND** the app settles
- **THEN** the text of "search-result-1-distance" is "0 m"
- **AND** the text of "search-result-2-distance" is "170 m"
- **AND** the text of "search-result-3-distance" is "1.0 km"
- **AND** the text of "search-result-4-distance" is "1.5 km"
- **AND** the text of "search-result-5-distance" is "10 km"
- **AND** the text of "search-result-6-distance" is "16 km"

#### Scenario: Distances to the Eiger and to Eigerstrasse from Interlaken
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user types "46.57763, 8.00547" into "search-field"
- **THEN** the text of "search-result-1-distance" is "16 km"
- **WHEN** the user sets the text of "search-field" to "46.68377, 7.84393"
- **THEN** the text of "search-result-1-distance" is "1.5 km"

### Requirement: SRCH-16 Merged duplicates
Going through the entries in the order SRCH-17 or SRCH-19 gives, an entry MUST be left out when an entry already kept has the same name, ignoring case and accents as SRCH-18 compares, and lies at most 250 m from it (great-circle distance). The kept entry SHALL keep its own label, position and distance.

#### Scenario: Same names within 250 m merge, ignoring case and accents
- **PLATFORMS** @android @ios @web
- **GIVEN** Photon's answer for "murren" holds the result "name=Mürren; osm_type=N; osm_id=7501; osm_key=place; osm_value=village; lat=46.5590; lon=7.8920"
- **AND** Photon's answer for "murren" holds the result "name=MURREN; osm_type=N; osm_id=7502; osm_key=railway; osm_value=station; lat=46.5599; lon=7.8920"
- **AND** the stored last view is 46.5590, 7.8920 at zoom 12
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user types "murren" into "search-field"
- **AND** the app settles
- **THEN** 1 entries "search-result" are shown
- **AND** the text of "search-result-1-title" is "Mürren"
- **AND** the text of "search-result-1-line" is "village"
- **AND** the text of "search-result-1-distance" is "0 m"

#### Scenario: Same names more than 250 m apart stay apart
- **PLATFORMS** @android @ios @web
- **GIVEN** Photon's answer for "murren" holds the result "name=Mürren; osm_type=N; osm_id=7501; osm_key=place; osm_value=village; lat=46.5590; lon=7.8920"
- **AND** Photon's answer for "murren" holds the result "name=Mürren; osm_type=N; osm_id=7503; osm_key=railway; osm_value=station; lat=46.5617; lon=7.8920"
- **AND** the stored last view is 46.5590, 7.8920 at zoom 12
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user types "murren" into "search-field"
- **AND** the app settles
- **THEN** 2 entries "search-result" are shown
- **AND** the text of "search-result-2-line" is "station"
- **AND** the text of "search-result-2-distance" is "300 m"

#### Scenario: Among saved matches the nearer duplicate is kept
- **PLATFORMS** @android @ios @web
- **GIVEN** the device holds the saved place "name=Schynige Platte; osm_type=N; osm_id=7511; osm_key=railway; osm_value=station; lat=46.6530; lon=7.9090" received 3.0 days ago
- **AND** the device holds the saved place "name=Schynige Platte; osm_type=N; osm_id=7512; osm_key=tourism; osm_value=viewpoint; lat=46.6520; lon=7.9090" received 3.0 days ago
- **AND** the device is offline
- **AND** the stored last view is 46.6500, 7.9090 at zoom 12
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user types "schynige" into "search-field"
- **THEN** 1 entries "search-result" are shown
- **AND** the text of "search-result-1-line" is "viewpoint"
- **AND** the text of "search-result-1-distance" is "220 m"

### Requirement: SRCH-17 Entries of an answer
When the answer for the current text arrives, or its saved answer is reused, the list MUST show that answer's entries instead of the saved matches: merged going through them in Photon's order, so that the duplicate kept is Photon's first, at most 10, then sorted by distance from the crosshair (the distance itself, not its rounded text), nearest first; entries at equal distance keep Photon's order.

#### Scenario: The answer for eig near Interlaken
- **PLATFORMS** @android @ios @web
- **GIVEN** Photon's answer for "eig" holds the result "name=Eiger; osm_type=N; osm_id=31664302; osm_key=natural; osm_value=peak; city=Grindelwald; state=Bern/Berne; countrycode=CH; lat=46.5776321; lon=8.0054694"
- **AND** Photon's answer for "eig" holds the result "name=Eigergletscher; osm_type=N; osm_id=3001; osm_key=railway; osm_value=station; city=Grindelwald; state=Bern/Berne; countrycode=CH; lat=46.574801; lon=7.9748643"
- **AND** Photon's answer for "eig" holds the result "name=Eigergletscher; osm_type=W; osm_id=3002; osm_key=natural; osm_value=glacier; city=Lauterbrunnen; state=Bern/Berne; countrycode=CH; lat=46.5684555; lon=7.9882042"
- **AND** Photon's answer for "eig" holds the result "name=Eigerstrasse; osm_type=W; osm_id=3003; osm_key=highway; osm_value=residential; type=street; city=Unterseen; state=Bern/Berne; countrycode=CH; lat=46.6837746; lon=7.8439329"
- **AND** Photon's answer for "eig" holds the result "name=Eigerstrasse; osm_type=W; osm_id=3004; osm_key=highway; osm_value=service; type=street; city=Unterseen; state=Bern/Berne; countrycode=CH; lat=46.6837633; lon=7.8441848"
- **AND** Photon's answer for "eig" holds the result "name=Eiget; osm_type=N; osm_id=3005; osm_key=place; osm_value=locality; city=Sigriswil; state=Bern/Berne; countrycode=CH; lat=46.7095691; lon=7.7293438"
- **AND** Photon's answer for "eig" holds the result "name=Eigergletscher; osm_type=N; osm_id=3006; osm_key=place; osm_value=locality; city=Grindelwald; state=Bern/Berne; countrycode=CH; lat=46.5759874; lon=7.9755618"
- **AND** Photon's answer for "eig" holds the result "name=Eiger Mushroom; osm_type=N; osm_id=3007; osm_key=natural; osm_value=cliff; city=Lauterbrunnen; state=Bern/Berne; countrycode=CH; lat=46.5781448; lon=7.9935324"
- **AND** Photon's answer for "eig" holds the result "name=Eiger Nordwand; osm_type=N; osm_id=3008; osm_key=place; osm_value=locality; city=Grindelwald; state=Bern/Berne; countrycode=CH; lat=46.5798674; lon=8.0036078"
- **AND** Photon's answer for "eig" holds the result "name=Eigen; osm_type=N; osm_id=3009; osm_key=place; osm_value=locality; city=Spiez; state=Bern/Berne; countrycode=CH; lat=46.6720798; lon=7.6960974"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user types "eig" into "search-field"
- **AND** the app settles
- **THEN** 8 entries "search-result" are shown
- **AND** the text of "search-result-1-title" is "Eigerstrasse"
- **AND** the text of "search-result-1-line" is "street · Unterseen, Bern/Berne, CH"
- **AND** the text of "search-result-1-distance" is "1.5 km"
- **AND** the text of "search-result-2-title" is "Eiget"
- **AND** the text of "search-result-2-line" is "locality · Sigriswil, Bern/Berne, CH"
- **AND** the text of "search-result-2-distance" is "11 km"
- **AND** the text of "search-result-3-title" is "Eigen"
- **AND** the text of "search-result-3-line" is "locality · Spiez, Bern/Berne, CH"
- **AND** the text of "search-result-3-distance" is "13 km"
- **AND** the text of "search-result-4-title" is "Eigergletscher"
- **AND** the text of "search-result-4-line" is "station · Grindelwald, Bern/Berne, CH"
- **AND** the text of "search-result-4-distance" is "15 km"
- **AND** the text of "search-result-5-title" is "Eiger Mushroom"
- **AND** the text of "search-result-5-line" is "cliff · Lauterbrunnen, Bern/Berne, CH"
- **AND** the text of "search-result-5-distance" is "16 km"
- **AND** the text of "search-result-6-title" is "Eiger Nordwand"
- **AND** the text of "search-result-6-line" is "locality · Grindelwald, Bern/Berne, CH"
- **AND** the text of "search-result-6-distance" is "16 km"
- **AND** the text of "search-result-7-title" is "Eigergletscher"
- **AND** the text of "search-result-7-line" is "glacier · Lauterbrunnen, Bern/Berne, CH"
- **AND** the text of "search-result-7-distance" is "16 km"
- **AND** the text of "search-result-8-title" is "Eiger"
- **AND** the text of "search-result-8-line" is "peak · Grindelwald, Bern/Berne, CH"
- **AND** the text of "search-result-8-distance" is "16 km"

#### Scenario: The answer replaces the saved matches
- **PLATFORMS** @android @ios @web
- **GIVEN** the device holds the saved place "name=Eiger Hut; osm_type=N; osm_id=7601; osm_key=tourism; osm_value=alpine_hut; lat=46.6870; lon=7.8632" received 5.0 days ago
- **AND** Photon's answer for "eiger" holds the result "name=Eiger; osm_type=N; osm_id=31664302; osm_key=natural; osm_value=peak; city=Grindelwald; state=Bern/Berne; countrycode=CH; lat=46.5776321; lon=8.0054694"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user types "eiger" into "search-field"
- **THEN** the text of "search-result-1-title" is "Eiger Hut"
- **WHEN** the app settles
- **THEN** 1 entries "search-result" are shown
- **AND** the text of "search-result-1-title" is "Eiger"

#### Scenario: At most 10 entries are kept before sorting
- **PLATFORMS** @android @ios @web
- **GIVEN** Photon's answer for "spot" holds the result "name=Spot 1; osm_type=N; osm_id=7701; osm_key=natural; osm_value=peak; lat=46.7863; lon=7.8632"
- **AND** Photon's answer for "spot" holds the result "name=Spot 2; osm_type=N; osm_id=7702; osm_key=natural; osm_value=peak; lat=46.7763; lon=7.8632"
- **AND** Photon's answer for "spot" holds the result "name=Spot 3; osm_type=N; osm_id=7703; osm_key=natural; osm_value=peak; lat=46.7663; lon=7.8632"
- **AND** Photon's answer for "spot" holds the result "name=Spot 4; osm_type=N; osm_id=7704; osm_key=natural; osm_value=peak; lat=46.7563; lon=7.8632"
- **AND** Photon's answer for "spot" holds the result "name=Spot 5; osm_type=N; osm_id=7705; osm_key=natural; osm_value=peak; lat=46.7463; lon=7.8632"
- **AND** Photon's answer for "spot" holds the result "name=Spot 6; osm_type=N; osm_id=7706; osm_key=natural; osm_value=peak; lat=46.7363; lon=7.8632"
- **AND** Photon's answer for "spot" holds the result "name=Spot 7; osm_type=N; osm_id=7707; osm_key=natural; osm_value=peak; lat=46.7263; lon=7.8632"
- **AND** Photon's answer for "spot" holds the result "name=Spot 8; osm_type=N; osm_id=7708; osm_key=natural; osm_value=peak; lat=46.7163; lon=7.8632"
- **AND** Photon's answer for "spot" holds the result "name=Spot 9; osm_type=N; osm_id=7709; osm_key=natural; osm_value=peak; lat=46.7063; lon=7.8632"
- **AND** Photon's answer for "spot" holds the result "name=Spot 10; osm_type=N; osm_id=7710; osm_key=natural; osm_value=peak; lat=46.6963; lon=7.8632"
- **AND** Photon's answer for "spot" holds the result "name=Spot 11; osm_type=N; osm_id=7711; osm_key=natural; osm_value=peak; lat=46.6873; lon=7.8632"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user types "spot" into "search-field"
- **AND** the app settles
- **THEN** 10 entries "search-result" are shown
- **AND** the text of "search-result-1-title" is "Spot 10"
- **AND** the text of "search-result-10-title" is "Spot 1"

#### Scenario: Entries at equal distance keep Photon's order
- **PLATFORMS** @android @ios @web
- **GIVEN** Photon's answer for "twin" holds the result "name=Twin Beta; osm_type=N; osm_id=7801; osm_key=natural; osm_value=peak; lat=46.7000; lon=7.8632"
- **AND** Photon's answer for "twin" holds the result "name=Twin Alpha; osm_type=N; osm_id=7802; osm_key=natural; osm_value=peak; lat=46.7000; lon=7.8632"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user types "twin" into "search-field"
- **AND** the app settles
- **THEN** the text of "search-result-1-title" is "Twin Beta"
- **AND** the text of "search-result-2-title" is "Twin Alpha"

### Requirement: SRCH-18 Name matching
A saved place MUST match the text when every word of the text begins a word of the place's title, in any order. Both SHALL be compared in lower case without diacritical marks (letters decomposed and their marks removed; `ß`, `ø` and `æ` stay as they are). Words are runs of letters and digits; any other character separates words. A text without any word MUST match nothing.

#### Scenario: Words in any order, ignoring case and accents
- **PLATFORMS** @android @ios @web
- **GIVEN** the device holds the saved place "name=Hotel Bären; osm_type=N; osm_id=7901; osm_key=tourism; osm_value=hotel; lat=46.6870; lon=7.8632" received 1.0 days ago
- **AND** the device is offline
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user types "BAR ho" into "search-field"
- **THEN** the text of "search-result-1-title" is "Hotel Bären"
- **WHEN** the user sets the text of "search-field" to "otel"
- **THEN** "search-result-1" is not shown
- **AND** the text of "search-none-found" is "No places found"

#### Scenario: ß stays a letter of its own
- **PLATFORMS** @android @ios @web
- **GIVEN** the device holds the saved place "name=Straße am See; osm_type=W; osm_id=7902; osm_key=highway; osm_value=residential; type=street; lat=46.6870; lon=7.8632" received 1.0 days ago
- **AND** the device is offline
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user types "strasse" into "search-field"
- **THEN** "search-result-1" is not shown
- **WHEN** the user sets the text of "search-field" to "STRAß see"
- **THEN** the text of "search-result-1-title" is "Straße am See"

#### Scenario: Other characters separate words and digits belong to words
- **PLATFORMS** @android @ios @web
- **GIVEN** the device holds the saved place "name=Bärgli-Hütte 3; osm_type=N; osm_id=7903; osm_key=tourism; osm_value=alpine_hut; lat=46.6870; lon=7.8632" received 1.0 days ago
- **AND** the device is offline
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user types "hutte 3" into "search-field"
- **THEN** the text of "search-result-1-title" is "Bärgli-Hütte 3"
- **WHEN** the user sets the text of "search-field" to "-- !"
- **THEN** "search-result-1" is not shown
- **AND** the text of "search-none-found" is "No places found"

### Requirement: SRCH-19 Saved matches while typing
The saved matches of a text that is not coordinates MUST be the saved places of any age whose title matches it (SRCH-18): sorted by distance from the crosshair, nearest first, then merged (SRCH-16), at most 10. They MUST be listed at once after every change of the text (SRCH-5).

#### Scenario: Saved places of any age, nearest first
- **PLATFORMS** @android @ios @web
- **GIVEN** the device holds the saved place "name=Alp Nord; osm_type=N; osm_id=8001; osm_key=place; osm_value=locality; lat=46.7363; lon=7.8632" received 1.0 days ago
- **AND** the device holds the saved place "name=Alp Sued; osm_type=N; osm_id=8002; osm_key=place; osm_value=locality; lat=46.6963; lon=7.8632" received 400.0 days ago
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user types "alp" into "search-field"
- **THEN** 2 entries "search-result" are shown
- **AND** the text of "search-result-1-title" is "Alp Sued"
- **AND** the text of "search-result-1-distance" is "1.1 km"
- **AND** the text of "search-result-2-title" is "Alp Nord"

#### Scenario: At most 10 saved matches, the nearest ones
- **PLATFORMS** @android @ios @web
- **GIVEN** the device holds the saved place "name=Alp 11; osm_type=N; osm_id=8111; osm_key=place; osm_value=locality; lat=46.7963; lon=7.8632" received 1.0 days ago
- **AND** the device holds the saved place "name=Alp 1; osm_type=N; osm_id=8101; osm_key=place; osm_value=locality; lat=46.6963; lon=7.8632" received 1.0 days ago
- **AND** the device holds the saved place "name=Alp 2; osm_type=N; osm_id=8102; osm_key=place; osm_value=locality; lat=46.7063; lon=7.8632" received 1.0 days ago
- **AND** the device holds the saved place "name=Alp 3; osm_type=N; osm_id=8103; osm_key=place; osm_value=locality; lat=46.7163; lon=7.8632" received 1.0 days ago
- **AND** the device holds the saved place "name=Alp 4; osm_type=N; osm_id=8104; osm_key=place; osm_value=locality; lat=46.7263; lon=7.8632" received 1.0 days ago
- **AND** the device holds the saved place "name=Alp 5; osm_type=N; osm_id=8105; osm_key=place; osm_value=locality; lat=46.7363; lon=7.8632" received 1.0 days ago
- **AND** the device holds the saved place "name=Alp 6; osm_type=N; osm_id=8106; osm_key=place; osm_value=locality; lat=46.7463; lon=7.8632" received 1.0 days ago
- **AND** the device holds the saved place "name=Alp 7; osm_type=N; osm_id=8107; osm_key=place; osm_value=locality; lat=46.7563; lon=7.8632" received 1.0 days ago
- **AND** the device holds the saved place "name=Alp 8; osm_type=N; osm_id=8108; osm_key=place; osm_value=locality; lat=46.7663; lon=7.8632" received 1.0 days ago
- **AND** the device holds the saved place "name=Alp 9; osm_type=N; osm_id=8109; osm_key=place; osm_value=locality; lat=46.7763; lon=7.8632" received 1.0 days ago
- **AND** the device holds the saved place "name=Alp 10; osm_type=N; osm_id=8110; osm_key=place; osm_value=locality; lat=46.7863; lon=7.8632" received 1.0 days ago
- **AND** the device is offline
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user types "alp" into "search-field"
- **THEN** 10 entries "search-result" are shown
- **AND** the text of "search-result-1-title" is "Alp 1"
- **AND** the text of "search-result-10-title" is "Alp 10"

### Requirement: SRCH-20 Saved places and saved answers
Every result Photon returns MUST be saved as a saved place (key, title, type label, place, region, country code, position, extent, time received); a place returned again MUST replace its saved copy. Every answer MUST be saved too, empty ones included, with its normalized text, rounded crosshair, arrival time and its places' keys in order. They are stored until cleared (SRCH-29). Typed coordinates MUST NOT be saved. Web: in the browser's storage; when it is refused, the search works without them (WEB-10).

#### Scenario: Results and the answer are saved and found offline later
- **PLATFORMS** @android @ios @web
- **GIVEN** Photon's answer for "eiger" holds the result "name=Eiger; osm_type=N; osm_id=31664302; osm_key=natural; osm_value=peak; city=Grindelwald; state=Bern/Berne; countrycode=CH; lat=46.5776321; lon=8.0054694"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **AND** the user types "eiger" into "search-field"
- **AND** the app settles
- **AND** the saved place "N31664302" is stored
- **AND** 1 saved places are stored
- **AND** 1 saved answers are stored
- **AND** the user goes back
- **AND** the user closes the app
- **AND** the device is offline
- **AND** the app is launched
- **WHEN** the user taps "coordinates-label"
- **AND** the user types "eig" into "search-field"
- **THEN** the text of "search-result-1-title" is "Eiger"
- **AND** the text of "search-result-1-line" is "peak · Grindelwald, Bern/Berne, CH"
- **AND** the text of "search-result-1-distance" is "16 km"

#### Scenario: A place returned again replaces its saved copy
- **PLATFORMS** @android @ios @web
- **GIVEN** Photon's answer for "eiger" holds the result "name=Eiger; osm_type=N; osm_id=31664302; osm_key=natural; osm_value=peak; city=Grindelwald; state=Bern/Berne; countrycode=CH; lat=46.5776321; lon=8.0054694"
- **AND** Photon's answer for "eiger peak" holds the result "name=Eiger; osm_type=N; osm_id=31664302; osm_key=natural; osm_value=mountain; city=Grindelwald; state=Bern/Berne; countrycode=CH; lat=46.5776321; lon=8.0054694"
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **AND** the user types "eiger" into "search-field"
- **AND** the app settles
- **WHEN** the user sets the text of "search-field" to "eiger peak"
- **AND** the app settles
- **AND** the device is offline
- **AND** the user sets the text of "search-field" to "eiger"
- **THEN** 1 saved places are stored
- **AND** 2 saved answers are stored
- **AND** 1 entries "search-result" are shown
- **AND** the text of "search-result-1-line" is "mountain · Grindelwald, Bern/Berne, CH"

#### Scenario: An empty answer is saved
- **PLATFORMS** @android @ios @web
- **GIVEN** Photon's answer for "xyzzy" holds no result
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user types "xyzzy" into "search-field"
- **AND** the app settles
- **THEN** 1 saved answers are stored
- **AND** 0 saved places are stored

#### Scenario: Typed coordinates are not saved
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the user taps "coordinates-label"
- **AND** the user types "46.6863, 7.8632" into "search-field"
- **WHEN** the user taps "search-result-1"
- **THEN** 0 saved places are stored
- **AND** 0 saved answers are stored

#### Scenario: On the website the search works without storage
- **PLATFORMS** @web
- **GIVEN** the browser refuses storage for the site
- **AND** Photon's answer for "eiger" holds the result "name=Eiger; osm_type=N; osm_id=31664302; osm_key=natural; osm_value=peak; city=Grindelwald; state=Bern/Berne; countrycode=CH; lat=46.5776321; lon=8.0054694"
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **AND** the user types "eiger" into "search-field"
- **AND** the app settles
- **AND** the text of "search-result-1-title" is "Eiger"
- **AND** the user goes back
- **WHEN** the user taps "coordinates-label"
- **AND** the user types "eiger" into "search-field"
- **AND** the app settles
- **THEN** the request "https://photon.komoot.io/api/?q=eiger&lat=46.8&lon=8.2&limit=10" was sent 2 times
- **AND** the text of "search-result-1-title" is "Eiger"

### Requirement: SRCH-21 Reuse of saved answers
While online, a saved answer MUST be reused when its normalized text and rounded crosshair equal those of the current search and it arrived less than the `Reuse searches for` period ago (SET-15, NET-8): its entries are shown as for an answer, at the time step 4 of SRCH-5 gives, without a request. An older saved answer MUST NOT be shown; a new request is sent and its answer replaces the saved one. Offline, no saved answer is used.

#### Scenario: A recent saved answer is reused without a request
- **PLATFORMS** @android @ios @web
- **GIVEN** the device holds the saved place "name=Eiger; osm_type=N; osm_id=31664302; osm_key=natural; osm_value=peak; city=Grindelwald; state=Bern/Berne; countrycode=CH; lat=46.5776321; lon=8.0054694" received 1.0 days ago
- **AND** the device holds a saved answer for "eiger" around "46.7, 7.9" received 1.0 days ago, listing "N31664302"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user types "Eiger" into "search-field"
- **AND** the app settles
- **THEN** no request was sent to "photon.komoot.io"
- **AND** 1 entries "search-result" are shown
- **AND** the text of "search-result-1-title" is "Eiger"

#### Scenario: The saved answer's entries come 300 ms after the change
- **PLATFORMS** @android @ios @web
- **GIVEN** the device holds the saved place "name=Kleine Scheidegg; osm_type=N; osm_id=8201; osm_key=railway; osm_value=station; lat=46.5853; lon=7.9610" received 1.0 days ago
- **AND** the device holds a saved answer for "eig" around "46.7, 7.9" received 1.0 days ago, listing "N8201"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user types "eig" into "search-field"
- **THEN** "search-result-1" is not shown
- **WHEN** the clock advances by 0.35 s
- **THEN** the text of "search-result-1-title" is "Kleine Scheidegg"
- **AND** no request was sent to "photon.komoot.io"

#### Scenario: A saved answer as old as the period is replaced by a request
- **PLATFORMS** @android @ios @web
- **GIVEN** the device holds a saved answer for "eiger" around "46.7, 7.9" received 30.0 days ago, listing ""
- **AND** Photon's answer for "eiger" holds the result "name=Eiger; osm_type=N; osm_id=31664302; osm_key=natural; osm_value=peak; city=Grindelwald; state=Bern/Berne; countrycode=CH; lat=46.5776321; lon=8.0054694"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user types "eiger" into "search-field"
- **AND** the app settles
- **THEN** the request "https://photon.komoot.io/api/?q=eiger&lat=46.7&lon=7.9&limit=10" was sent
- **AND** the text of "search-result-1-title" is "Eiger"
- **AND** 1 saved answers are stored

#### Scenario: A shorter period makes a saved answer too old
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Reuse searches for" is "1 hour"
- **AND** the device holds a saved answer for "eiger" around "46.7, 7.9" received 0.05 days ago, listing ""
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user types "eiger" into "search-field"
- **AND** the app settles
- **THEN** the request "https://photon.komoot.io/api/?q=eiger&lat=46.7&lon=7.9&limit=10" was sent

#### Scenario: A saved answer around another rounded crosshair is not reused
- **PLATFORMS** @android @ios @web
- **GIVEN** the device holds a saved answer for "eiger" around "46.7, 7.9" received 1.0 days ago, listing ""
- **AND** the stored last view is 46.6863, 7.8132 at zoom 12
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user types "eiger" into "search-field"
- **AND** the app settles
- **THEN** the request "https://photon.komoot.io/api/?q=eiger&lat=46.7&lon=7.8&limit=10" was sent

#### Scenario: Offline no saved answer is used
- **PLATFORMS** @android @ios @web
- **GIVEN** the device holds the saved place "name=Kleine Scheidegg; osm_type=N; osm_id=8201; osm_key=railway; osm_value=station; lat=46.5853; lon=7.9610" received 1.0 days ago
- **AND** the device holds a saved answer for "eig" around "46.7, 7.9" received 1.0 days ago, listing "N8201"
- **AND** the device is offline
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user types "eig" into "search-field"
- **AND** the app settles
- **THEN** "search-result-1" is not shown
- **AND** the text of "search-none-found" is "No places found"

#### Scenario: On the website no saved answer is reused when storage is refused
- **PLATFORMS** @web
- **GIVEN** the browser refuses storage for the site
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **AND** the user types "eiger" into "search-field"
- **AND** the app settles
- **AND** the user sets the text of "search-field" to ""
- **WHEN** the user types "eiger" into "search-field"
- **AND** the app settles
- **THEN** the request "https://photon.komoot.io/api/?q=eiger&lat=46.7&lon=7.9&limit=10" was sent 2 times

### Requirement: SRCH-22 Coordinates as search text: decimal degrees
Text MUST be recognised as coordinates, offline and online, without a request, when its values are in range (SRCH-23), ignoring leading and trailing spaces. Decimal degrees: two numbers, whole or decimal, with an optional sign, separated by a comma, spaces or both, each optionally followed by `°` and a hemisphere letter (either case); either both have a letter, one of latitude and one of longitude, in either order, without a minus sign, `S` and `W` negative; or neither has one, latitude first. Proven by the cases ref-78 and ref-79.

#### Scenario: Case ref-78 proves SRCH-22
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-78`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-79 proves SRCH-22
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-79`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Decimal degrees in their accepted forms
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user sets the text of "search-field" to "  46.6863, 7.8632  "
- **THEN** the text of "search-result-1-title" is "46.6863° N, 7.8632° E"
- **WHEN** the user sets the text of "search-field" to "46.6863 7.8632"
- **THEN** the text of "search-result-1-title" is "46.6863° N, 7.8632° E"
- **WHEN** the user sets the text of "search-field" to "+46.6863,+7.8632"
- **THEN** the text of "search-result-1-title" is "46.6863° N, 7.8632° E"
- **WHEN** the user sets the text of "search-field" to "46.6863° N, 7.8632° E"
- **THEN** the text of "search-result-1-title" is "46.6863° N, 7.8632° E"
- **WHEN** the user sets the text of "search-field" to "7.8632°e 46.6863°n"
- **THEN** the text of "search-result-1-title" is "46.6863° N, 7.8632° E"
- **WHEN** the user sets the text of "search-field" to "46 8"
- **THEN** the text of "search-result-1-title" is "46.0000° N, 8.0000° E"
- **AND** the text of "search-result-1-line" is "coordinates"
- **AND** no request was sent to "photon.komoot.io"

#### Scenario: South and west are negative
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user sets the text of "search-field" to "-32.65, -70.65"
- **THEN** the text of "search-result-1-title" is "32.6500° S, 70.6500° W"
- **WHEN** the user sets the text of "search-field" to "70.65 W 32.65 S"
- **THEN** the text of "search-result-1-title" is "32.6500° S, 70.6500° W"

#### Scenario: Decimal degrees offline are recognised without a request
- **PLATFORMS** @android @ios @web
- **GIVEN** the device is offline
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user types "46.6863, 7.8632" into "search-field"
- **THEN** 1 entries "search-result" are shown
- **AND** the text of "search-result-1-title" is "46.6863° N, 7.8632° E"
- **AND** "search-none-found" is not shown

#### Scenario: Mixed or doubled hemisphere letters and a minus with a letter are names
- **PLATFORMS** @android @ios @web
- **GIVEN** the device is offline
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user sets the text of "search-field" to "46.6863 N, 7.8632"
- **THEN** "search-result-1" is not shown
- **AND** the text of "search-none-found" is "No places found"
- **WHEN** the user sets the text of "search-field" to "46.6863 N, 7.8632 N"
- **THEN** "search-result-1" is not shown
- **WHEN** the user sets the text of "search-field" to "-46.6863 N, 7.8632 E"
- **THEN** "search-result-1" is not shown
- **AND** the text of "search-none-found" is "No places found"

### Requirement: SRCH-22 Coordinates as search text: degrees, minutes, seconds
Degrees, minutes and seconds MUST be recognised as coordinates: two values, each 1 to 3 digits of whole degrees with `°`, 1 or 2 digits of whole minutes with `′`, `'`, `’` or `‘`, 1 or 2 digits of seconds with an optional decimal part and `″`, `"`, `”` or `“`, and a hemisphere letter as for decimal degrees, required for both values; spaces between the parts and an optional comma between the values are allowed. Proven by the case ref-78.

#### Scenario: Case ref-78 proves SRCH-22 for degrees, minutes, seconds
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-78`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Degrees, minutes, seconds with every accepted mark
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user sets the text of "search-field" to "46°41′10.7″ N, 7°51′47.5″ E"
- **THEN** the text of "search-result-1-title" is "46°41′10.7″ N, 7°51′47.5″ E"
- **WHEN** the user sets the text of "search-field" to "46°41'10.7\" N 7°51'47.5\" E"
- **THEN** the text of "search-result-1-title" is "46°41′10.7″ N, 7°51′47.5″ E"
- **WHEN** the user sets the text of "search-field" to "46°41’10.7” N, 7°51’47.5” E"
- **THEN** the text of "search-result-1-title" is "46°41′10.7″ N, 7°51′47.5″ E"
- **WHEN** the user sets the text of "search-field" to "46°41‘10.7“ N 7°51‘47.5“ E"
- **THEN** the text of "search-result-1-title" is "46°41′10.7″ N, 7°51′47.5″ E"
- **WHEN** the user sets the text of "search-field" to "7° 51′ 47.5″ E 46° 41′ 10.7″ N"
- **THEN** the text of "search-result-1-title" is "46°41′10.7″ N, 7°51′47.5″ E"
- **AND** the text of "search-result-1-line" is "coordinates"
- **AND** no request was sent to "photon.komoot.io"

#### Scenario: Degrees, minutes, seconds without hemisphere letters are a name
- **PLATFORMS** @android @ios @web
- **GIVEN** the device is offline
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user types "46°41′10.7″, 7°51′47.5″" into "search-field"
- **THEN** "search-result-1" is not shown
- **AND** the text of "search-none-found" is "No places found"

### Requirement: SRCH-22 Coordinates as search text: Swiss grid LV95
Swiss grid LV95 MUST be recognised as coordinates: two numbers of 7 digits with an optional decimal part, the digits optionally grouped as 1, 3 and 3 by `'` or `’`, separated by a comma, spaces or both. The one starting with `2` SHALL be the easting and the one starting with `1` the northing, in either order; they are converted by SRCH-24. Proven by the case ref-79.

#### Scenario: Case ref-79 proves SRCH-22 for LV95
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-79`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: LV95 in its accepted forms
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user sets the text of "search-field" to "2'700'000, 1'100'000"
- **THEN** the text of "search-result-1-title" is "2'700'000, 1'100'000"
- **WHEN** the user sets the text of "search-field" to "1170652 2632479"
- **THEN** the text of "search-result-1-title" is "2'632'479, 1'170'652"
- **WHEN** the user sets the text of "search-field" to "2’632’479 1’170’652"
- **THEN** the text of "search-result-1-title" is "2'632'479, 1'170'652"
- **WHEN** the user sets the text of "search-field" to "2632479.4,1170652.6"
- **THEN** the text of "search-result-1-title" is "2'632'479, 1'170'653"
- **AND** the text of "search-result-1-line" is "coordinates"
- **AND** no request was sent to "photon.komoot.io"

#### Scenario: Seven digits that start with neither 2 nor 1 are a name
- **PLATFORMS** @android @ios @web
- **GIVEN** the device is offline
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user types "3632479 1170652" into "search-field"
- **THEN** "search-result-1" is not shown
- **AND** the text of "search-none-found" is "No places found"

### Requirement: SRCH-23 Coordinate ranges
Coordinates MUST be accepted only with latitudes within the Web-Mercator limit (DOM-2), longitudes from −180° to 180°, minutes and seconds below 60 and, for LV95, a converted position inside LV95's area of use (DOM-1). Other text, including text in these formats with values out of range, MUST be searched as a name (SRCH-5). Proven by the case ref-76.

#### Scenario: Case ref-76 proves SRCH-23
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-76`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Values out of range are searched as a name
- **PLATFORMS** @android @ios @web
- **GIVEN** the device is offline
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user sets the text of "search-field" to "-85.06, 8.0"
- **THEN** "search-result-1" is not shown
- **WHEN** the user sets the text of "search-field" to "46.0, 180.5"
- **THEN** "search-result-1" is not shown
- **WHEN** the user sets the text of "search-field" to "46°60′00.0″ N, 7°51′47.5″ E"
- **THEN** "search-result-1" is not shown
- **WHEN** the user sets the text of "search-field" to "46°41′60″ N, 7°51′47.5″ E"
- **THEN** "search-result-1" is not shown
- **WHEN** the user sets the text of "search-field" to "2900000 1100000"
- **THEN** "search-result-1" is not shown
- **AND** the text of "search-none-found" is "No places found"

#### Scenario: A longitude of 180° is in range
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user types "46.0, -180" into "search-field"
- **THEN** the text of "search-result-1-title" is "46.0000° N, 180.0000° W"

#### Scenario: Values out of range online are sent to Photon as a name
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user types "2900000 1100000" into "search-field"
- **AND** the app settles
- **THEN** the request "https://photon.komoot.io/api/?q=2900000%201100000&lat=46.8&lon=8.2&limit=10" was sent

### Requirement: SRCH-24 LV95 to WGS84
Typed LV95 coordinates (easting E, northing N, in metres) MUST be converted to WGS84 with swisstopo's approximate formulas for LV95 → WGS84 of SRCH-24 (y = (E − 2 600 000) / 1 000 000, x = (N − 1 200 000) / 1 000 000, λ′ and φ′ by its polynomials, longitude = λ′ · 100 / 36 and latitude = φ′ · 100 / 36). Proven by the cases ref-74, ref-75 and ref-79.

#### Scenario: Case ref-74 proves SRCH-24
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-74`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-75 proves SRCH-24
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-75`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-79 proves SRCH-24
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-79`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: E 2 700 000, N 1 100 000 becomes 46.044127° N, 8.730499° E
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the user taps "coordinates-label"
- **AND** the user types "2700000 1100000" into "search-field"
- **WHEN** the user taps "search-result-1"
- **THEN** the map centre is 46.044127, 8.730499 within 0.000001°

#### Scenario: E 2 632 479, N 1 170 652 becomes 46.686295° N, 7.863194° E
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the user taps "coordinates-label"
- **AND** the user types "2632479 1170652" into "search-field"
- **WHEN** the user taps "search-result-1"
- **THEN** the map centre is 46.686295, 7.863194 within 0.000001°

#### Scenario: E 2 600 000, N 1 200 000 becomes 46.951081° N, 7.438637° E
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the user taps "coordinates-label"
- **AND** the user types "2600000 1200000" into "search-field"
- **WHEN** the user taps "search-result-1"
- **THEN** the map centre is 46.951081, 7.438637 within 0.000001°

### Requirement: SRCH-25 Coordinates entry
Recognised coordinates MUST be the list's only entry. Its title MUST be the typed values in the map's format for their kind, whatever the `Coordinates` setting: decimal degrees in the `Decimal` format and degrees, minutes, seconds in the `Degrees, minutes, seconds` format of MAP-10; LV95 as the typed easting and northing, not converted back, in the `Swiss grid LV95` format. Its second line MUST be `coordinates`, and its distance is from the crosshair (SRCH-15).

#### Scenario: The coordinates entry is the only entry
- **PLATFORMS** @android @ios @web
- **GIVEN** the device holds the saved place "name=46 Alp; osm_type=N; osm_id=8301; osm_key=place; osm_value=locality; lat=46.0; lon=8.0" received 1.0 days ago
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user types "46 8" into "search-field"
- **AND** the app settles
- **THEN** 1 entries "search-result" are shown
- **AND** the text of "search-result-1-title" is "46.0000° N, 8.0000° E"
- **AND** the text of "search-result-1-line" is "coordinates"

#### Scenario: The title keeps the typed kind whatever the Coordinates setting
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Coordinates" is "Swiss grid LV95"
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user sets the text of "search-field" to "46.686349 7.863251"
- **THEN** the text of "search-result-1-title" is "46.6863° N, 7.8633° E"
- **WHEN** the user sets the text of "search-field" to "46°41′5″ N 7°51′47.5″ E"
- **THEN** the text of "search-result-1-title" is "46°41′05.0″ N, 7°51′47.5″ E"

#### Scenario: LV95 is shown as typed, not converted back
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Coordinates" is "Decimal"
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user types "1170652 2632479" into "search-field"
- **THEN** the text of "search-result-1-title" is "2'632'479, 1'170'652"
- **AND** the text of "search-result-1-title" is not "2'632'479, 1'170'651"

#### Scenario: The coordinates entry's distance is from the crosshair
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user types "46.6863, 7.8632" into "search-field"
- **THEN** the text of "search-result-1-distance" is "0 m"
- **WHEN** the user sets the text of "search-field" to "46.57763 N 8.00547 E"
- **THEN** the text of "search-result-1-distance" is "16 km"

### Requirement: SRCH-27 Choosing a result
A tap anywhere on an entry MUST return to the map with the entry's position as the map centre (±0.0001°), at the zoom of SRCH-28, shown already there without an animated move. The selected time and the overlay MUST stay as they were, and the search text MUST NOT be kept. Choosing counts as the user moving the map: with `Start at` `My location` and no fresh position yet since launch, the map MUST NOT move to the first position later (MAP-5).

#### Scenario: Choosing a result shows the map at the place at once
- **PLATFORMS** @android @ios @web
- **GIVEN** Photon's answer for "eiger" holds the result "name=Eiger; osm_type=N; osm_id=31664302; osm_key=natural; osm_value=peak; city=Grindelwald; state=Bern/Berne; countrycode=CH; lat=46.5776321; lon=8.0054694"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **AND** the user types "eiger" into "search-field"
- **AND** the app settles
- **WHEN** the user taps "search-result-1" at 120 pt right of its centre
- **THEN** "map-screen" is shown
- **AND** "search-page" is not shown
- **AND** the map centre is 46.5776321, 8.0054694 within 0.0001°
- **AND** the last camera move happened at once
- **AND** the text of "coordinates-label" is "46.5776° N, 8.0055° E"

#### Scenario: The selected time and the overlay stay, the text is not kept
- **PLATFORMS** @android @ios @web
- **GIVEN** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the user taps "selected-time"
- **AND** the user sets the clock dialog to "15:00"
- **AND** the user taps "time-dialog-ok"
- **AND** the user taps "overlay-option-sun-shade"
- **AND** the user taps "coordinates-label"
- **AND** the user types "46.5935, 7.9091" into "search-field"
- **WHEN** the user taps "search-result-1"
- **THEN** the text of "selected-time" is "15:00"
- **AND** "overlay-option-sun-shade" is selected
- **WHEN** the user taps "coordinates-label"
- **THEN** the text field "search-field" is empty

#### Scenario: Choosing a result counts as moving the map for Start at My location
- **PLATFORMS** @android @ios @web
- **GIVEN** location access is "precise"
- **AND** the stored setting "Start at" is "My location"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **AND** the user types "46.5935, 7.9091" into "search-field"
- **AND** the user taps "search-result-1"
- **WHEN** the device reports the position 46.9480, 7.4474 with an accuracy of 20 m
- **AND** the app settles
- **THEN** the map centre is 46.5935, 7.9091 within 0.0001°

### Requirement: SRCH-28 Zoom on choosing
The zoom after choosing MUST be, for an entry with an area (extent) that does not fit into the map at zoom 13 centred on the entry's position, the largest zoom at which it fits, at least 5; for every other entry, coordinates included, the current zoom, at least 13 and at most 17. The fit SHALL be z_fit = min(log₂(W / 2 / (512 · dx)), log₂(H / 2 / (512 · dy))), with W × H the map's size when the search page was opened (UI-4) and dx, dy the larger normalized Mercator distances to the area's edges.

#### Scenario: An area 1° wide around 46° N, 8° E gives zoom 8.14
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 400 × 800 pt
- **AND** Photon's answer for "region" holds the result "name=Region; osm_type=R; osm_id=8401; osm_key=boundary; osm_value=administrative; lat=46.0; lon=8.0; extent=7.5,46.5,8.5,45.5"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **AND** the user types "region" into "search-field"
- **AND** the app settles
- **WHEN** the user taps "search-result-1"
- **THEN** the map centre is 46.0, 8.0 within 0.0001°
- **AND** the map zoom is 8.14 within 0.01

#### Scenario: An area across the 180° meridian gives zoom 5
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 400 × 800 pt
- **AND** Photon's answer for "fiji" holds the result "name=Fiji Area; osm_type=R; osm_id=8402; osm_key=place; osm_value=archipelago; lat=-17.0; lon=179.5; extent=179.0,-16.5,-179.0,-17.5"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **AND** the user types "fiji" into "search-field"
- **AND** the app settles
- **WHEN** the user taps "search-result-1"
- **THEN** the map centre is -17.0, 179.5 within 0.0001°
- **AND** the map zoom is 5 within 0.01

#### Scenario: The fit uses the map's size when the page was opened
- **PLATFORMS** @android @ios
- **GIVEN** the window is 400 × 800 pt
- **AND** Photon's answer for "region" holds the result "name=Region; osm_type=R; osm_id=8401; osm_key=boundary; osm_value=administrative; lat=46.0; lon=8.0; extent=7.5,46.5,8.5,45.5"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **AND** the user types "region" into "search-field"
- **AND** the app settles
- **AND** the device is rotated to 800 × 400 pt with the insets top 0, bottom 0, left 0 and right 0
- **WHEN** the user taps "search-result-1"
- **THEN** the map zoom is 8.14 within 0.01

#### Scenario: On the website the fit uses the map's size when the page was opened
- **PLATFORMS** @web
- **GIVEN** the window is 400 × 800 pt
- **AND** Photon's answer for "region" holds the result "name=Region; osm_type=R; osm_id=8401; osm_key=boundary; osm_value=administrative; lat=46.0; lon=8.0; extent=7.5,46.5,8.5,45.5"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **AND** the user types "region" into "search-field"
- **AND** the app settles
- **AND** the window is resized to 800 × 400 pt
- **WHEN** the user taps "search-result-1"
- **THEN** the map zoom is 8.14 within 0.01

#### Scenario: An entry without an area raises the zoom to 13
- **PLATFORMS** @android @ios @web
- **GIVEN** Photon's answer for "eiger" holds the result "name=Eiger; osm_type=N; osm_id=31664302; osm_key=natural; osm_value=peak; city=Grindelwald; state=Bern/Berne; countrycode=CH; lat=46.5776321; lon=8.0054694"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 10
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **AND** the user types "eiger" into "search-field"
- **AND** the app settles
- **WHEN** the user taps "search-result-1"
- **THEN** the map zoom is 13 within 0.01

#### Scenario: A small area that fits at zoom 13 keeps the current zoom
- **PLATFORMS** @android @ios @web
- **GIVEN** Photon's answer for "pond" holds the result "name=Pond; osm_type=W; osm_id=8403; osm_key=natural; osm_value=water; lat=46.6863; lon=7.8632; extent=7.8622,46.6870,7.8642,46.6856"
- **AND** the stored last view is 46.5935, 7.9091 at zoom 15.5
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **AND** the user types "pond" into "search-field"
- **AND** the app settles
- **WHEN** the user taps "search-result-1"
- **THEN** the map centre is 46.6863, 7.8632 within 0.0001°
- **AND** the map zoom is 15.5 within 0.01

#### Scenario: Coordinates keep a zoom between 13 and 17
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored last view is 46.6863, 7.8632 at zoom 17
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **AND** the user types "46.5935, 7.9091" into "search-field"
- **WHEN** the user taps "search-result-1"
- **THEN** the map zoom is 17 within 0.01

#### Scenario: Coordinates chosen at zoom 5 are shown at zoom 13
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored last view is 46.6863, 7.8632 at zoom 5
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **AND** the user types "46.5935, 7.9091" into "search-field"
- **WHEN** the user taps "search-result-1"
- **THEN** the map centre is 46.5935, 7.9091 within 0.0001°
- **AND** the map zoom is 13 within 0.01

### Requirement: SRCH-29 Clear saved places
The button `Clear saved places` on the Settings page MUST remove every saved place and every saved answer, without asking for confirmation, and the page MUST then show `Saved places cleared` below it; when the removal fails, `Saved places could not be cleared. Try again.` in the same place, the button staying enabled. Map and elevation tiles, regions and settings MUST be kept. Web: when the browser refuses storage, `Saved places cleared` is still shown (WEB-10).

#### Scenario: Clearing removes every saved place and answer without asking
- **PLATFORMS** @android @ios @web
- **GIVEN** the device holds the saved place "name=Eiger; osm_type=N; osm_id=31664302; osm_key=natural; osm_value=peak; city=Grindelwald; state=Bern/Berne; countrycode=CH; lat=46.5776321; lon=8.0054694" received 2.0 days ago
- **AND** the device holds a saved answer for "eiger" around "46.7, 7.9" received 2.0 days ago, listing "N31664302"
- **AND** the stored setting "Coordinates" is "Degrees, minutes, seconds"
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **WHEN** the user taps "clear-saved-button"
- **THEN** the text of "clear-saved-message" is "Saved places cleared"
- **AND** "choice-dialog" is not shown
- **AND** 0 saved places are stored
- **AND** 0 saved answers are stored
- **AND** the setting "Coordinates" is stored as "Degrees, minutes, seconds"

#### Scenario: Clearing keeps the stored tiles
- **PLATFORMS** @android @ios
- **GIVEN** the device holds the saved place "name=Eiger; osm_type=N; osm_id=31664302; osm_key=natural; osm_value=peak; city=Grindelwald; state=Bern/Berne; countrycode=CH; lat=46.5776321; lon=8.0054694" received 2.0 days ago
- **AND** the map tile "11/1068/722" is stored, received 60 s ago with the headers "Cache-Control: max-age=604800"
- **AND** the elevation tile "12/2137/1445" is stored, received 60 s ago with the headers "Cache-Control: max-age=604800"
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **WHEN** the user taps "clear-saved-button"
- **THEN** the text of "clear-saved-message" is "Saved places cleared"
- **AND** the map tile "11/1068/722" is stored
- **AND** the elevation tile "12/2137/1445" is stored

#### Scenario: A failed removal shows the failure and keeps the button enabled
- **PLATFORMS** @android @ios @web
- **GIVEN** the device holds the saved place "name=Eiger; osm_type=N; osm_id=31664302; osm_key=natural; osm_value=peak; city=Grindelwald; state=Bern/Berne; countrycode=CH; lat=46.5776321; lon=8.0054694" received 2.0 days ago
- **AND** the app is launched
- **AND** the saved places cannot be removed
- **AND** the user taps "settings-button"
- **WHEN** the user taps "clear-saved-button"
- **THEN** the text of "clear-saved-message" is "Saved places could not be cleared. Try again."
- **AND** "clear-saved-button" is enabled

#### Scenario: On the website clearing without storage still reports success
- **PLATFORMS** @web
- **GIVEN** the browser refuses storage for the site
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **WHEN** the user taps "clear-saved-button"
- **THEN** the text of "clear-saved-message" is "Saved places cleared"
