# Sunshine — Product Specification

Draft 0.30, product part: what Sunshine does and the limits it works within, without rules on how it is built and tested. Draft 0.17 brought the screens in line with the design that Q approved on 25 December 2026. Draft 0.18 makes the button for sun and shade a switch, as Q decided on 26 December 2026. Draft 0.19 gives the sources and licences their own page and adds the longest pause and the tiles of the altitude to the debug box, as Q approved on 27 December 2026. Draft 0.20 fades the last ridge as soon as the map moves, takes the length of the sun line from the design, makes the information panel as wide as the map beside an open page, and measures the longest pause only while its switch is on, as Q approved on the same day. Draft 0.21 lets the overlay read coarser heights near its cells below map zoom 12, and asks for 97.5 % right cells there, as Q approved on 28 December 2026. Draft 0.22 asks the place search for the local names, shows a large place at map zoom 12 at least, and leaves the county out of a result, as Q approved on the same day. Draft 0.23 lets the map go to the user's position by itself once it is known, corrects a rough one, zooms in where sun and shade couldn't show, and keeps the last view out of the phone's backup, as Q approved on 29 December 2026. Draft 0.24 gives offline regions names that can be changed and lets a tap show them on the map, stores their map images up to tile zoom 16, says what a download costs in storage and time, shows their tiles at once however old they are, and lets Android run a download as a job that the user has started, as Q approved on the same day. Draft 0.25 gives every touch from the sun's path down to the hours to the time, and makes the sun line shorter the higher the sun stands, as Q asked on the same day. Draft 0.26 lets the headline say shade, not night, from sunrise to sunset, as Q decided on 30 December 2026. Draft 0.27 adds the slope at the crosshair and the angle at which the sun meets it, as Q approved on 1 January 2027. Draft 0.28 adds the Swiss winter map as a second map: how to choose it, where it ends, its server and that server's limits, as Q approved on the same day. Draft 0.29 adds the ski routes over either map: their switch, where they are unknown, and their place in the order of the map, as Q approved on the same day. Draft 0.30 names an address of contact in the requests of the phone apps, as Q decided on 2 January 2027.

## 0 About this spec

Sunshine has three implementations: a website, an Android app and an iOS app. Q is the product owner.

The spec has four parts. Sections 1 to 3 describe the product and its behaviour. Section 4 sets the performance guardrails. Section 5 states the limits that the outside world sets. Section 6 adds what differs per platform.

### 0.1 What binds

**GEN-1 Source of truth.** This spec says what Sunshine does. The approved cases in `spec/cases/`, which read the pinned test data in `spec/testdata/`, give expected values for its calculations. Only the product owner approves changes to the spec, the cases and the test data. Where a case disagrees with this spec, the spec applies, and the product owner is told. A platform's rule in section 6 applies on its platform where it differs from sections 1 to 5. Where an example and the text of a rule disagree, the example applies.

**GEN-2 Outcomes, not means.** The spec states results, bounds and properties. How an implementation reaches them is open: languages, libraries, architecture, algorithms, caches, scheduling, tuning constants, layout arithmetic and styling. A SHOULD that names a means is advice; the result it serves is the requirement.

**GEN-3 Open details.** A detail that the spec does not fix, within the bounds a requirement states, is open. It is decided in the spirit of the spec ("what would Q do?"), and the same way for all three implementations, so that they look and read the same.

### 0.2 Conventions

- MUST, MUST NOT, SHOULD and MAY are used as in RFC 2119.
- A rule starts with a bold id and title and is cited by its id. Ids are stable; a removed rule's id is retired and never reused.
- "(apps)" marks a rule for Android and iOS only, "(web)" a rule for the website only. "Web:" starts a sentence that says what the website does instead, as opposed to the apps.
- Text in backticks is shown exactly as written; a platform's native dialog may show it in the platform's letter case. Where the spec gives only the meaning of a text, GEN-3 applies.
- Sizes are in pt: dp on Android, pt on iOS, CSS px on the web, at the default text size.
- Numbers ignore the device's locale: ASCII digits, `.` as the decimal separator, no thousands separator except `'` in Swiss coordinates, `-` as the minus sign. A space separates a number from its unit, `%` included, but not from `°`, `′` and `″`. Times are 24-hour `HH:mm`.
- "Rounded" means rounded half away from zero, unless a rule says otherwise. Times shown to the minute are rounded to the nearest minute.

## 1 Product

Sunshine shows where and when the sun actually shines, with mountains and valleys taken into account. Most sun apps give the astronomical sunrise, which assumes a flat horizon; in an Alpine valley the sun may appear hours later. Sunshine traces the real terrain horizon from elevation data and tells the user when the sun clears it, at the crosshair and as a sun-and-shade map of the whole screen.

The users are hikers planning trips in the Alps. The app works wherever its data sources have coverage, but it is designed and tested for the Alps.

### 1.1 Principles

**PRIN-1 Clear sky, bare ground.** "Sun" means the sun's direct light under a clear sky, blocked only by terrain. Clouds, weather, buildings and trees are not considered.

**PRIN-2 Honest results.** A value that is missing is shown as unknown, and a value that is being computed is shown as loading. Missing data is never replaced by a default, and a result of another place or time is never shown in place of one that is loading. Partial results never look complete.

**PRIN-3 Never in the way.** Input is never blocked. There is no loading screen, no spinner over content and no dialog that waits for a computation. Long work runs in the background while the map stays responsive.

**PRIN-4 Light on free servers.** The data comes from free public servers. The app requests only what it needs, keeps what it fetched (apps), and stays within the limits of section 5.

**PRIN-5 Private.** No tracking, no accounts, no analytics. The user's position never leaves the device.

**PRIN-6 One product.** The three implementations behave, read and look the same. Native controls, such as date pickers and permission dialogs, follow each platform's conventions.

**PRIN-7 English.** All text is English and the same on every device. Formats ignore the device's locale.

### 1.2 Non-goals

Weather and clouds; sharing; routes, tracks, waypoints and bookmarks of the user; accounts; other languages; a dark appearance; notifications other than the progress of a region download.

## 2 The calculations

This section defines what the app computes. The cases in `spec/cases/` check the calculations within the tolerances given here.

### 2.1 Positions, earth and map

**EARTH-1 Positions.** Positions are WGS84 latitude and longitude in decimal degrees, north and east positive. Heights are metres above sea level, as the elevation data gives them.

**EARTH-2 Map limits.** The map is Web Mercator and ends at latitude ±85.0511287798°, where Web Mercator's square world, and with it every tile source, ends. A centre beyond that, such as a stored view, moves to the nearest valid latitude. Past the limit no tile is requested and elevation is unknown.

**EARTH-3 Earth model.** The earth is a sphere of radius 6371 km, its mean radius; within 150 km this changes horizon angles by less than 0.001° against the ellipsoid. Distances and rays follow great circles. Over a distance d, the line of sight to terrain drops by d²·(1 − k)/(2R), with the terrain refraction coefficient k = 0.13, the standard value of geodetic surveying since Gauss; the real value varies with the weather. This k applies to terrain only, not to the sun.

**EARTH-4 Map zoom.** At map zoom z the world is 512·2^z pt wide. One pt at latitude φ then covers 2π · R · cos φ / (512 · 2^z) on the ground, with the R of EARTH-3. The map zoom runs from 5 to 17 and may be fractional. The tiles of OpenTopoMap are shown at tile zoom min(17, z + 1 rounded half up). Those of the Swiss winter map are shown one tile zoom finer, at min(19, z + 2 rounded half up), because its names would otherwise be too large on a phone. The ski routes (VIEW-16) are shown at the tile zoom of OpenTopoMap.

### 2.2 Terrain

**TERR-1 Elevation data.** The elevation source is Mapterhorn (SRC-1), DEM zooms 10 to 14. A pixel holds the height at its centre: height = R·256 + G + B/256 − 32768 m, from the exact RGB values. Tiles are decoded without colour conversion, premultiplied alpha or resampling. Pixel centres lie at whole global pixel coordinates: at DEM zoom n, with N = 512 · 2^n, a position is at x = (λ + 180) / 360 · N − 0.5 and y = (1 − ln(tan φ + 1 / cos φ) / π) / 2 · N − 0.5. A height between pixel centres is the bilinear interpolation of the four surrounding ones, across tile borders and the 180° meridian. A tile that does not decode, is not 512 × 512 px, or holds a height below −1000 m or above 15383.5 m is unavailable.

**TERR-2 Missing tiles.** A 404 at zoom 13 or 14 means "not published": the whole tile is replaced by the next coarser published zoom, down to zoom 12, resampled bilinearly at its pixel centres. A 404 at zoom 12 or coarser means open sea: the height there is 0 m. This is the only case in which a missing tile stands for a value. Any other failure makes the tile unavailable, with no fallback. A height that needs an unavailable tile is unknown.

**TERR-3 Altitude.** The altitude at a position is read at zoom 12. Against swissALTI3D (2 m grid), it is within ±1 m where the slope is below 10°, ±2 m at 10–30°, ±3 m at 30–45° and ±10 m above; on summits it is between 10 m below and 1 m above the reference.

**TERR-6 Slope.** The slope at a position is how steep the ground is, as its angle to the horizontal, and the azimuth in which it falls. It is calculated at zoom 12 from the heights one pixel to the west, east, north and south of the position, so over about 26 m in the Alps. If one of them is unknown, the slope is unknown. In each of the two test areas (`ref-84`, `ref-85`), at 93 % or more of the points, it agrees with swisstopo's map of slopes over 30° on whether the ground is that steep.

**TERR-4 Horizon.** The horizon of a position is, for each of 1440 azimuths (every 0.25°), the largest elevation angle atan((h − h\_eye − d²(1 − k)/(2R)) / d) of the terrain along the great circle, for distances d from 5 m to 150 km. The horizon is seen from the ground itself, not from eye level: h\_eye is the ground height at the position, read at zoom 14. Only bare ground counts. The terrain is read at a zoom that depends on the distance; the overlay reads it the same way around the visible area, but below map zoom 12 it takes zoom 13 in place of 14, for h\_eye as well:

| Distance | Zoom |
| --- | --- |
| below 1.5 km | 14, falling back as TERR-2 says |
| 1.5 to 6 km | 12 |
| 6 to 25 km | 11 |
| 25 to 150 km | 10 |

Where the data is complete, each azimuth is within ±0.05° of this definition. Any method that gives the same sunshine as the full profile is allowed, such as stopping where the sun can never be. Between grid azimuths, angles are interpolated linearly.

**TERR-5 Incomplete horizon.** Where data is missing along a ray, the ray goes on past the gap. The direction then has a lower bound, the largest angle of the terrain that is available, and an upper bound, the largest angle that terrain rising to the height bound H could reach where data is missing. H is 4810 m for positions within 35–72° N and 25° W–35° E, and 8849 m elsewhere. A direction is complete when its upper bound is at or below its lower bound. Between grid azimuths, a direction is complete only if both neighbours are; its upper bound is the larger of theirs. Where the ground height at the position itself is unknown, there is no horizon.

### 2.3 The sun

**SKY-1 Sun position.** The sun's azimuth (0° north, clockwise) and geometric elevation h are those of its centre for an observer at sea level. They are within ±0.2° and ±0.1° of NOAA's solar position algorithm, computed on the device without network.

**SKY-2 Apparent elevation.** For h > 0, the apparent elevation is h plus Sæmundsson's refraction, 1.02 / tan(h + 10.3 / (h + 5.11)) arcminutes; for h ≤ 0 it is h. Every comparison with terrain uses the apparent elevation of the sun's upper edge, which is the apparent elevation of its centre plus 0.266°. This simple model starts sunshine 3 to 5 minutes late, and ends it as early, where the terrain horizon is at or below 0°; this is an accepted limitation, the same in every feature.

**SKY-3 Sun events and day length.** The sun is above the horizon while its geometric centre is at or above −0.833°. Civil dawn is where the centre rises through −6°, civil dusk where it sets through −6°. The day's events are the first civil dawn, sunrise, sunset and civil dusk within the selected day (CLOCK-3), for sea level without terrain, within ±2 min. An event that does not occur that day is absent. Day length is the total time above the horizon within the day, within ±2 min.

**SKY-4 Night.** It is night while the sun's upper edge is at or below 0° (apparent). At night every point is in shade (LIGHT-1), and no terrain is read.

### 2.4 Sunshine

**LIGHT-1 Sunshine state.** At an instant, a position is:

- in sun when the sun's upper edge is above 0° and above the horizon in the sun's direction (above the upper bound, where the horizon is incomplete);
- in shade when the upper edge is at or below 0°, where it is night (SKY-4), or at or below the horizon (at or below the lower bound);
- unknown when the upper edge is above 0° and either lies between the bounds or there is no horizon.

**LIGHT-2 Sun periods.** The sun periods of a day are its maximal intervals of sun, in order. Each boundary is within 10 s of the state change of the app's own horizon. Every period and every gap of 1 min or more is found; shorter ones MAY be missing. The periods are unknown if there is no horizon, or if the state is unknown at any instant of the day at which the upper edge is above 0°.

**LIGHT-3 Accuracy on real terrain.** Against a reference computed from finer data, every period boundary is within 5 min. A period or a gap shorter than 5 min may be missing on either side. Documented sunless seasons of Alpine villages are reproduced.

**LIGHT-4 Sun on the slope.** While a position is in sun (LIGHT-1), the sun on the slope is the angle between the direction to the sun's centre, at its apparent elevation (SKY-2), and the ground as TERR-6 gives it: 90° when the sun meets the ground head-on, 0° when it grazes it. Where the calculation gives less than 0° although the position is in sun, the angle is 0°.

### 2.5 Time

**CLOCK-1 Time zone.** Every time shown or entered is wall-clock time in the device's time zone as it was when the app started or last returned to the front (web: the browser's zone). Times are never converted to the zone of the location. A change of zone takes effect when the app next returns to the front, or at the next launch; the selected time stays the same instant.

**CLOCK-2 Selected time.** The selected time is one instant, to the minute. A wall-clock time that a clock change skips moves forward by the gap; a time that occurs twice means its first occurrence.

**CLOCK-3 Selected day.** The selected day runs from 00:00 of the selected date up to 00:00 of the next date, on the real timeline: 24 hours, or 23 or 25 on a day with a clock change. Where a clock change skips 00:00, the day starts at the first instant after the gap (CLOCK-2). Every result "of the day" uses exactly this window.

**CLOCK-4 Steps.** A step size s is 5, 10, 15, 20 or 30 min. The steps of a day are its start plus k·s, for every k·s shorter than the day. A time rounds to the nearest step by real time; an exact half goes to the later step, and a time after the last step goes to the last step.

### 2.6 Coordinates and distances

**EARTH-5 Coordinate formats.** Positions are shown in one of three formats:

| Format | Example | Rule |
| --- | --- | --- |
| `Decimal` | `46.6863° N, 7.8632° E` | 4 decimals |
| `Degrees, minutes, seconds` | `46°49′05.5″ N, 8°13′39.0″ E` | tenths of an arcsecond, with carries |
| `Swiss grid LV95` | `2'632'479, 1'170'652` | east, north in whole metres (half up), by swisstopo's approximate formulas |

The hemisphere letter follows the rounded value; a value that rounds to 0 gets N or E. LV95 is used only within 45.81–47.81° N and 5.95–10.50° E; elsewhere `Decimal` is shown.

**EARTH-6 Distances.** Distances to places are great-circle distances on the sphere of EARTH-3.

## 3 Behaviour

### 3.1 Screens and navigation

**VIEW-1 Screens.** The app has a map screen and the pages `Settings`, `Search`, `Custom resolution`, `Sources and licences` and, in the apps, `Offline maps`. On narrow windows a page fills the window and replaces the map while it is open. On wide windows `Search` opens over the map at the search pill, and the other pages open in a panel beside the map, which stays usable. Besides these, the app shows only dialogs (date, clock, a setting's choices, a deletion's confirmation, etc.) and short notices.

**VIEW-2 Navigation.** The Settings button opens `Settings`; the search pill opens `Search`. `Settings` leads to `Offline maps`, `Custom resolution` and `Sources and licences`. Back goes up one level; the on-screen back arrow, or the close button of a panel beside the map, and the platform's back always do the same. Back on the map leaves the app as the platform does (Android: ANDROID-3). Links open in the external browser (web: a new tab) and leave the app as it was.

**VIEW-3 Returning to the map.** Coming back from a page shows the map as it was left, apart from what a changed setting, a chosen search result or a chosen region (REG-6) changes. `Search` works on the map area that was visible when it was opened, `Offline maps` on the one visible when `Settings` was opened, or, on wide windows, on the one visible now.

**VIEW-4 Nothing is lost.** Rotating the device or resizing the window loses nothing the user chose or typed. Only the layout and the visible area adapt. (apps) When the system ends the app in the background, its return restores the screen, camera, time, overlay choice, the area of an open page and an open settings dialog; the search field is then empty and focused, unsaved custom values are lost, the location button is idle, and overlays may be computed again. Such a return is not a launch.

**VIEW-5 Launch.** Every launch (web: every page load) opens the map screen at the `Start at` view (VIEW-9), at the current time, and with the chosen map, the ski routes, the overlay, the details and the first-run hint as stored (STATE-4).

### 3.2 The map screen

**VIEW-6 Map.** The map is OpenTopoMap or the Swiss winter map (VIEW-14), full screen, edge to edge, always north up and flat; rotation and tilt gestures do nothing. Drag pans and pinch zooms, between map zoom 5 and 17. A double tap zooms in by one level about the tapped point. A single tap centres the map on the tapped point without changing the zoom. While a map tile loads, an enlarged tile of a lower zoom MAY stand in. A map tile that is not available stays blank in the colour Fog. (apps) Where a tile of OpenTopoMap of zoom 17 is not available but the one of zoom 16 is stored, that one stands in for it, enlarged. Everything that needs no network keeps working without it.

**VIEW-7 Crosshair and selected location.** A crosshair stands at a fixed place of the map view: in the middle from side to side, and high enough that the information panel never reaches it while the details are collapsed. It does not move when the panel changes its height. The position under it is the selected location, which this spec also calls the map centre. To centre the map on a point is to bring that point under the crosshair. The selected location changes only when the camera moves: by a gesture, a tap, centring on the user's position, the start view, a chosen search result or a chosen region.

**VIEW-8 Moving and at rest.** The camera is at rest when nothing moves it any more, at the latest 300 ms after its last move. While it moves, the coordinates, the sun's position, the sun line, the altitude and the slope follow every frame. The horizon, the sun periods, the ridge and the overlay start only at rest; no elevation tile is requested for them while the camera moves.

**VIEW-9 Start view.** The setting `Start at` chooses the view at launch:

- `Last view` (default): the centre and zoom of the last view, stored at the latest when the app goes to the background or opens a page, and kept across restarts and updates; the Alps overview if there is none or it is invalid.
- `Alps overview`: 46.8182° N, 8.2275° E at map zoom 10.
- `My location`: the last view, with the location button waiting for a position as after a tap (POS-1). Without permission, with location off or without a fix, the map stays where it is, silently, without a dialog and without a notice.

**VIEW-10 Floating elements.** Controls float over the map, inside the safe area:

- the search pill, which shows the crosshair's coordinates in the `Coordinates` format, updated every frame and never cut off, with the Settings button in it or, on wide windows, in the column of buttons.
- the attribution line (VIEW-13), always.
- the notices, all in one place under the attribution line: the overlay's notice while `Sun & shade` is on, the offline notice (STATE-2), the notice of the winter map (VIEW-15), the one of the ski routes (VIEW-17), short notices such as those of the location button, and the slowed notice (STATE-2).
- a card in the same place: the first-run hint (VIEW-12) or the map information (VIEW-13).
- the overlay switch (OVL-1), the location button (3.6) and the button `Map layers` (VIEW-14), always.
- the altitude and the slope at the crosshair (INFO-1, INFO-12).
- the debug box, while a debug switch is on (CFG-4).
- the information panel (3.4).

There are no zoom buttons, compass, scale bar or provider logo. Notices never block the map.

**VIEW-11 Layout.** The information panel is docked to the bottom edge and as wide as the window, or as the map while a page is open beside it (VIEW-1). All other controls stand at the top, because the panel's upper edge changes with the place and the day: the search pill, the notices and the cards at the left, the buttons at the right, in a column; on a phone on its side, the location button stands beside the switch. The crosshair and a margin around it are kept clear. When room runs short, elements give way in this order: the debug lines, then a card scrolls, then the first-run hint hides. The search pill, the buttons and the offline notice never give way; only in a very low window may they come close to the crosshair. Text wraps and is never cut off. A hidden card keeps its state.

**VIEW-12 First-run hint.** From the first launch until the user taps `Got it`, a card shows `Drag the map to choose a place. Drag the sun to choose the time.` and `Got it`. It is not modal. `Got it` dismisses it for good.

**VIEW-13 Attribution.** The map screen always shows a line with the sources of what it shows: `© OpenStreetMap, OpenTopoMap, Mapterhorn`, or `© swisstopo, Mapterhorn` with the Swiss winter map. While the ski routes are on, the line also names `swisstopo`, unless it does so already, and `SAC`, both before `Mapterhorn`: `© OpenStreetMap, OpenTopoMap, swisstopo, SAC, Mapterhorn`, or `© swisstopo, SAC, Mapterhorn`. (apps) While offline, the Swiss winter map has OpenTopoMap under it (VIEW-15), and the line is `© swisstopo, OpenStreetMap, OpenTopoMap, Mapterhorn`, or with the ski routes `© swisstopo, OpenStreetMap, OpenTopoMap, SAC, Mapterhorn`. The line is a button named `Map information`: a tap opens the information card, and a tap on the line or on the map closes it; taps on the card or its links do not. The card shows the lines of SRC-2 for the same sources with their links, and the legend: a row `Shade` with a swatch of Shade (LOOK-1), and a row `Unknown` with the hatching (LOOK-3). While it is open, it stands in the place of the first-run hint. It scrolls where room is short (VIEW-11).

**VIEW-14 Choice of the map.** The button `Map layers` opens a card named `Map` with the choice between `OpenTopoMap`, the default, and `Swiss winter map`, with the switch `Ski routes` (VIEW-16), and with `Close`. A choice takes effect at once and leaves the card open. The place, the zoom, the time and the overlay stay as they are. Online and offline, the button works the same.

**VIEW-15 Where the winter map ends.** The Swiss winter map covers Switzerland and a part of the land around it, which gets smaller the finer its tiles are. Where it has no picture at the tile zoom shown, the map is blank in the colour Fog, never white, and its server is not asked. While the crosshair lies there, the notice `No Swiss winter map here` shows with the action `OpenTopoMap`, which chooses that map. The tiles from zoom 17 on end at the border of Switzerland and Liechtenstein: beyond it, and up to 600 m before it, the tiles of zoom 16 show in their place, enlarged. (apps) While offline, the stored tiles of OpenTopoMap show wherever no tile of the winter map is stored.

**VIEW-16 Ski routes.** The switch `Ski routes` shows the ski routes of swisstopo and the Swiss Alpine Club SAC over the chosen map, and over sun and shade. They are off at the first launch and then stay as the user left them (STATE-4). A change takes effect at once and leaves the card open, and the place, the zoom, the time, the map and the overlay stay as they are. While the switch is off, no tile of the routes is requested; (apps) only an old one that was shown before may still be renewed (NETW-5).

**VIEW-17 Where the ski routes are unknown.** Where the routes are missing, the map looks as if there were none. So they are hatched as unknown (LOOK-3) where no data of them exists and where their tile failed, and the map stays visible between the stripes. Data exists in every field of 8.75 × 6 km of the Swiss grid that touches Switzerland or Liechtenstein or holds a route; elsewhere, the server is not asked. While the switch is on, one of these notices shows, the first that applies:

- `No ski route data here`, while the crosshair lies where no data exists;
- `Ski routes unavailable`, while a tile on the screen has failed, also offline;
- `Loading ski routes …`, while a tile on the screen has been on its way for more than 1 s.

### 3.3 The selected location

**INFO-1 Altitude.** Beside the crosshair stands its altitude, `<m> m`, in whole metres. It shows `…` while it is being determined, and `unknown` when a tile it needs is unavailable. Its accessible name is `Altitude` with the value. With the tiles in memory, it changes in the same frame as the crosshair. Elevation tiles are fetched only when needed. The altitude is determined again when the location changes (a zoom alone changes nothing) and when the network returns; an unknown altitude becomes known within 5 s of the network returning, if its tiles can now be fetched.

**INFO-12 Slope.** After the altitude stands the slope (TERR-6): the steepness in whole degrees and the 8-point compass direction in which the ground falls, such as `23° E`. A steepness that rounds to 0° stands without a direction, `0°`. Its accessible name is `Slope` with the value. It shows `…` and `unknown`, follows the crosshair and is determined again as INFO-1 says for the altitude. While both are loading or both are unknown, one `…` or `unknown` is enough for the eye.

**INFO-2 Horizon of the crosshair.** The horizon is computed when the camera comes to rest at a new location, and again on the network's return if it was incomplete or the ground height was unknown. A change of zoom, date or time does not compute it again. A recently computed complete horizon of the same location MAY be reused.

### 3.4 Time and sun information

**INFO-3 Information panel.** The information panel is always shown. Its upper part is the ridge with the sun's path (INFO-5). Below it, top to bottom: the hours; the headline (INFO-7) with the details button; the sun periods (INFO-8); when expanded, the details; and a row with the date button, the time button and `Now`, which stays in place while the rest scrolls. On wide windows the headline, the sun periods and the buttons share one row. On a typical phone with the details collapsed, the panel fits without scrolling. The panel's upper edge is the ridge itself: above it the map is visible and can be used, except at the sun and its time.

**INFO-4 Date and time.** The date button shows `<Day> <d> <Mon>`, with the three-letter English weekday and month, and the year only if it is not the current year: `Sun 21 Dec`, `Sun 21 Dec 2025`. The time button shows `HH:mm`, followed by the UTC offset (`UTC`, `UTC+1`, `UTC+5:30`) on a day whose offset changes. Tapping the date button opens the platform's date picker, which offers at least 2000-01-01 to 2100-12-31; `OK` sets that date and keeps the wall-clock time. Tapping the time button opens a 24-hour clock picker; `OK` sets that wall-clock time on the selected date, and `OK` on an unchanged time keeps the instant, also a second occurrence. Any other way of closing a picker changes nothing. At launch, and after `Now`, the selected time is the current time truncated to the minute; it does not follow the clock.

**INFO-5 Ridge and sun's path.** The ridge shows the terrain horizon (TERR-4) in the sun's direction, over the time of the selected day from shortly before sunrise to shortly after sunset. The sun's path shows the elevation of the sun's upper edge over the same time and at the same scale, so that the sun stands above the ridge exactly when it shines at the crosshair. The scale is the same for the ridge and the path; it shrinks on days and at places where they would rise too high (VIEW-7). The path is drawn in Sun while the crosshair is in sun, and dotted otherwise. Hour labels, `0` to `23`, stand below at the real instants of the wall-clock hours, as many as fit; a day with a clock change lacks or repeats an hour. Where the sun does not rise or does not set on the selected day, the panel shows the whole day.

The sun stands on its path at the selected time, with the time as a label `HH:mm`. Every touch of the ridge, the path, the hours and all between them is for the time, up to 24 pt around them, and none of it moves the map. Dragging the sun selects the step nearest to it. A drag that begins elsewhere brings the sun to the finger and then takes it along, and a tap there selects the step nearest the tapped point. A gesture that the system takes for itself, such as the way back at the edge, leaves the time as it was. A time between steps is shown at its exact position. A time outside the shown span, at night, puts the sun at the nearer end; the clock picker reaches every time of the day. For assistive technology the sun is one adjustable control, `Time of day`, with the value `HH:mm` and the actions `Earlier` and `Later`, one step each, which also reach the night. The step is 5 min with the overlay off, and the resolution's step (OVL-9) with `Sun & shade`. While `Sun & shade` is on, the selected time is always on a step.

**INFO-6 Loading and unknown.** From the moment the camera leaves the last resting place until the horizon of the new one is ready, the ridge of the last place is faded and the path is dotted throughout. After a launch there is no ridge until then. A change of zoom, date or time alone never does this, because the horizon is known. In directions where the horizon is missing or incomplete (TERR-5), a flat band with the hatching (LOOK-3) stands in place of the ridge.

**INFO-7 Headline.** The headline says what holds at the crosshair at the selected time, and until when:

| State at the crosshair | Headline |
| --- | --- |
| sun | `In the sun until <HH:mm>` |
| shade, sun above the horizon (SKY-3), more sun later that day | `In shade until <HH:mm>` |
| shade, sun above the horizon, no more sun that day | `In shade until sunset` |
| shade, sun above the horizon, on a day without sun | `In shade all day` |
| sun below the horizon, before a sunrise of that day | `Night until <HH:mm>`, the sunrise |
| sun below the horizon, otherwise | `Night` |
| unknown | `Sun times unknown` |
| not computed yet | `Sun …` |

The rows of the shade also hold in the few minutes after sunrise and before sunset in which the sun's upper edge is still at or below 0° (SKY-2). It wraps and is never cut off. A time carries its UTC offset when that differs from the selected time's.

**INFO-8 Sun periods.** Below the headline stand the day's sun periods at the crosshair: `Sun 10:09–14:51, 15:11–15:52`, or `No sun on this day`. The line stays the same while only the time changes. It is empty while the location changes and while computing, and says `The height data for this place is missing.` when the periods are unknown. A period that runs to the end of the day ends at `00:00`. A time carries its UTC offset when that differs from the selected time's. The line updates at rest, on a change of date, and when the network returns after an unknown or incomplete result. It wraps, never inside a period, and is never cut off.

**INFO-9 Details.** The details show, as label and value: `Slope` (INFO-12) and `Sun on slope` (LIGHT-4, in whole degrees: `32°`; `none` in shade and at night, also where the slope is unknown; otherwise `unknown` when the sunshine state or the slope is unknown, and `…` while either is being determined), `Sun in total`, the sum of the sun periods, and `Day length` (`<h> h <m> min`), `Sun height` (the apparent elevation, one decimal: `23.4°`), `Direction` (the azimuth in whole degrees, 360 shown as 0, and the 8-point compass direction: `127° SE`), `Sunrise`, `Sunset`, `First light` and `Last light` (the civil dawn and dusk; `HH:mm`, with the UTC offset where it differs from the selected time's, or `none this day`), then `Sun above the horizon all day` or `Sun below the horizon all day` where neither sunrise nor sunset occurs, then `Time zone` with the zone's IANA id. All but the slope, `Sun on slope` and `Sun in total` are astronomical (SKY-3), for the crosshair and the selected day and time. The details are collapsed at the first launch and remember their state.

**INFO-10 Sun line.** A line from the crosshair points towards the sun's azimuth, north up. Its length shows how high the sun stands, as on a map of the sky with the zenith in the middle: 120 pt with the sun at 0° (160 pt on wide windows, 70 pt on a phone on its side), and evenly shorter with its apparent elevation, down to 24 pt. It stops before any control. At night there is none. It is solid in sun, dashed in shade, and dotted when unknown or not computed yet.

It ends in a sun symbol, a disc with an Ink edge, so that the line explains itself. The disc, here and on the sun's path, is filled Sun in sun, empty in shade, filled Night at night, hatched (LOOK-3) when unknown and Fog when not computed yet.

**INFO-11 Following input.** The sun's position, the details and the sun line follow the location and time continuously. Intermediate inputs may be skipped; the final values always belong to the last input.

### 3.5 Sun & shade overlay

**OVL-1 Switch.** A switch named `Sun and shade` turns the overlay `Sun & shade` on and off. A tap anywhere on it is enough. It shows which of the two holds, and shows it to assistive technology as a switch. The overlay is off at the first launch and then stays as the user left it (STATE-4). While it is off there is no overlay, no notice of it and no work or tile request for it.

**OVL-2 Zoom.** Below map zoom 11, `Sun & shade` draws and computes nothing, and the overlay's notice says `Zoom in to see sun and shade`.

**OVL-3 Cells.** At zoom 11 or more, the overlay covers the whole map view, the parts behind controls included, with square cells no larger than the resolution's cell size (OVL-9). Each cell is in sun, in shade or unknown, decided at one point in it by LIGHT-1. All cells of an overlay use the sun's position at the centre of the map view at one instant, at most 2 min from the selected time.

**OVL-4 Accuracy.** At zoom 12 and more, at least 99.5 % of the cells agree with the sunshine state at their point (LIGHT-1, with the overlay's sun); from zoom 11 up to 12, at least 97.5 %, because the overlay reads coarser heights there (TERR-4). At the crosshair, the information panel is authoritative; the overlay may differ from it within one cell of a shadow edge.

**OVL-5 Appearance.** The overlay is fixed to the terrain and drawn above the map tiles, and under the ski routes (VIEW-16) and the position dot. Shade is tinted Shade, sun is left clear, and unknown is hatched (LOOK-3), at the `Overlay opacity` (default 60 %). Cell edges are crisp. Changing the opacity computes nothing again. The legend of `Shade` and `Unknown` is in the information card (VIEW-13).

**OVL-6 When it is computed.** The overlay of the selected time is computed when the camera comes to rest (a window resize included), when the time, date or resolution changes, and when the network returns while a shown cell is unknown. A newer cause cancels the running computation. Until its replacement is ready, the previous overlay stays, moving and scaling with the map; parts that no overlay covers stay clear. `Computing sun and shade …` shows while part of the view lacks the overlay of the selected time at the current resolution. While the sun is dragged, intermediate steps may be skipped, but the final one is always shown.

**OVL-7 The whole day.** Once the selected time is shown, the app computes the other steps of the selected day in the background, nearer steps first, without slowing the map or the selected time. Scrubbing to a ready step shows it at once, without a notice. A change of time within the day does not restart this work. It stops when the overlay is switched off or the date, the resolution or the resting area changes; computed steps are kept. Leaving the app keeps them, and the work goes on as far as the platform allows.

**OVL-8 Kept days.** While the app runs, it keeps computed days, partial ones included, by area, date and resolution. Selecting one again shows its steps at once and computes only what is missing. The day being shown is never dropped. A day with unknown cells is computed again when it is shown while online. After a pan, cells of a kept day of the same date and resolution may be reused, but never from a lower zoom; seams show neither gaps nor double tint. Kept days need not survive a restart.

**OVL-9 Resolutions.** The setting `Shade resolution` sets the cell size and the time step:

| Resolution | Cell | Step |
| --- | --- | --- |
| `Fast` | 4 pt | 10 min |
| `Normal` (default) | 2 pt | 5 min |
| `Detailed` | 1 pt | 5 min |
| `Custom` | 1 to 8 pt | 5, 10, 15, 20 or 30 min |

`Custom` starts at the values of `Normal`, which its page, `Custom resolution`, changes with two sliders. A change computes the day again, the selected time first; the old overlay stays until then.

### 3.6 My location

**POS-1 Location button.** The location button is always on the map screen, online or offline. It is idle (icon `location_searching`), waiting while it waits for a position (the same icon, pulsing), or ready while a fresh position is known (icon `my_location`); it turns idle again when the position gets old. At launch it is idle, or waiting with `Start at` `My location` (VIEW-9). A fresh position makes it ready from every state, also one that arrives without a tap (POS-4). A tap while it is ready centres the map on the latest position, at once. A tap while it is idle makes it wait, and the first fresh position then centres the map by itself. The waiting has no limit in time. It ends without a move when the user taps the button, moves the map, chooses a search result or a region, when a page covers the map, when the app goes to the background, and when no position can come (POS-2, SITE-5).

**POS-6 Going to the position.** The move keeps the zoom where the overlay shows (OVL-2); further out it zooms in to 13. The first position is often rough. After a move to one with an accuracy above 100 m, the map moves again, within 30 s of the first move, to each position that is at least twice as accurate as the last one it moved to, until that one is within 100 m. What ends the waiting (POS-1) also ends this correction, except that a tap goes to the latest position and starts it anew. The map moves to the user's position in no other way. The time and the overlay stay as they were.

**POS-2 Permission.** The app asks for location access only on a tap of the button or when the user chooses `Start at` `My location`; never at launch and never for background use. It offers precise and approximate access. When the user allows access in the dialog a tap opened, that tap goes on as a tap with access. When access is refused for good, a tap shows `Location access is off for Sunshine.` with a `Settings` action that opens the app's system settings. When the device's location is switched off, a tap shows `Location is switched off.` with a `Settings` action that opens the location settings (iOS: the app's page, APPLE-2). With approximate access only, each tap also shows `Approximate location only. Allow precise location for your exact position.` With approximate access the app uses a position as the platform gives it, which the platform may place up to 0.04° in latitude and in longitude from the device's own (about 3 to 4.5 km in the Alps); a tap centres the map there. A refusal in the dialog that a tap opened shows no notice; the next tap does. A withdrawn access removes the dot without a notice, as soon as the app learns of it. `My location` stays selected for `Start at` whatever the answer; while access is missing, Settings notes `Location access is off: the map opens at the last view.`

**POS-3 Notices.** Location notices are short and non-blocking, with one text and at most one action. Each stays at least 8 s, or until the user acts while a screen reader is on. A new notice replaces the old one. Web: no action; the notice is announced as a status message.

**POS-4 Position dot.** While access is allowed and the map screen is visible, the map shows the user's latest position, without a tap; access granted in the system's settings shows it with the next position. It is a red dot with a translucent circle of the reported accuracy; there is no heading. With approximate access only, the circle also covers at least the whole area in which the device can be (POS-2). A position is fresh for F after it was received with the map screen visible, where F is between 20 s and 60 s (GEN-3). When the app returns from the background, the last position is old until a new one arrives. An old position is drawn grey. There is no dot before the first position.

**POS-5 Updates.** Positions are received only while the map is visible, at most once per second, at the highest accuracy, also without network. They stop in the background, with the screen off and while a page covers the map; on wide windows, the map stays visible beside a page (VIEW-1). A device that stands still and still knows its position keeps the dot fresh.

### 3.7 Place search

**FIND-1 Search page.** The search pill opens `Search`, online or offline. The field is empty and focused, with the keyboard shown, and reads `Search places or coordinates`; a clear button appears while it holds text. Distances, bias and order use the map centre at the time the page opened. While the list has entries for a typed text, it ends with the search attribution (SRC-2), linked.

**FIND-2 Typing.** On every change of text, and when the device goes online or offline:

- an empty text shows the recent entries (FIND-8), online or offline;
- coordinates (FIND-6) show one entry for them, without a request;
- any other text shows the matching saved places at once, and then, online and with 3 or more characters, after a pause of 250 ms to 1 s (GEN-3), a saved answer that may be reused (FIND-5) or a new request to Photon (NETW-7).

Each change cancels the previous one's work and request, so at most one request runs. A failed request is not retried.

**FIND-3 Notice line.** Offline, the notice line reads `Offline · showing saved places`. While a request runs, it reads `Searching…`. After a failed request, it reads `Search unavailable · showing saved places`. `No places found` stands where the list is empty after an answer, or offline or after a failure when no saved place matches.

**FIND-4 Results.** Each entry shows a title, a second line `<kind> · <place>, <region>, <country code>`, and the distance at the right. The title is the result's name; without a name, its street and house number, or the street alone. The kind is `address` for a house number without a name, `street` for a street, else Photon's `osm_value` with `_` as spaces (its `osm_key` when the value is `yes`); the place is the city; missing parts are left out. The distance is rounded half up and written in whole tens of metres while it rounds to less than 1000 m (`170 m`), with one decimal of a kilometre while it rounds to less than 10.0 km (`1.0 km`), else in whole kilometres (`16 km`). Results without a name or street, or beyond the map's latitude limit, are dropped. Two entries with the same name, ignoring case and accents, within a distance between 200 and 500 m (GEN-3) are one; the first is kept. The saved matches are sorted by distance; an answer's results replace them, in Photon's order. The list holds at most 10 entries.

**FIND-5 Saved places and answers.** Every result of an answer that is not dropped is saved as a place, once per map object, and every answer is saved, empty ones included. A saved place matches when every typed word starts a word of its title, in any order, ignoring case and accents. Online, a saved answer for the same text and bias that is younger than `Reuse searches for` (CFG-1) is shown without a request; an older one is replaced by a new request. Offline, saved answers are not used. At most 20 000 places and 20 000 answers are kept; beyond that, the ones saved longest ago are removed. Otherwise saved data stays until `Clear saved places`. Typed coordinates are never saved.

**FIND-6 Coordinates.** The search recognises, offline and online, decimal degrees (with signs or N/S/E/W), degrees-minutes-seconds (with hemisphere letters) and Swiss LV95 (two 7-digit numbers, either order, with or without `'`). Minutes may be marked with `′`, `'` or `’`, seconds with `″`, `"` or `”`; `’` also counts as the `'` of LV95. A latitude beyond the map's limit, a longitude beyond ±180°, minutes or seconds of 60 or more, or LV95 outside its area of use (EARTH-5) are searched as names. Decimal degrees without letters are latitude first. The entry's title repeats the typed values in their own format; its second line reads `coordinates`.

**FIND-7 Choosing a result.** Choosing an entry closes the page and centres the map on it, at once. An entry whose extent does not fit at zoom 13 gets the largest zoom at which it fits, at least 12, so that sun and shade show (OVL-2); any other entry gets the current zoom, kept within 13 to 17. The time and the overlay stay as they were. The choice cancels a pending move to the user's position (VIEW-9).

**FIND-8 Recent entries.** When the search page closes, it records one recent entry: the chosen entry, or, when the page is left without a choice, the text in the field, trimmed and with its whitespace collapsed, if it is not empty. Coordinates (FIND-6) are never recorded, whether chosen or typed. An entry that is already recorded, the same map object or the same text ignoring case, moves to the top instead, as it was first recorded. Only the 5 most recent entries are kept. While the field is empty, the list shows the heading `Recent` and the 5 most recent entries, the most recent first, without the search attribution; with none, the list is empty. A place shows as in FIND-4, with its distance from the map centre; a text shows itself as the title and `search` as its second line, without a distance. Choosing a place acts as FIND-7; choosing a text puts it into the field, as if typed. Recent entries are kept across restarts as saved places are (KEEP-1, PRIVACY-3), and `Clear saved places` removes them.

### 3.8 Offline regions (apps)

**REG-1 Kept tiles.** The apps keep every tile of the maps, of the ski routes and of the elevation that they fetch, and a 404 as "not published". A kept tile is used without a request while it is fresh (NETW-5), and whatever its age while offline. A tile that cannot be stored for lack of space is used without being kept, and nothing fails.

**REG-2 Offline maps page.** The first entry of `Settings` is `Offline maps`, with the line `Download areas to use without a connection`. The page holds the button `Download visible area` with an information line, the list `Regions` (or `No offline regions yet`), and the storage used: `Map tiles: <n> MiB`, `Elevation tiles: <n> MiB`, `Swiss winter map: <n> MiB` and `Ski routes: <n> MiB`. Under the information line stands `Regions hold OpenTopoMap, but no Swiss winter map and no ski routes.` Leaving the page never stops a download.

**REG-3 Adding a region.** The area to download is the map view that VIEW-3 names. The button is disabled, with the reason on its line, below map zoom 11 (`Zoom in to map zoom 11 or more to download an area`) and when the area crosses the 180° meridian (`Areas across the 180° meridian cannot be downloaded`). Otherwise the line shows `<name>, <w> × <h> km, about <s> MiB, about <t> min`: the name that the region would get (REG-6), its width and height, the storage of all its tiles within a third, and the larger of its two tile counts divided by 5 requests per second, rounded up; the counts are within ±2 %. A tap adds the region at the top of the list and disables the button with `Added to the list below.` until the page is opened again. There is no size limit and no free-space check.

**REG-4 What a region holds.** A region holds the tiles of OpenTopoMap of tile zooms 6 to 16 over its area, and the elevation tiles that the horizon (TERR-4) and the overlay need anywhere in it: its area plus a margin of the table's distance for each zoom. Offline, inside a complete region, the app works as it does online: no blank map tile at map zooms 5 to 17, where enlarged tiles of zoom 16 stand in for those of zoom 17 (VIEW-6), and the same altitude, horizons and overlay. Of the Swiss winter map and the ski routes, only the tiles that are stored show (VIEW-15, VIEW-17).

**REG-5 Downloading.** Regions download one at a time, in the order added, in the background and with the screen off (iOS: for as long as the platform allows; a stopped download resumes when the app is next opened, APPLE-3), over any network, mobile data included. Tiles already stored count without a request. The progress is (tiles stored or known to be missing) ÷ (all tiles), rounded down, 100 % only when complete. An interruption (offline, low storage, a server that fails, the app ended, a restart) resumes by itself once the device is online, storage is no longer low and the server answers again (NETW-8); stored tiles are not fetched again. Android shows a silent, ongoing notification `Downloading offline map`, with the text `<p> %` and a progress bar, while a region downloads; it asks for the permission to notify when a download starts, and without it downloads anyway. iOS shows no notification of the app's own.

**REG-6 Region list.** Each region shows its name, a status line, a button to rename it and a delete button. Its name is the title of the most recent place among the recent entries (FIND-8) that lies in its area, and stays when that entry goes; without one, it is the centre of its area in the current `Coordinates` format. The user can rename a region at any time, in the dialog `Name of the region` with the current name in a field, `Cancel` and `Save`. A given name is trimmed, its whitespace is collapsed, it has at most 60 characters, and an empty one cannot be saved. A name that another region has gets the lowest free number from 2 on, such as `Lauterbrunnen 2`. A tap on a region shows its area on the map, as it was when it was added, and closes the page as a chosen search result does; on wide windows the page stays open. The status reads `yyyy-MM-dd · <size> MiB` when complete, `Downloading <p> %`, `Waiting`, or `Incomplete (<p> %) · waiting for network`, `· waiting for storage` or `· waiting for the server`. On iOS, a region whose download the platform stopped reads `Paused · open Sunshine to continue` until the app is opened again. Deleting asks `Delete the offline region <name>?` with `Cancel` and `Delete`. A deleted region disappears at once and its download stops; tiles that another region uses stay with it, and the rest become browsed tiles. Regions are not drawn on the map.

**REG-7 Browsed tiles.** Tiles that belong to no region are browsed tiles. Each kind, map, elevation, Swiss winter map and ski routes, is kept within `Browsed tiles limit` (CFG-1), removing the least recently used first; lowering the limit removes them at once. `Clear browsed tiles` in `Settings` removes all browsed tiles without asking, then reads `Browsed tiles cleared` (or `Browsed tiles could not be cleared`); it is disabled with `Not available while a region is downloading` while a region downloads. While a download only waits for the network, for storage or for the server, it stays available, so that the user can free space.

### 3.9 Settings, About and debug

**CFG-1 Settings.** The `Settings` page holds these entries, in order. Each shows its current value; a choice opens a single-choice dialog whose `Cancel` changes nothing; for `Coordinates`, the crosshair's position stands under each format as an example. Every change takes effect at once, without a restart: `Overlay opacity` at the latest when the slider is let go, `Custom resolution` when its page is left.

| Section | Entry | Values | Default |
| --- | --- | --- | --- |
| – | `Offline maps` (apps) | page | – |
| `Display` | `Coordinates` | `Decimal`, `Degrees, minutes, seconds`, `Swiss grid LV95` | `Decimal` |
| `Display` | `Keep screen on` | off, on | off |
| `Map` | `Start at` | `Last view`, `My location`, `Alps overview` | `Last view` |
| `Map` | `Overlay opacity` | 20 % to 90 %, in steps of 10 % | 60 % |
| `Calculation` | `Shade resolution` | `Fast`, `Normal`, `Detailed`, `Custom` | `Normal` |
| `Calculation` | `Custom resolution`, while `Custom` is selected | page | values of `Normal` |
| `Storage` | `Browsed tiles limit` (apps) | 128, 256, 512, 1024, 2048 MiB, for each kind of tile (REG-7) | 512 MiB |
| `Storage` | `Clear browsed tiles` (apps) | button | – |
| `Storage` | `Reuse searches for` | 1 hour, 1 day, 7 days, 30 days, 365 days | 30 days |
| `Storage` | `Clear saved places` | button | – |
| `Debug` | `Timings`, `Tiles`, `Day state`, `Agreement check` | off, on | off |
| `About` | version, licence | – | – |
| `About` | `Sources and licences` | page | – |

**CFG-2 Effects.** `Coordinates` sets the format of every position shown. `Keep screen on` keeps the screen on while the map screen is in front (web: a screen wake lock; the entry is hidden where the browser has none). `Clear saved places` removes every saved place, answer and recent entry without asking, then reads `Saved places cleared`, or `Saved places could not be cleared. Try again.`

**CFG-3 About.** About shows `Sunshine <version>`, `Licence: Apache-2.0` (linked to the licence text) and the entry `Sources and licences`. Its page shows the attributions of SRC-2 with their links, `Icons: Material Symbols (Apache License 2.0)` and `Font: Atkinson Hyperlegible Next and Mono (SIL Open Font License 1.1)`, and under `Open-source licences` the notices of the bundled libraries.

**CFG-4 Debug.** The four debug switches exist in every build, releases included. While one is on, the map screen shows a debug box with its group of lines, each the latest value since launch:

- `Timings`: the longest time between two frames, measured only while the switch is on: since the last tap on that line, the launch or the switching on, whichever came last, without the time in the background; the duration of the last horizon (with the part spent on tiles), sun periods, overlay and whole day;
- `Tiles`: per data source (network, storage, memory, unavailable), the tiles read for the altitude and the slope, for the overlay and for the horizon, and the memory used (web: the network and the browser's cache as one source);
- `Day state`: the steps ready of the day, the cell and step, the area and zoom, the share of reused cells, and the kept days;
- `Agreement check`: once per shown overlay, in the background, the share of at least 50 random cells that agree with LIGHT-1 at their point.

The debug box never scrolls and never covers the crosshair.

### 3.10 Common states and persistence

**STATE-1 Loading, unknown, empty, error.** Loading shows in place: `…` in the headline, the altitude and the slope; the faded ridge and the dotted path (INFO-6); the computing notice; the notice of the ski routes (VIEW-17); the previous overlay until the new one is ready; a dotted sun line; `Searching…`; a download's status. Unknown shows as `unknown`, hatching or a dotted sun line (PRIN-2). An empty list or an absent value is said in words. An error appears as text next to what it concerns, never as an error dialog.

**STATE-2 Offline notice.** Offline means no working internet (web: what the browser reports). While offline, the map screen shows `You are offline. Map tiles may be missing.`, which is not styled as an error and blocks nothing. Within 5 s of the network's return the notice disappears and the visible tiles that failed are requested again, without user action, within the limits of section 5. `Loading slowed to spare the free map servers.` shows while the app's own limits for the number of requests in a time (NETW-4) have held a needed request back for 2 s or more; the offline notice wins over it. In the apps, this can happen with the Swiss winter map and the ski routes only.

**STATE-3 What a launch resets.** The selected time (now), the location button (POS-1) and the information card (closed) start fresh at every launch.

**STATE-4 What persists.** The settings, the custom resolution, the debug switches, the last view, the chosen map, whether the ski routes are on, whether the overlay is on, whether the details are expanded and whether the first-run hint was dismissed persist across restarts and updates, and are read before the first map frame. A missing or invalid value falls back to its default, each value on its own; storage that cannot be read gives all defaults. Stored values never prevent the app from starting. Web: they live in the site's storage; where the browser refuses storage, the website works without saving.

### 3.11 Look and accessibility

The sizes and the look of each part are in the approved design, `_bmad-output/initiative-sunshine/ux-system-sunshine/DESIGN.md`. It keeps the rules below.

**LOOK-1 Colours.** The app has a light appearance only. These colours carry meaning and are used only for it:

| Colour | Value | Meaning |
| --- | --- | --- |
| Paper | #FFFFFF | every surface |
| Ink | #14202B | text and icons |
| Slate | #4A5866 | secondary text |
| Sun | #FFC400 | sun; also what is selected and the primary action, always with Ink text or an Ink edge, or as a pale tint behind an icon in Ink |
| Shade | #3A6496 | terrain shade |
| Night | #0E1B2C | night |
| Fog | #E1E6EB | no tile, not computed yet, ground of the unknown hatching |
| Hatch | #66717D | the stripes of the unknown hatching |
| Here | #D42A20 | the fresh position; destructive actions |
| Stale | #8A949E | an old position |

**LOOK-2 Type and icons.** Text is set in Atkinson Hyperlegible Next (the debug box in its Mono cut), and icons are Material Symbols Rounded, both bundled with the app. Body text is at least 16 pt and no text is below 12 pt; no label is set in capitals only. Native controls and dialogs keep the platform's own fonts and icons.

**LOOK-3 Unknown hatching.** One pattern of diagonal Hatch stripes on Fog means unknown everywhere: on the map, the ridge and the legend. On the map it is fixed to the terrain, continuous across cells and steps, and always distinguishable from shade. Where only the ski routes are unknown (VIEW-17), the stripes lie on the map itself, without Fog.

**LOOK-4 Motion.** Motion happens only in answer to the user: expanding the details, the ridge taking its new shape, tap to centre, zooming by double tap (web: also the wheel), page transitions, the sun of the overlay switch rising and setting, and the waiting pulse of the location button. Each ends within 300 ms, except the pulse. With reduced motion on, all of them happen at once and the pulse becomes a steady, dimmed icon. Drags follow the finger.

**LOOK-5 Accessibility.** Touch targets are at least 48 × 48 pt; links inside text at least 24 × 24 pt. Text contrast is at least 7:1, except the destructive red, placeholders and disabled labels, and white on Shade, which are at least 5:1. A control without visible text has a fixed accessible name, such as `Settings`, `My location`, `Map information`, `Search places`, `Show details`, `Back`, `Clear`, `Rename region` or `Delete region`. Status messages are announced without moving the focus. The map offers `Zoom in` and `Zoom out` actions. Text follows the system text size up to each platform's limit (section 6); layouts grow, wrap or scroll and never cut text.

## 4 Performance guardrails

**BUDGET-1 Reference setup.** The budgets hold on this setup unless a budget says otherwise:

| Parameter | Value |
| --- | --- |
| Map view | 400 × 850 pt, portrait (340 000 pt²) |
| Map zoom | 12; for the overlay of one time, 12 and 11 alike |
| Places | Lauterbrunnen, 46.5935° N, 7.9091° E; Interlaken, 46.6863° N, 7.8632° E |
| Dates | 2025-12-21 and 2025-06-21, zone Europe/Zurich |
| Resolution | `Normal` |
| Android | a mid-range Android phone with 8 cores, released in the last 3 years |
| iOS | an iPhone of similar single-core speed |
| Web | a laptop with 4 cores, in a current Chromium-based browser and in Safari |

On a device whose map view is within ±15 % of 340 000 pt², the budgets of work over the view (the overlay, its day, their data) scale with the ratio of its area to 340 000 pt².

**BUDGET-2 Measuring.** A time budget holds for the median of 3 runs on the reference device of the platform.

**BUDGET-3 Responsive.** While the user pans the map or drags the sun, no two frames are more than 100 ms apart, whatever runs in the background; the map SHOULD follow at the display's frame rate. Storage and network never block the interaction. A tap on the location button shows its new state, and starts the map's move, within one frame (16 ms). Opening or leaving a page SHOULD take at most 100 ms.

**BUDGET-4 Work.** Each budget runs from the moment the work can start (for terrain work, the camera at rest):

| Work | Budget |
| --- | --- |
| Sun position, events and day length for a new time or location | ≤ 5 ms |
| Altitude, with its tiles in memory | < 0.1 ms |
| Horizon, tiles in memory | ≤ 300 ms |
| Horizon, tiles in storage (up to 53) | ≤ 2 s |
| Horizon with tiles unavailable (offline), against the same horizon online | ≤ 1.1 × |
| Sun periods of a day, from a computed horizon | ≤ 50 ms |
| Overlay of one time, tiles in memory, at zoom 12 and 11 | `Fast` ≤ 250 ms, `Normal` ≤ 500 ms, `Detailed` ≤ 1 s |
| Overlay of one time, tiles in storage (about 70) | ≤ 3 s |
| Overlay of one time at night (SKY-4) | ≤ 20 ms |
| Showing an overlay step already computed, after a change of time, date, toggle or return to the app | ≤ 100 ms |
| The ridge, the path and the sun periods on screen, once they are known | ≤ 100 ms |
| Whole day of the overlay, tiles in storage | SHOULD ≤ 110 s |
| Day after a pan of half a screen, with the earlier day kept | ≤ 80 % of a fresh day |
| Showing a kept day again, for each of the 4 most recently used days | ≤ 100 ms |
| Saved places matching a changed text, with 20 000 saved places | ≤ 50 ms |
| An answer of 10 results, parsed, saved and listed | ≤ 50 ms |

**BUDGET-5 Data volume.** In the Alps, at the reference setup, with nothing stored: an altitude and its slope together MUST read at most 4 elevation tiles of zoom 12; a horizon SHOULD read at most 53 elevation tiles (about 7 MB); a new screen's overlay SHOULD read at most 70 (about 10 MB).

**BUDGET-6 Memory.** On the reference device the app is never stopped for lack of memory while it computes a horizon, an overlay or a whole day, and it keeps the recall of BUDGET-4.

**BUDGET-7 Web.** The website meets the responsiveness of BUDGET-3 in the Android reference phone's browser, and every other budget on the web reference laptop. In the phone's browser it also meets the time budgets of BUDGET-4 from the horizon down to the showing of kept days at twice their value; ratios and data volumes stay as they are.

## 5 External limits

### 5.1 Data sources

**SRC-1 Fixed sources.** Each of the two maps, the ski routes, the elevation data and the place search come from one fixed source. No other source, and no online service for the elevation of single points, is used.

| Data | Source | Request | Format |
| --- | --- | --- | --- |
| Map | OpenTopoMap | `https://tile.opentopomap.org/{z}/{x}/{y}.png` | PNG, 256 px, tile zooms up to 17 |
| Swiss winter map | swisstopo, `Landeskarte Winter` | `https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.pixelkarte-farbe-winter/default/current/3857/{z}/{x}/{y}.jpeg` | JPEG, 256 px, tile zooms 7 to 19 |
| Ski routes | swisstopo and the SAC, `Skirouten` | `https://wmts.geo.admin.ch/1.0.0/ch.swisstopo-karto.skitouren/default/current/3857/{z}/{x}/{y}.png` | PNG with a clear ground, 256 px, tile zooms 3 to 17 |
| Elevation | Mapterhorn | `https://tiles.mapterhorn.com/{z}/{x}/{y}.webp` | lossless WebP, 512 px, Terrarium encoding, zooms 10 to 14 used |
| Place search | Photon by komoot, public instance | `https://photon.komoot.io/api/` | GeoJSON |

What these servers allow, as far as they publish it:

- swisstopo allows free use, for the winter map also of a commercial kind, with its source named. Its server allows 1200 requests a minute as fair use, and counts a web app with 20,000 users a day as such. Offline systems are to use its download service, which holds no single tiles, so regions hold no tile of it (REG-4). The apps keep only tiles that the user has looked at, as a browser does, and show them offline, too. swisstopo's guide to this server expects applications that keep tiles. Checked on 1 January 2027 in the [terms of use](https://www.geo.admin.ch/de/allgemeine-nutzungsbedingungen-bgdi), section 2.3.
- Outside the area of the winter map, swisstopo's server answers with a white picture, and far outside with an error (VIEW-15). For the ski routes it answers with an empty picture both where there is no route and where nothing is known. No list says where the known area ends, so it was measured on 1 January 2027 (VIEW-17).
- The ski routes are renewed each autumn. Their use is free with both sources named; only a commercial one needs permission. swisstopo takes no responsibility for them.
- The other three publish no rate limit. Photon's terms ask for fair use and throttle heavy users; it gives no availability guarantee, and its answers sometimes take 5 to 10 s. Mapterhorn publishes no usage policy for its tiles; its maintainers are asked before a public release.
- All four allow requests from any web origin (CORS), which the website depends on. OpenTopoMap's cross-origin preflight allows only standard headers.
- Mapterhorn answers 404 where no data is published; at zoom 12 and coarser that is the open sea, which counts as 0 m (TERR-2).

**SRC-2 Attribution.** The map screen's information card shows exactly these lines, each for as long as its source is shown, the chosen map first, followed by its legend (VIEW-13):

- `Map data: © OpenStreetMap contributors, SRTM | Map style: © OpenTopoMap (CC-BY-SA)`, where `OpenStreetMap` links to <https://www.openstreetmap.org/copyright>, `OpenTopoMap` to <https://opentopomap.org> and `CC-BY-SA` to <https://creativecommons.org/licenses/by-sa/3.0/>;
- `Swiss winter map: © swisstopo`, where `swisstopo` links to <https://www.swisstopo.admin.ch>;
- `Ski routes: © swisstopo, Swiss Alpine Club SAC`, where `swisstopo` links to the same page and `Swiss Alpine Club SAC` to <https://www.sac-cas.ch>;
- `Elevation: © Mapterhorn and its sources`, where `Mapterhorn` links to <https://mapterhorn.com/attribution/>.

Search results end with `Search: Photon by komoot, © OpenStreetMap contributors`, where `Photon` links to <https://photon.komoot.io/> and `OpenStreetMap` to <https://www.openstreetmap.org/copyright>. About shows all of them (CFG-3).

### 5.2 Network etiquette

**NETW-1 Servers.** The app sends requests only to the servers of SRC-1, over HTTPS. The only exceptions are the website's own origin, from which it loads its own files, and links the user opens.

**NETW-2 Identification.** (apps) Every request carries the User-Agent `Sunshine/<version> (Android; com.sunshine.app; sunshine@pestalozzi.dev)` on Android and `Sunshine/<version> (iOS; <bundle id>; sunshine@pestalozzi.dev)` on iOS, replacing any that a library sets. The address lets the owner of a server write to Q before blocking the app. Web: the browser identifies the website by its `Referer` and `Origin` headers, which the website never suppresses; it adds no custom header to a request.

**NETW-3 Only what is needed.** Elevation tiles are requested only for a location the app evaluates, and map tiles only of the chosen map (VIEW-14) and only to show it; in the apps also for a region download. Tiles of the ski routes are requested only while they are on (VIEW-16). A tile that several computations need at the same time is requested once. (apps) A stored tile that is fresh is not requested.

**NETW-4 Concurrency and rate.** Requests in progress never exceed these limits, per server:

| Requests | Limit |
| --- | --- |
| Tiles of OpenTopoMap for the map | 20 in progress |
| Tiles of the Swiss winter map and of the ski routes, together | 20 in progress, and 900 started in any 60 s |
| Elevation tiles for altitude, slope, horizon and overlay | 5 in progress |
| Region downloads and the renewal of old tiles (apps, NETW-5) | 2 in progress and 5 started in any second, on top of the above; map and elevation requests for browsing never wait for them |
| Photon | 1 in progress (FIND-2) |

Web: these limits hold for each browser tab, counted from the page load. In addition, each tab starts at most these requests to the other servers, whether the server or the browser's cache answers them:

| Server | In any 10 s | In any 60 min |
| --- | --- | --- |
| `tile.opentopomap.org` | 150 | 3000 |
| `tiles.mapterhorn.com` | 400 | 2000 |
| `photon.komoot.io` | 10, and 1 in any second | 120 |

A request over a limit waits until it may be sent; it has not failed, and a result that waits for it is not unknown. A waiting request that is no longer needed is dropped unsent. A request that failed because there is no network is not counted as started.

**NETW-5 Caching.** (apps) A stored tile, or a stored 404, is fresh for its `Cache-Control: max-age`, else until its `Expires`, else for 7 days. For max-age, its age is the answer's `Age` header plus the time since it was received (RFC 9111). An expired tile needed while online is revalidated with a conditional request (`If-None-Match` with its ETag, else `If-Modified-Since` with its `Last-Modified`); one without either is fetched again. A `304` makes the stored tile fresh again; a `200` replaces it. Region downloads do not revalidate tiles already stored. An expired tile of a region is shown at once and revalidated afterwards; a new one counts from the next time that the tile is needed. A tile of the Swiss winter map or of the ski routes is fresh for 7 days, whatever its server says, and when it has expired it is shown and revalidated as one of a region. swisstopo renews both about once a year, but its server allows an hour only, which is often over when the answer arrives. Web: tiles live only in the browser's HTTP cache; the website never bypasses it, for example with cache-busting parameters.

**NETW-6 Answers and timeouts.** For a tile, only a 404 means "not published" (TERR-2); every other error status, such as 401, 403, 429 or 503, a timeout, a network error or an unreadable answer is a failure, and is never recorded as missing. For Photon every error is a failure. On a failure, a stored tile is used whatever its age; without one, a map tile stays blank, a tile of the ski routes is hatched (VIEW-17), and an elevation tile is unavailable. A request for a tile of a map or of the ski routes fails when no data, headers included, has arrived for 10 s, an elevation tile request when none has arrived for 20 s; in the apps either also fails when no connection is made within 10 s. A Photon request fails when its answer is not complete within 10 s. The apps run these timeouts themselves; a library's own timeout is only a backstop that fires later.

**NETW-7 Search requests.** A search request sends the text, trimmed, with its whitespace collapsed and in lower case; the map centre as bias, rounded half up to 0.1°; a limit of 10 results; and `lang=default`, which gives the names in the language of the place. Without it, Photon would take the language that a browser or an iPhone adds to each request. Photon sends no validators, so no conditional request is sent; a saved answer is reused as FIND-5 says, also beyond Photon's own `max-age` of 1 hour.

**NETW-8 Retries.** Failed requests are never repeated in a loop:

- An elevation tile is requested again only when its need changes (the camera rests at another location or another area) or the network returns.
- A tile of a map or of the ski routes that is still needed is requested again by itself, after a wait of at least 1 s that grows with each failure.
- A search request is not retried; the current text is handled again when the network returns or the text changes.
- (apps) After a failure, region downloads ask that server again after 5 s, then after waits that double up to 5 min, until it answers or the region is deleted. Meanwhile the region waits for the server (REG-6), if the other server has nothing left to give.

**NETW-9 Server pause.** When a server answers 429, or 503 with `Retry-After`, no request goes to that server before the time `Retry-After` gives, or for 5 s after a 429 without it. Requests to the other servers go on. A request needed during the pause waits for its end, or is dropped when no longer needed; it has not failed. Region downloads still wait as NETW-8 says. Web: a `Retry-After` that the browser does not let the page read counts as absent.

### 5.3 Storage

**KEEP-1 Persistent data.** (apps) Kept tiles, regions, saved places and answers, and the settings are kept in the app's own persistent storage: across restarts, updates and device restarts, and not where the system or the user clears caches. They are removed only by the app's own rules or when the user deletes the app's data or the app. Web: settings and saved places live in the site's persistent storage; clearing the site's data is a fresh install.

**KEEP-2 Intact tiles.** (apps) A tile is stored completely or not at all; after an interruption, a partial tile is never used.

**KEEP-3 Low storage.** (apps) While the device's storage is low (Android: while the platform's job scheduler counts storage as low; iOS: APPLE-3), region downloads pause, and resume by themselves when it is no longer low (REG-5).

**KEEP-4 Sizes.** (apps) Sizes are shown in whole MiB, rounded half up, and count the tiles' data, not the space they take on the device.

### 5.4 Privacy

**PRIVACY-1 No tracking.** The app contains no analytics, advertising, third-party crash reporting or accounts.

**PRIVACY-2 What leaves the device.** A tile request reveals the tile to the server that it comes from (SRC-1); a search request reveals the typed text and the rounded map centre. The device's position is never sent anywhere, and is kept only as the last view (VIEW-9).

**PRIVACY-3 Local data.** Settings, saved places, tiles and regions stay on the device. (apps) The last view, saved places, tiles and regions are excluded from the platform's backups and device transfers, because the last view is often the user's position; settings follow the platform's backup. A new phone starts at the Alps overview.

## 6 Platforms

### 6.1 Android

**ANDROID-1 Devices and identity.** The app runs on Android 10 (API level 29) and newer, on phones and tablets, in portrait and landscape, split screen and free windows included, also without Google Play services. Its application id is `com.sunshine.app` and its name `Sunshine`; it is delivered as an APK: until signing is decided, a debug-signed build of the release build type, with a version below 1.0.0. Signing, icon, channel and version 1.0.0 are decided by the product owner before a public release.

**ANDROID-2 Permissions.** Of the platform's permissions, the app uses only: internet and network state; precise and approximate location while in use; notifications (Android 13 and later), for the download notification; a foreground job of the data-sync kind; jobs that the user has started (Android 14 and later); and boot completed with a wake lock, for downloads. A permission that the app defines for itself, as AndroidX adds one, does not count. It asks for location and notifications only as POS-2 and REG-5 say.

**ANDROID-3 Platform behaviour.** Positions come from the platform's own location service, not from Google Play services. The device is online while its default network has validated internet access. Region downloads run as background work that the platform resumes after the network returns, storage recovers, the process ends or the device restarts; while one runs it is, from Android 14 on, a data transfer that the user has started, and before that a data-sync foreground job, with its notification in the channel `Offline downloads`; where the platform refuses that job it continues as ordinary background work without the notification. The overlay's day keeps computing while the process runs in the background. Back is the system back; on the map it closes the map screen, so that the next start is a launch on every Android version. A start for which the platform holds the app's saved state restores it and is no launch (VIEW-4); every other start is a launch: after Back on the map, after the user removed the app from the recent apps, after a force stop or a device restart. Data lives in internal storage, not in the cache directory. Every font scale the system offers is supported. Controls follow Material Design; the clock picker is 24-hour whatever the device's setting.

### 6.2 iOS

**APPLE-1 Devices and identity.** The app runs on iOS 26 and newer, on iPhone and iPad, in portrait and landscape, in every window size that the iPad's multitasking gives. It is named `Sunshine`; its bundle identifier is `com.sunshine.app` where that is free, else the one the product owner names. Signing, channel and version 1.0.0 are decided as on Android.

**APPLE-2 Location.** The app asks only for access while in use. The purpose text is `Sunshine shows where you are on the map and can move the map there.` Access with Precise Location off is approximate access. Access allowed once lasts for the session. `Settings` in a location notice opens the app's page in the Settings app.

**APPLE-3 Platform behaviour.** Region downloads run while the app is in front and, in the background, for as long as the platform allows, as a continued-processing task whose system progress may show. Where the platform stops them, the region reads `Paused · open Sunshine to continue` (REG-6), and they resume when the app is next opened, without fetching stored tiles again. The app shows no download notification of its own. Storage is low below 500 MiB free, counted with the space the system would purge for important use, and from a failed write for lack of space until 500 MiB are free again. The overlay's day computes while the platform allows, and resumes on return without computing finished steps again. Back is each page's back arrow and the swipe from the left edge. A relaunch after the system ended the app restores its state through the platform's scene restoration (VIEW-4); a start after the user closed the app is a launch. Data lives in storage the system does not purge. Every Dynamic Type size is supported. Controls follow Apple's Human Interface Guidelines; the clock is 24-hour. The date and clock pickers (INFO-4) are sheets with `Cancel` and `OK`. With VoiceOver, swiping up on the sun acts as `Later` and swiping down as `Earlier`; both are also named actions.

### 6.3 Web

**SITE-1 Browsers and hosting.** The website works in the latest two major versions of Chrome, Edge, Firefox and Safari, on desktops, phones and tablets. It is a set of static files served over HTTPS, with no server of its own; every computation runs in the browser. It serves its scripts, styles, fonts and icons from its own origin. It is for the product owner's personal use and is not listed anywhere: every page carries `<meta name="robots" content="noindex, nofollow">`, and the site's root serves a `robots.txt` that disallows all crawlers where the host allows it.

**SITE-2 Online only.** The website has no offline regions, no `Offline maps`, no `Browsed tiles limit` and no `Clear browsed tiles`. Without network it shows what the browser has cached.

**SITE-3 Browser behaviour.** Every page load is a launch. Pages have no addresses of their own, but opening one adds a history entry, so that the browser's back acts as back. Heavy work SHOULD run off the main thread; a hidden page counts as the app in the background. Links open in a new tab.

**SITE-4 Pointer and keyboard.** Buttons, links, fields and dialogs are the matching HTML elements. The date and clock pickers (INFO-4) are the website's own dialogs with `OK` and `Cancel`, and the clock is 24-hour whatever the browser's locale. With a mouse, dragging pans the map, the wheel and a double click zoom about the pointer (one notch at most one level), and a click centres. Between the ridge and the sun's path, where dragging and clicking are for the time (INFO-5), the wheel still zooms the map. With a keyboard, every control is reachable with Tab; on the focused sun, Left and Right act as `Earlier` and `Later`; Escape closes a dialog, else the page; on the focused map, the arrow keys pan by a quarter of the view and `+` and `-` zoom by one level. The focus is always visible.

**SITE-5 Location.** Positions come from the browser's geolocation. A refusal that the browser remembers counts as refused for good. Where the browser says that it has no position, a tap shows `Your browser gives no position right now.`, and `Location is switched off.` never shows. The website shows no approximate notice and no `Settings` action. Where the browser reports access granted in an earlier visit, positions start when the map shows, without a tap.

**SITE-6 Text size.** The text size is the browser's font size and zoom; the layout holds up to 200 %.
