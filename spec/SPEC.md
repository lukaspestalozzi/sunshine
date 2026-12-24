# Sunshine — Product Specification

Draft 0.16. A distilled rewrite of draft 0.11, revised after the first alpha test, for the iOS generation and for what CI runs when: what Sunshine does, the limits it works within, and how AI agents build it.

## 0 About this spec

Sunshine has three implementations: a website, an Android app and an iOS app. AI agents generate each of them from this spec, one platform per run, without supervision. Q is the product owner.

The spec has five parts. Sections 1 to 3 describe the product and its behaviour. Section 4 sets the performance guardrails, for the app and for the work on it. Section 5 states the limits that the outside world sets. Section 6 adds what differs per platform. Section 7 describes how a generation runs and how its result is trusted.

### 0.1 What binds

**GEN-1 Sources of truth.** Three things together specify Sunshine: this spec, the pinned test data in `spec/testdata/`, and the approved cases in `spec/cases/`. Only the product owner approves changes to them. Where a requirement, a scenario or a case disagrees with this spec, the spec applies; the disagreement is reported (QA-2). Within the spec, a platform's rule in section 6 applies on its platform where it differs from sections 1 to 5. Where an example and the text of a rule disagree, the example applies and the disagreement is reported as a contradiction (GEN-6); where section 7 seems to differ from sections 1 to 6, those decide. Notes from earlier runs, such as approaches that worked and their measured costs, are kept in `spec/notes.md` and bind nothing.

**GEN-2 Outcomes, not means.** The spec states results, bounds and properties. How an implementation reaches them is the agent's choice: languages, libraries, architecture, algorithms, caches, scheduling, tuning constants, layout arithmetic and styling. A SHOULD that names a means is advice; the result it serves is the requirement.

**GEN-3 Details left to the agent.** A detail that the spec does not fix, within the bounds a requirement states, is the agent's decision. The agent keeps it consistent with the spirit of the spec ("what would Q do?"), and records each such decision that a user could notice, in `docs/implementation-overview.md`. Decisions recorded by an earlier generation bind the later ones unless the spec says otherwise, so that the three implementations look and read the same; a generation reports any that it could not follow.

### 0.2 Conventions

- MUST, MUST NOT, SHOULD and MAY are used as in RFC 2119.
- A rule starts with a bold id and title and is cited by its id. Ids are stable; a removed rule's id is retired and never reused. The ids of draft 0.11 are retired.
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

Weather and clouds; sharing; routes, tracks, waypoints and bookmarks; accounts; other languages; a dark appearance; notifications other than the progress of a region download.

## 2 The calculations

This section defines what the app computes. The cases in `spec/cases/` prove each calculation within the tolerances given here (QA-4).

### 2.1 Positions, earth and map

**EARTH-1 Positions.** Positions are WGS84 latitude and longitude in decimal degrees, north and east positive. Heights are metres above sea level, as the elevation data gives them.

**EARTH-2 Map limits.** The map is Web Mercator and ends at latitude ±85.0511287798°, where Web Mercator's square world, and with it every tile source, ends. A centre beyond that, such as a stored view, moves to the nearest valid latitude. Past the limit no tile is requested and elevation is unknown.

**EARTH-3 Earth model.** The earth is a sphere of radius 6371 km, its mean radius; within 150 km this changes horizon angles by less than 0.001° against the ellipsoid. Distances and rays follow great circles. Over a distance d, the line of sight to terrain drops by d²·(1 − k)/(2R), with the terrain refraction coefficient k = 0.13, the standard value of geodetic surveying since Gauss; the real value varies with the weather. This k applies to terrain only, not to the sun.

**EARTH-4 Map zoom.** At map zoom z the world is 512·2^z pt wide. One pt at latitude φ then covers 2π · R · cos φ / (512 · 2^z) on the ground, with the R of EARTH-3. The map zoom runs from 5 to 17 and may be fractional. Map tiles are shown at tile zoom min(17, z + 1 rounded half up).

### 2.2 Terrain

**TERR-1 Elevation data.** The elevation source is Mapterhorn (SRC-1), DEM zooms 10 to 14. A pixel holds the height at its centre: height = R·256 + G + B/256 − 32768 m, from the exact RGB values. Tiles are decoded without colour conversion, premultiplied alpha or resampling. Pixel centres lie at whole global pixel coordinates: at DEM zoom n, with N = 512 · 2^n, a position is at x = (λ + 180) / 360 · N − 0.5 and y = (1 − ln(tan φ + 1 / cos φ) / π) / 2 · N − 0.5. A height between pixel centres is the bilinear interpolation of the four surrounding ones, across tile borders and the 180° meridian. A tile that does not decode, is not 512 × 512 px, or holds a height below −1000 m or above 15383.5 m is unavailable.

**TERR-2 Missing tiles.** A 404 at zoom 13 or 14 means "not published": the whole tile is replaced by the next coarser published zoom, down to zoom 12, resampled bilinearly at its pixel centres. A 404 at zoom 12 or coarser means open sea: the height there is 0 m. This is the only case in which a missing tile stands for a value. Any other failure makes the tile unavailable, with no fallback. A height that needs an unavailable tile is unknown.

**TERR-3 Altitude.** The altitude at a position is read at zoom 12. Against swissALTI3D (2 m grid), it is within ±1 m where the slope is below 10°, ±2 m at 10–30°, ±3 m at 30–45° and ±10 m above; on summits it is between 10 m below and 1 m above the reference.

**TERR-4 Horizon.** The horizon of a position is, for each of 1440 azimuths (every 0.25°), the largest elevation angle atan((h − h\_eye − d²(1 − k)/(2R)) / d) of the terrain along the great circle, for distances d from 5 m to 150 km. The horizon is seen from the ground itself, not from eye level: h\_eye is the ground height at the position, read at zoom 14. Only bare ground counts. The terrain is read at a zoom that depends on the distance; the overlay reads it the same way around the visible area:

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

**VIEW-1 Screens.** The app has a map screen and full-window pages: `Settings`, `Search`, `Custom resolution` and, in the apps, `Offline maps`. A page replaces the map while it is open. Besides these, the app shows only dialogs (date, clock, a setting's choices, a deletion's confirmation, etc.) and short notices.

**VIEW-2 Navigation.** The Settings button opens `Settings`; the search pill opens `Search`. `Settings` leads to `Offline maps` and `Custom resolution`. Back goes up one level; the on-screen back arrow and the platform's back always do the same. Back on the map leaves the app as the platform does (Android: ANDROID-3). Links open in the external browser (web: a new tab) and leave the app as it was.

**VIEW-3 Returning to the map.** Coming back from a page shows the map as it was left, apart from what a changed setting or a chosen search result changes. `Search` works on the map area that was visible when it was opened, `Offline maps` on the one visible when `Settings` was opened.

**VIEW-4 Nothing is lost.** Rotating the device or resizing the window loses nothing the user chose or typed. Only the layout and the visible area adapt. (apps) When the system ends the app in the background, its return restores the screen, camera, time, overlay choice, the area of an open page and an open settings dialog; the search field is then empty and focused, unsaved custom values are lost, the location button is idle, and overlays may be computed again. Such a return is not a launch.

**VIEW-5 Launch.** Every launch (web: every page load) opens the map screen at the `Start at` view (VIEW-9), at the current time, with the overlay `Off`, and with the details and the first-run hint as stored (STATE-4).

### 3.2 The map screen

**VIEW-6 Map.** The map is OpenTopoMap (SRC-1), full screen, edge to edge, always north up and flat; rotation and tilt gestures do nothing. Drag pans and pinch zooms, between map zoom 5 and 17. A double tap zooms in by one level about the tapped point. A single tap centres the map on the tapped point without changing the zoom. While a map tile loads, an enlarged tile of a lower zoom MAY stand in. A map tile that is not available stays blank in the colour Fog. Everything that needs no network keeps working without it.

**VIEW-7 Crosshair and selected location.** A crosshair marks the centre of the whole map view, system bars included. Its position is the selected location. It changes only when the camera moves: by a gesture, a tap, centring on the user's position, the start view or a chosen search result.

**VIEW-8 Moving and at rest.** The camera is at rest when nothing moves it any more, at the latest 300 ms after its last move. While it moves, the coordinates, the sun's position, the sun line and the altitude follow every frame. The horizon, the sun periods, the time strip and the overlay start only at rest; no elevation tile is requested for them while the camera moves.

**VIEW-9 Start view.** The setting `Start at` chooses the view at launch:

- `Last view` (default): the centre and zoom of the last view, stored at the latest when the app goes to the background or opens a page, and kept across restarts and updates; the Alps overview if there is none or it is invalid.
- `Alps overview`: 46.8182° N, 8.2275° E at map zoom 10.
- `My location`: the last view, then one move, keeping the zoom, to the first fresh position after launch, unless the user has moved the map before. Without permission, with location off or without a fix, the map stays where it is, silently.

**VIEW-10 Floating elements.** Controls float over the map, inside the safe area:

- the search pill, which shows the crosshair's coordinates in the `Coordinates` format, updated every frame and never cut off, with the Settings button beside it.
- the overlay toggle `Off | Sun & shade`, and below it, while `Sun & shade` is selected and the overlay has a notice, a status card with that notice.
- the offline notice (STATE-2); web: the slowed notice.
- a top card: the first-run hint (VIEW-12), or else the attribution card (VIEW-13).
- the debug box, while a debug switch is on (CFG-4).
- the information panel (3.4).
- the location button (3.6) and the attribution button, always.

There are no zoom buttons, compass, scale bar or provider logo. Short notices, such as those of the location button, appear above the panel and never block the map.

**VIEW-11 Layout.** On narrow portrait windows the controls stand in a column at the top, and the information panel is docked to the bottom edge. On other windows they stand in two columns, one on each side of the crosshair. The crosshair and a margin around it are kept clear. When room runs short, elements give way in this order: the debug lines, then the top card scrolls, the status card scrolls, the top card hides (not an attribution card that the button opened, VIEW-13), the status card hides. The search pill, the overlay toggle and the offline notice never give way; only in a very low window may they come close to the crosshair. Text wraps and is never cut off. A hidden card keeps its state.

**VIEW-12 First-run hint.** From the first launch until the user taps `Got it`, the top card shows `Drag the map or tap a point to place the crosshair. Drag the timeline to change the time.`, the attribution lines and `Got it`. It is not modal. It hides while `Sun & shade` is selected and returns with `Off`. `Got it` dismisses it for good.

**VIEW-13 Attribution.** The attribution card shows the two lines of SRC-2 with their links, and the legend: a row `Shade` with a swatch of Shade (LOOK-1), and a row `Unknown` with the hatching (LOOK-3). It is expanded at every launch and collapses at the first gesture or tap on the map, or after 5 s, whichever comes first; taps on the card or its links do not collapse it. The attribution button, an information symbol named `Map information`, is always shown. A tap opens the card where it is not shown and closes it where it is shown, and the card then stays as it is until the next tap; no gesture and no time collapses it. While the first-run hint shows, the open card stands in its place. A card that the button opened does not hide for lack of room; it scrolls (VIEW-11). After `Got it` (VIEW-12) the card is collapsed.

### 3.3 The selected location

**INFO-1 Altitude.** The panel shows `Altitude <m> m` for the crosshair, in whole metres. It shows `Altitude …` while it is being determined, and `Altitude unknown` when a tile it needs is unavailable. With the tiles in memory, it changes in the same frame as the crosshair. Elevation tiles are fetched only when needed. The altitude is determined again when the location changes (a zoom alone changes nothing) and when the network returns; an unknown altitude becomes known within 5 s of the network returning, if its tiles can now be fetched.

**INFO-2 Horizon of the crosshair.** The horizon is computed when the camera comes to rest at a new location, and again on the network's return if it was incomplete or the ground height was unknown. A change of zoom, date or time does not compute it again. A recently computed complete horizon of the same location MAY be reused.

### 3.4 Time and sun information

**INFO-3 Information panel.** The information panel is always shown. Top to bottom: the date chip, the time chip and `Now`, a row that stays in place while the rest scrolls; the state badge and the headline; the time tape; a footer with the `Details` toggle and the progress; and, when expanded, the details. On a typical phone with the details collapsed, the panel fits without scrolling, even with a headline of two lines.

**INFO-4 Date and time.** The date chip shows `<Weekday> <d> <Mon>`, with the full English weekday and the three-letter English month, and the year only if it is not the current year: `Sunday 21 Dec`, `Sunday 21 Dec 2025`. The time chip shows `HH:mm`, followed by the UTC offset (`UTC`, `UTC+1`, `UTC+5:30`) on a day whose offset changes. Tapping the date chip opens the platform's date picker, which offers at least 2000-01-01 to 2100-12-31; `OK` sets that date and keeps the wall-clock time. Tapping the time chip opens a 24-hour clock picker; `OK` sets that wall-clock time on the selected date, and `OK` on an unchanged time keeps the instant, also a second occurrence. Any other way of closing a picker changes nothing. At launch, and after `Now`, the selected time is the current time truncated to the minute; it does not follow the clock.

**INFO-5 Time tape.** The time tape shows the selected day as a strip that moves under a fixed needle in the middle. Hour ticks every 60 real minutes from the day's start carry the wall-clock hour, `0` to `23`; a day with a clock change lacks or repeats a label. Dragging left moves to later times; during a drag the selected time is the step nearest the needle. A time between steps is shown at its exact position, a time after the last step at the last step. A fling slows down like the platform's lists and stops on a step; a tap selects the step nearest the tapped point; the needle stops at the day's first and last step. For assistive technology the tape is one adjustable control, `Timeline`, with the value `HH:mm` and the actions `Earlier` and `Later`, one step each. The step is 5 min with the overlay `Off`, and the resolution's step (OVL-9) with `Sun & shade`. While `Sun & shade` is selected, the selected time is always on a step.

**INFO-6 Strip and progress.** The strip shows one state per step for the crosshair at rest: night, sun, shade, unknown, or not computed yet. Night (upper edge at or below 0°) is known at once and wins over the rest. Otherwise, with `Sun & shade` at zoom 11 or more, a step's state is that of the overlay cell under the crosshair in the overlay's day (OVL-3, OVL-7); else it is the crosshair's own sunshine state. The strip keeps its states while the camera moves and changes to the new location at rest. The footer shows the progress, `<p> %`, rounded down: the share of the day's steps that are ready to show.

**INFO-7 State badge.** Beside the headline, a badge of fixed width shows the sunshine state at the selected time:

| State at the crosshair | Badge |
| --- | --- |
| sun | `Sun` |
| shade, upper edge at or below 0° | `Night` |
| shade, upper edge above 0° | `Shade` |
| unknown | `Unknown` |
| not computed yet | `…` |

**INFO-8 Headline.** The headline gives the day's sun periods at the crosshair: `Sunshine 10:09–14:51, 15:11–15:52`,`Sunshine none this day`, `Sunshine …` while computing, or `Sunshine unknown`. A period that runs to the end of the day ends at `00:00`. A time carries its UTC offset when that differs from the selected time's. The headline shows `Sunshine …` as soon as the crosshair moves, and updates at rest, on a change of date, and when the network returns after an unknown or incomplete result. A change of date or time alone never shows `…`. It wraps, never inside a period, and is never cut off.

**INFO-9 Details.** The details show, as label and value: `Altitude`, `Day length` (`<h> h <m> min`), `Azimuth` (whole degrees, 360 shown as 0, and the 8-point compass direction: `127° SE`), `Elevation` (apparent, one decimal: `23.4°`), `Sunrise`, `Sunset`, `Civil dawn` and `Civil dusk` (`HH:mm`, with the UTC offset where it differs from the selected time's, or `none this day`), then `Sun above the horizon all day` or `Sun below the horizon all day` where neither sunrise nor sunset occurs, then `Time zone` with the zone's IANA id. All of them are astronomical (SKY-3), for the crosshair and the selected day and time. The details toggle is collapsed at the first launch and remembers its state.

**INFO-10 Sun line.** A line from the crosshair points towards the sun's azimuth, north up, about two ninths of the map's shorter side long, stopping before any control. It is solid in sun, dashed in shade, and dotted when unknown or not computed yet.

It ends in a sun symbol, a disc with an Ink edge, so that the line explains itself. The disc is filled Sun where the badge (INFO-7) reads `Sun`, empty for `Shade`, filled Night for `Night`, hatched (LOOK-3) for `Unknown` and Fog for `…`.

**INFO-11 Following input.** The sun's position, the details and the sun line follow the location and time continuously. Intermediate inputs may be skipped; the final values always belong to the last input.

### 3.5 Sun & shade overlay

**OVL-1 Toggle.** The overlay toggle offers `Off` and `Sun & shade`. Every launch starts with `Off`. With `Off` there is no overlay, no status card and no work or tile request for it.

**OVL-2 Zoom.** Below map zoom 11, `Sun & shade` draws and computes nothing, and the status card says `Zoom in to see sun and shade`.

**OVL-3 Cells.** At zoom 11 or more, the overlay covers the whole map view, the parts behind controls included, with square cells no larger than the resolution's cell size (OVL-9). Each cell is in sun, in shade or unknown, decided at one point in it by LIGHT-1. All cells of an overlay use the sun's position at the centre of the map view at one instant, at most 2 min from the selected time.

**OVL-4 Accuracy.** At zoom 12 and more, at least 99.5 % of the cells agree with the sunshine state at their point (LIGHT-1, with the overlay's sun); from zoom 11 up to 12, at least 99 %. At the crosshair, the information panel is authoritative; the overlay may differ from it within one cell of a shadow edge.

**OVL-5 Appearance.** The overlay is fixed to the terrain and drawn between the map tiles and the position dot. Shade is tinted Shade, sun is left clear, and unknown is hatched (LOOK-3), at the `Overlay opacity` (default 60 %). Cell edges are crisp. Changing the opacity computes nothing again. The status card shows the overlay's notice; without a notice there is no status card. The legend of `Shade` and `Unknown` is in the attribution card (VIEW-13).

**OVL-6 When it is computed.** The overlay of the selected time is computed when the camera comes to rest (a window resize included), when the time, date or resolution changes, and when the network returns while a shown cell is unknown. A newer cause cancels the running computation. Until its replacement is ready, the previous overlay stays, moving and scaling with the map; parts that no overlay covers stay clear. `Computing sun and shade …` shows while part of the view lacks the overlay of the selected time at the current resolution. While the tape is dragged, intermediate steps may be skipped, but the final one is always shown.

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

**POS-1 Location button.** The location button is always on the map screen, online or offline. It is idle at launch (icon `location_searching`), waiting while it waits for a position (the same icon, pulsing), and ready while a fresh position is known (icon `my_location`); it turns idle again when the position gets old. A fresh position makes it ready from every state, also one that arrives without a tap (POS-4). A tap moves it from idle to waiting, from waiting back to idle, and, when ready, centres the map on the latest position at the current zoom, at once. The map moves to the user's position only on such a tap, and once after launch for `Start at` `My location`.

**POS-2 Permission.** The app asks for location access only on a tap of the button or when the user chooses `Start at` `My location`; never at launch and never for background use. It offers precise and approximate access. When the user allows access in the dialog a tap opened, that tap goes on as a tap with access. When access is refused for good, a tap shows `Location access is off for Sunshine.` with a `Settings` action that opens the app's system settings. When the device's location is switched off, a tap shows `Location is switched off.` with a `Settings` action that opens the location settings (iOS: the app's page, APPLE-2). With approximate access only, each tap also shows `Approximate location only. Allow precise location for your exact position.` With approximate access the app uses a position as the platform gives it, which the platform may place up to 0.04° in latitude and in longitude from the device's own (about 3 to 4.5 km in the Alps); a tap centres the map there. A withdrawn access, found at a tap or on return to the app, removes the dot without a notice. `My location` stays selected for `Start at` whatever the answer; while access is missing, Settings notes `Location access is off: the map opens at the last view.`

**POS-3 Notices.** Location notices are short and non-blocking, with one text and at most one action. Each stays at least 8 s, or until the user acts while a screen reader is on. A new notice replaces the old one. Web: no action; the notice is announced as a status message.

**POS-4 Position dot.** While access is allowed and the map screen is visible, the map shows the user's latest position, without a tap; access granted in the system's settings shows it with the next position. It is a red dot with a translucent circle of the reported accuracy; there is no heading. A position is fresh for F after it was received with the map screen visible, where F is between 20 s and 60 s (GEN-3). When the app returns from the background, the last position is old until a new one arrives. An old position is drawn grey. There is no dot before the first position.

**POS-5 Updates.** Positions are received only while the map screen is visible, at most once per second, at the highest accuracy, also without network. They stop in the background, with the screen off and on every page.

### 3.7 Place search

**FIND-1 Search page.** The search pill opens `Search`, online or offline. The field is empty and focused, with the keyboard shown, and reads `Search places or coordinates`; a clear button appears while it holds text. Distances, bias and order use the map centre at the time the page opened. While the list has entries for a typed text, it ends with the search attribution (SRC-2), linked.

**FIND-2 Typing.** On every change of text, and when the device goes online or offline:

- an empty text shows the recent entries (FIND-8), online or offline;
- coordinates (FIND-6) show one entry for them, without a request;
- any other text shows the matching saved places at once, and then, online and with 3 or more characters, after a pause of 250 ms to 1 s (GEN-3), a saved answer that may be reused (FIND-5) or a new request to Photon (NETW-7).

Each change cancels the previous one's work and request, so at most one request runs. A failed request is not retried.

**FIND-3 Notice line.** Offline, the notice line reads `Offline · showing saved places`. While a request runs, it reads `Searching…`. After a failed request, it reads `Search unavailable · showing saved places`. `No places found` stands where the list is empty after an answer, or offline or after a failure when no saved place matches.

**FIND-4 Results.** Each entry shows a title, a second line `<kind> · <place>, <region>, <country code>`, and the distance at the right. The title is the result's name; without a name, its street and house number, or the street alone. The kind is `address` for a house number without a name, `street` for a street, else Photon's `osm_value` with `_` as spaces (its `osm_key` when the value is `yes`); the place is the city, else the county; missing parts are left out. The distance is rounded half up and written in whole tens of metres while it rounds to less than 1000 m (`170 m`), with one decimal of a kilometre while it rounds to less than 10.0 km (`1.0 km`), else in whole kilometres (`16 km`). Results without a name or street, or beyond the map's latitude limit, are dropped. Two entries with the same name, ignoring case and accents, within a distance between 200 and 500 m (GEN-3) are one; the first is kept. The saved matches are sorted by distance; an answer's results replace them, in Photon's order. The list holds at most 10 entries.

**FIND-5 Saved places and answers.** Every result of an answer that is not dropped is saved as a place, once per map object, and every answer is saved, empty ones included. A saved place matches when every typed word starts a word of its title, in any order, ignoring case and accents. Online, a saved answer for the same text and bias that is younger than `Reuse searches for` (CFG-1) is shown without a request; an older one is replaced by a new request. Offline, saved answers are not used. At most 20 000 places and 20 000 answers are kept; beyond that, the ones saved longest ago are removed. Otherwise saved data stays until `Clear saved places`. Typed coordinates are never saved.

**FIND-6 Coordinates.** The search recognises, offline and online, decimal degrees (with signs or N/S/E/W), degrees-minutes-seconds (with hemisphere letters) and Swiss LV95 (two 7-digit numbers, either order, with or without `'`). Minutes may be marked with `′`, `'` or `’`, seconds with `″`, `"` or `”`; `’` also counts as the `'` of LV95. A latitude beyond the map's limit, a longitude beyond ±180°, minutes or seconds of 60 or more, or LV95 outside its area of use (EARTH-5) are searched as names. Decimal degrees without letters are latitude first. The entry's title repeats the typed values in their own format; its second line reads `coordinates`.

**FIND-7 Choosing a result.** Choosing an entry closes the page and centres the map on it, at once. An entry whose extent does not fit at zoom 13 gets the largest zoom at which it fits, at least 5; any other entry gets the current zoom, kept within 13 to 17. The time and the overlay stay as they were. The choice cancels a pending move to the user's position (VIEW-9).

**FIND-8 Recent entries.** When the search page closes, it records one recent entry: the chosen entry, or, when the page is left without a choice, the text in the field, trimmed and with its whitespace collapsed, if it is not empty. Coordinates (FIND-6) are never recorded, whether chosen or typed. An entry that is already recorded, the same map object or the same text ignoring case, moves to the top instead, as it was first recorded. Only the 5 most recent entries are kept. While the field is empty, the list shows the heading `Recent` and the 5 most recent entries, the most recent first, without the search attribution; with none, the list is empty. A place shows as in FIND-4, with its distance from the map centre; a text shows itself as the title and `search` as its second line, without a distance. Choosing a place acts as FIND-7; choosing a text puts it into the field, as if typed. Recent entries are kept across restarts as saved places are (KEEP-1, PRIVACY-3), and `Clear saved places` removes them.

### 3.8 Offline regions (apps)

**REG-1 Kept tiles.** The apps keep every map and elevation tile they fetch, and a 404 as "not published". A kept tile is used without a request while it is fresh (NETW-5), and whatever its age while offline. A tile that cannot be stored for lack of space is used without being kept, and nothing fails.

**REG-2 Offline maps page.** The first entry of `Settings` is `Offline maps`, with the line `Download areas to use without a connection`. The page holds the button `Download visible area` with an information line, the list `Regions` (or `No offline regions yet`), and the storage used: `Map tiles: <n> MiB` and `Elevation tiles: <n> MiB`. Leaving the page never stops a download.

**REG-3 Adding a region.** The area to download is the map view as it was when `Settings` opened. The button is disabled, with the reason on its line, below map zoom 11 (`Zoom in to map zoom 11 or more to download an area`) and when the area crosses the 180° meridian (`Areas across the 180° meridian cannot be downloaded`). Otherwise the line shows `<w> × <h> km, <m> map tiles and <d> elevation tiles, about <t> min`, where t is the larger tile count divided by 5 requests per second, rounded up; the counts are within ±2 %. A tap adds the region at the top of the list and disables the button with `Added to the list below.` until the page is opened again. There is no size limit and no free-space check.

**REG-4 What a region holds.** A region holds the map tiles of tile zooms 6 to 17 over its area, and the elevation tiles that the horizon (TERR-4) and the overlay need anywhere in it: its area plus a margin of the table's distance for each zoom. Offline, inside a complete region, the app works as it does online: no blank map tile at map zooms 5 to 17, and the same altitude, horizons and overlay.

**REG-5 Downloading.** Regions download one at a time, in the order added, in the background and with the screen off (iOS: for as long as the platform allows; a stopped download resumes when the app is next opened, APPLE-3), over any network, mobile data included. Tiles already stored count without a request. The progress is (tiles stored or known to be missing) ÷ (all tiles), rounded down, 100 % only when complete. An interruption (offline, low storage, the app ended, a restart) resumes by itself once the device is online and storage is no longer low; stored tiles are not fetched again. Android shows a silent, ongoing notification `Downloading offline map`, with the text `<p> %` and a progress bar, while a region downloads; it asks for the permission to notify when a download starts, and without it downloads anyway. iOS shows no notification of the app's own.

**REG-6 Region list.** Each region shows its name, which is the map centre when `Settings` was opened, in the current `Coordinates` format, a status line, and a delete button. The status reads `yyyy-MM-dd · <size> MiB` when complete, `Downloading <p> %`, `Waiting`, or `Incomplete (<p> %) · waiting for network` or `· waiting for storage`. On iOS, a region whose download the platform stopped reads `Paused · open Sunshine to continue` until the app is opened again. Deleting asks `Delete the offline region <name>?` with `Cancel` and `Delete`. A deleted region disappears at once and its download stops; tiles that another region uses stay with it, and the rest become browsed tiles. Regions cannot be renamed and are not drawn on the map.

**REG-7 Browsed tiles.** Tiles that belong to no region are browsed tiles. Each kind, map and elevation, is kept within `Browsed tiles limit` (CFG-1), removing the least recently used first; lowering the limit removes them at once. `Clear browsed tiles` in `Settings` removes all browsed tiles without asking, then reads `Browsed tiles cleared` (or `Browsed tiles could not be cleared`); it is disabled with `Not available while a region is downloading` while a region downloads. While a download only waits for the network or for storage, it stays available, so that the user can free space.

### 3.9 Settings, About and debug

**CFG-1 Settings.** The `Settings` page holds these entries, in order. Each shows its current value; a choice opens a single-choice dialog whose `Cancel` changes nothing. Every change takes effect at once, without a restart: `Overlay opacity` at the latest when the slider is let go, `Custom resolution` when its page is left.

| Section | Entry | Values | Default |
| --- | --- | --- | --- |
| – | `Offline maps` (apps) | page | – |
| `Display` | `Coordinates` | `Decimal`, `Degrees, minutes, seconds`, `Swiss grid LV95` | `Decimal` |
| `Display` | `Keep screen on` | off, on | off |
| `Map` | `Start at` | `Last view`, `My location`, `Alps overview` | `Last view` |
| `Map` | `Overlay opacity` | 20 % to 90 %, in steps of 10 % | 60 % |
| `Calculation` | `Shade resolution` | `Fast`, `Normal`, `Detailed`, `Custom` | `Normal` |
| `Calculation` | `Custom resolution`, while `Custom` is selected | page | values of `Normal` |
| `Storage` | `Browsed tiles limit` (apps) | 128, 256, 512, 1024, 2048 MiB, each for map and for elevation | 512 MiB |
| `Storage` | `Clear browsed tiles` (apps) | button | – |
| `Storage` | `Reuse searches for` | 1 hour, 1 day, 7 days, 30 days, 365 days | 30 days |
| `Storage` | `Clear saved places` | button | – |
| `Debug` | `Timings`, `Tiles`, `Day state`, `Agreement check` | off, on | off |
| `About` | version, licence, attributions, credits | – | – |

**CFG-2 Effects.** `Coordinates` sets the format of every position shown. `Keep screen on` keeps the screen on while the map screen is in front (web: a screen wake lock; the entry is hidden where the browser has none). `Clear saved places` removes every saved place, answer and recent entry without asking, then reads `Saved places cleared`, or `Saved places could not be cleared. Try again.`

**CFG-3 About.** About shows `Sunshine <version>`, `Licence: Apache-2.0` (linked to the licence text), the three attributions of SRC-2, each linked to its first address, `Icons: Material Symbols (Apache License 2.0)` and `Font: Atkinson Hyperlegible Next and Mono (SIL Open Font License 1.1)`, and an entry `Open-source licences` with the notices of the bundled libraries.

**CFG-4 Debug.** The four debug switches exist in every build, releases included. While one is on, the map screen shows a debug box with its group of lines, each the latest value since launch:

- `Timings`: the duration of the last horizon (with the part spent on tiles), sun periods, overlay and whole day;
- `Tiles`: per data source (network, storage, memory, unavailable), the tiles read for the overlay and for the horizon, and the memory used;
- `Day state`: the steps ready of the day, the cell and step, the area and zoom, the share of reused cells, and the kept days;
- `Agreement check`: once per shown overlay, in the background, the share of at least 50 random cells that agree with LIGHT-1 at their point.

The debug box never scrolls and never covers the crosshair.

### 3.10 Common states and persistence

**STATE-1 Loading, unknown, empty, error.** Loading shows in place: `…` in the headline, the altitude and the badge; steps not computed yet and the progress on the tape; the computing notice; the previous overlay until the new one is ready; a dotted sun line; `Searching…`; a download's status. Unknown shows as `unknown`, the `Unknown` badge, hatching or a dotted sun line (PRIN-2). An empty list or an absent value is said in words. An error appears as text next to what it concerns, never as an error dialog.

**STATE-2 Offline notice.** Offline means no working internet (web: what the browser reports). While offline, the map screen shows `You are offline. Map tiles may be missing.`, which is not styled as an error and blocks nothing. Within 5 s of the network's return the notice disappears and the visible tiles that failed are requested again, without user action, within the limits of section 5. Web: `Loading slowed to spare the free map servers.` shows while the website's own request limits (NETW-4) have held a needed request back for 2 s or more; the offline notice wins over it.

**STATE-3 What a launch resets.** The selected time (now), the overlay (`Off`), the location button (idle) and the attribution card (expanded) start fresh at every launch.

**STATE-4 What persists.** The settings, the custom resolution, the debug switches, the last view, whether the details are expanded and whether the first-run hint was dismissed persist across restarts and updates, and are read before the first map frame. A missing or invalid value falls back to its default, each value on its own; storage that cannot be read gives all defaults. Stored values never prevent the app from starting. Web: they live in the site's storage; where the browser refuses storage, the website works without saving.

### 3.11 Look and accessibility

**LOOK-1 Colours.** The app has a light appearance only. These colours carry meaning and are used only for it:

| Colour | Value | Meaning |
| --- | --- | --- |
| Paper | #FFFFFF | every surface |
| Ink | #14202B | text and icons |
| Slate | #4A5866 | secondary text |
| Sun | #FFC400 | sun; also what is selected and the primary action, always with Ink text or an Ink edge |
| Shade | #3A6496 | terrain shade |
| Night | #0E1B2C | night |
| Fog | #E1E6EB | no tile, not computed yet, ground of the unknown hatching |
| Hatch | #66717D | the stripes of the unknown hatching |
| Here | #D42A20 | the fresh position; destructive actions |
| Stale | #8A949E | an old position |

**LOOK-2 Type and icons.** Text is set in Atkinson Hyperlegible Next (the debug box in its Mono cut), and icons are Material Symbols Rounded, both bundled with the app. Body text is at least 16 pt and no text is below 12 pt; no label is set in capitals only. Native controls and dialogs keep the platform's own fonts and icons.

**LOOK-3 Unknown hatching.** One pattern of diagonal Hatch stripes on Fog means unknown everywhere: on the map, the tape and the legend. On the map it is fixed to the terrain, continuous across cells and steps, and always distinguishable from shade.

**LOOK-4 Motion.** Motion happens only in answer to the user: expanding the details, tap to centre, zooming by double tap (web: also the wheel), page transitions, and the waiting pulse of the location button. Each ends within 300 ms, except the pulse. With reduced motion on, all of them happen at once and the pulse becomes a steady, dimmed icon. Drags follow the finger.

**LOOK-5 Accessibility.** Touch targets are at least 48 × 48 pt; links inside text at least 24 × 24 pt. Text contrast is at least 7:1, except the destructive red, placeholders and disabled labels, and white on Shade, which are at least 5:1. A control without visible text has a fixed accessible name, such as `Settings`, `My location`, `Map information`, `Search places`, `Show details`, `Back`, `Clear` or `Delete region`. Status messages are announced without moving the focus. The map offers `Zoom in` and `Zoom out` actions. Text follows the system text size up to each platform's limit (section 6); layouts grow, wrap or scroll and never cut text.

**LOOK-6 Test ids.** Every element that the shared tests touch or read carries a stable test id, the same on every platform: unique on its screen, independent of language, state and content. `openspec/STEPS.md` lists the ids, and the states that tests read but users do not see, such as a tape step's state or the sun line's style.

## 4 Performance guardrails

### 4.1 The app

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
| CI | a build machine with at least 2 cores |

On a device whose map view is within ±15 % of 340 000 pt², the budgets of work over the view (the overlay, its day, their data) scale with the ratio of its area to 340 000 pt².

**BUDGET-2 Checks.** CI checks only budgets of 20 ms or less for computations on data already in memory, and ratios measured in the same run; these timing tests run one after another in a job of their own and give the same verdict in every run. Every other time budget is a manual check on the reference device, read from the debug timings or from timing records of the same quantities, as the median of 3 runs, at least once per platform. Data volumes are checked on CI by counting the tiles read.

**BUDGET-3 Responsive.** While the user pans the map or drags or flings the time tape, no two frames are more than 100 ms apart, whatever runs in the background; the map SHOULD follow at the display's frame rate. Storage and network never block the interaction. A tap on the location button shows its new state, and starts the map's move, within one frame (16 ms). Opening or leaving a page SHOULD take at most 100 ms.

**BUDGET-4 Work.** Each budget runs from the moment the work can start (for terrain work, the camera at rest):

| Work | Budget | Check |
| --- | --- | --- |
| Sun position, events and day length for a new time or location | ≤ 5 ms | CI and device |
| Altitude, with its tiles in memory | < 0.1 ms | CI |
| Horizon, tiles in memory | ≤ 300 ms | device |
| Horizon, tiles in storage (up to 53) | ≤ 2 s | device |
| Horizon with tiles unavailable (offline), against the same horizon online | ≤ 1.1 × | CI |
| Sun periods of a day, from a computed horizon | ≤ 50 ms | device |
| Overlay of one time, tiles in memory, at zoom 12 and 11 | `Fast` ≤ 250 ms, `Normal` ≤ 500 ms, `Detailed` ≤ 1 s | device |
| Overlay of one time, tiles in storage (about 70) | ≤ 3 s | device |
| Overlay of one time at night (SKY-4) | ≤ 20 ms | CI and device |
| Showing an overlay step already computed, after a change of time, date, toggle or return to the app | ≤ 100 ms | device |
| A tape step's colour, after its state is known | ≤ 100 ms | device |
| Whole day of the overlay, tiles in storage | SHOULD ≤ 110 s | device |
| Day after a pan of half a screen, with the earlier day kept | ≤ 80 % of a fresh day | device; CI as a ratio on flat terrain |
| Showing a kept day again, for each of the 4 most recently used days | ≤ 100 ms | device |
| Saved places matching a changed text, with 20 000 saved places | ≤ 50 ms | device |
| An answer of 10 results, parsed, saved and listed | ≤ 50 ms | device |

**BUDGET-5 Data volume.** In the Alps, at the reference setup, with nothing stored: an altitude MUST read at most 4 elevation tiles of zoom 12; a horizon SHOULD read at most 53 elevation tiles (about 7 MB); a new screen's overlay SHOULD read at most 70 (about 10 MB). CI counts the tiles read from the pinned tile sets of `spec/testdata/`; a count above its limit fails, also where the limit is a SHOULD.

**BUDGET-6 Memory.** On the reference device the app is never stopped for lack of memory while it computes a horizon, an overlay or a whole day, and it keeps the recall of BUDGET-4.

**BUDGET-7 Web.** The website meets the responsiveness of BUDGET-3 in the Android reference phone's browser, and every other budget on the web reference laptop. In the phone's browser it also meets the time budgets of BUDGET-4 from the horizon down to the showing of kept days at twice their value; ratios and data volumes stay as they are.

### 4.2 Developer experience

These guardrails keep the work on Sunshine fast for agents and for the product owner. An agent that waits more than about 5 minutes for a result loses its prompt cache and pays for its whole context again, so every loop an agent waits on stays well under that, and full suites run on CI or in the background. CI and the product owner's review check these rules; they need no scenarios (QA-1).

**DX-1 One command each.** Each implementation documents one command each to install its pinned toolchain, build it, run the app locally (web: a local server; apps: on an emulator or simulator), run its tests, and run every CI check locally (GEN-9). From a fresh clone, the documented prerequisites alone lead to a passing local check.

**DX-2 Targeted runs.** One scenario, one case, all scenarios of one rule id, and the tests that failed in the last run can each be run on their own, by name or id, locally and on CI.

**DX-3 Feedback times.** Measured as the median of the last 3 runs on the CI machine (BUDGET-1), or locally where stated:

| Loop | Budget |
| --- | --- |
| The quick local check (`--quick`) | ≤ 1 min |
| The fast CI jobs: spec validation, checks, unit tests and cases of every platform | ≤ 5 min |
| One scenario, run locally, app start included | SHOULD ≤ 30 s |
| A build after a change to one file, locally | SHOULD ≤ 1 min |
| A clean build of one platform on CI | SHOULD ≤ 10 min |
| Full CI of a pull request, for the platforms it touches (DX-4), wall clock | SHOULD ≤ 20 min |
| iOS: the same with the simulator's jobs on GitHub's macOS runners | SHOULD ≤ 60 min, the verdict of the jobs on Linux ≤ 10 min |

A change that makes CI slower than its budget makes an effort to improve it again.

**DX-4 What CI runs when.** A push to a branch without a pull request runs only the fast jobs of DX-3. A pull request also runs, for each platform it touches, the scenario suite, split into parallel shards of similar duration, and the timing tests in their own serial job (BUDGET-2). It touches a platform when it changes a file of that platform's folder, and every platform when it changes the spec, the scenarios, `openspec/STEPS.md`, a shared tool or CI itself. On the apps, the device jobs run the journeys (QA-1), the timing tests and the cases; the harness's self-test runs on the device for the steps that these use, when the pull request changes what it tests. `main` runs after each merge what a pull request that touches every platform runs.

**DX-5 Readable failures.** A failing scenario names the failing step; a failing case names the value with its expected value, actual value and tolerance. A failing test of the user interface keeps a screenshot and a trace, which CI keeps as artifacts with the test report.

**DX-6 Builds to try.** Every pull request's CI provides the installable build of its platform (GEN-15) as an artifact, so the product owner can try a change without building it (iOS: a simulator build for a Mac's simulator, until signing is decided). CI publishes the website of `main` to its host.

## 5 External limits

### 5.1 Data sources

**SRC-1 Fixed sources.** The map, the elevation data and the place search each come from one fixed source. No other source, and no online service for the elevation of single points, is used.

| Data | Source | Request | Format |
| --- | --- | --- | --- |
| Map | OpenTopoMap | `https://tile.opentopomap.org/{z}/{x}/{y}.png` | PNG, 256 px, tile zooms up to 17 |
| Elevation | Mapterhorn | `https://tiles.mapterhorn.com/{z}/{x}/{y}.webp` | lossless WebP, 512 px, Terrarium encoding, zooms 10 to 14 used |
| Place search | Photon by komoot, public instance | `https://photon.komoot.io/api/` | GeoJSON |

What these servers allow, as far as they publish it:

- None of them publishes a rate limit. Photon's terms ask for fair use and throttle heavy users; it gives no availability guarantee, and its answers sometimes take 5 to 10 s. Mapterhorn publishes no usage policy for its tiles; its maintainers are asked before a public release.
- All three allow requests from any web origin (CORS), which the website depends on. OpenTopoMap's cross-origin preflight allows only standard headers.
- Mapterhorn answers 404 where no data is published; at zoom 12 and coarser that is the open sea, which counts as 0 m (TERR-2).

**SRC-2 Attribution.** The map screen's attribution card shows exactly these lines, followed by its legend (VIEW-13):

- `Map data: © OpenStreetMap contributors, SRTM | Map style: © OpenTopoMap (CC-BY-SA)`, where `OpenStreetMap` links to <https://www.openstreetmap.org/copyright>, `OpenTopoMap` to <https://opentopomap.org> and `CC-BY-SA` to <https://creativecommons.org/licenses/by-sa/3.0/>;
- `Elevation: © Mapterhorn and its sources`, where `Mapterhorn` links to <https://mapterhorn.com/attribution/>.

Search results end with `Search: Photon by komoot, © OpenStreetMap contributors`, where `Photon` links to <https://photon.komoot.io/> and `OpenStreetMap` to <https://www.openstreetmap.org/copyright>. About shows all three (CFG-3).

### 5.2 Network etiquette

**NETW-1 Servers.** The app sends requests only to the servers of SRC-1, over HTTPS. The only exceptions are the website's own origin, from which it loads its own files, and links the user opens.

**NETW-2 Identification.** (apps) Every request carries the User-Agent `Sunshine/<version> (Android; com.sunshine.app)` on Android and `Sunshine/<version> (iOS; <bundle id>)` on iOS, replacing any that a library sets. Web: the browser identifies the website by its `Referer` and `Origin` headers, which the website never suppresses; it adds no custom header to a request.

**NETW-3 Only what is needed.** Elevation tiles are requested only for a location the app evaluates, and map tiles only to show the map; in the apps also for a region download. A tile that several computations need at the same time is requested once. (apps) A stored tile that is fresh is not requested.

**NETW-4 Concurrency and rate.** Requests in progress never exceed these limits, per server:

| Requests | Limit |
| --- | --- |
| Map tiles for the map | 20 in progress |
| Elevation tiles for altitude, horizon and overlay | 5 in progress |
| Region downloads (apps) | 2 in progress and 5 started in any second, on top of the above; map and elevation requests for browsing never wait for them |
| Photon | 1 in progress (FIND-2) |

Web: in addition, each browser tab starts at most these requests, counted from the page load, whether the server or the browser's cache answers them:

| Server | In any 10 s | In any 60 min |
| --- | --- | --- |
| `tile.opentopomap.org` | 150 | 3000 |
| `tiles.mapterhorn.com` | 400 | 2000 |
| `photon.komoot.io` | 10, and 1 in any second | 120 |

A request over a limit waits until it may be sent; it has not failed, and a result that waits for it is not unknown. A waiting request that is no longer needed is dropped unsent.

**NETW-5 Caching.** (apps) A stored tile, or a stored 404, is fresh for its `Cache-Control: max-age`, else until its `Expires`, else for 7 days. For max-age, its age is the answer's `Age` header plus the time since it was received (RFC 9111). An expired tile needed while online is revalidated with a conditional request (`If-None-Match` with its ETag, else `If-Modified-Since` with its `Last-Modified`); one without either is fetched again. A `304` makes the stored tile fresh again; a `200` replaces it. Region downloads do not revalidate tiles already stored. Web: tiles live only in the browser's HTTP cache; the website never bypasses it, for example with cache-busting parameters.

**NETW-6 Answers and timeouts.** For a tile, only a 404 means "not published" (TERR-2); every other error status, such as 401, 403, 429 or 503, a timeout, a network error or an unreadable answer is a failure, and is never recorded as missing. For Photon every error is a failure. On a failure, a stored tile is used whatever its age; without one, a map tile stays blank and an elevation tile is unavailable. A map tile request fails when no data, headers included, has arrived for 10 s, an elevation tile request when none has arrived for 20 s; in the apps either also fails when no connection is made within 10 s. A Photon request fails when its answer is not complete within 10 s. The apps run these timeouts themselves; a library's own timeout is only a backstop that fires later.

**NETW-7 Search requests.** A search request sends the text, trimmed, with its whitespace collapsed and in lower case; the map centre as bias, rounded half up to 0.1°; a limit of 10 results; and no language. Photon sends no validators, so no conditional request is sent; a saved answer is reused as FIND-5 says, also beyond Photon's own `max-age` of 1 hour.

**NETW-8 Retries.** Failed requests are never repeated in a loop:

- An elevation tile is requested again only when its need changes (the camera rests at another location or another area) or the network returns.
- A map tile still needed is requested again by itself, after a wait of at least 1 s that grows with each failure.
- A search request is not retried; the current text is handled again when the network returns or the text changes.
- (apps) A region's tile is tried again after 5 s, then after waits that double up to 5 min, until it is obtained or the region is deleted.

**NETW-9 Server pause.** When a server answers 429, or 503 with `Retry-After`, no request goes to that server before the time `Retry-After` gives, or for 5 s after a 429 without it. Requests to the other servers go on. A request needed during the pause waits for its end, or is dropped when no longer needed; it has not failed. Region downloads still wait as NETW-8 says. Web: a `Retry-After` that the browser does not let the page read counts as absent.

### 5.3 Storage

**KEEP-1 Persistent data.** (apps) Kept tiles, regions, saved places and answers, and the settings are kept in the app's own persistent storage: across restarts, updates and device restarts, and not where the system or the user clears caches. They are removed only by the app's own rules or when the user deletes the app's data or the app. Web: settings and saved places live in the site's persistent storage; clearing the site's data is a fresh install.

**KEEP-2 Intact tiles.** (apps) A tile is stored completely or not at all; after an interruption, a partial tile is never used.

**KEEP-3 Low storage.** (apps) While the device's storage is low (Android: while the platform's job scheduler counts storage as low; iOS: APPLE-3), region downloads pause, and resume by themselves when it is no longer low (REG-5).

**KEEP-4 Sizes.** (apps) Sizes are shown in whole MiB, rounded half up, and count the tiles' data, not the space they take on the device.

### 5.4 Privacy

**PRIVACY-1 No tracking.** The app contains no analytics, advertising, third-party crash reporting or accounts.

**PRIVACY-2 What leaves the device.** A tile request reveals the tile; a search request reveals the typed text and the rounded map centre. The device's position is never sent anywhere.

**PRIVACY-3 Local data.** Settings, saved places, tiles and regions stay on the device. (apps) Saved places, tiles and regions are excluded from the platform's backups and device transfers; settings follow the platform's backup.

## 6 Platforms

### 6.1 Android

**ANDROID-1 Devices and identity.** The app runs on Android 10 (API level 29) and newer, on phones and tablets, in portrait and landscape, split screen and free windows included, also without Google Play services. Its application id is `com.sunshine.app` and its name `Sunshine`; it is delivered as an APK built by CI: until signing is decided, a debug-signed build of the release build type, with the version `0.<generation>.0`. Signing, icon, channel and version 1.0.0 are decided by the product owner before a public release.

**ANDROID-2 Permissions.** Of the platform's permissions, the app uses only: internet and network state; precise and approximate location while in use; notifications (Android 13 and later), for the download notification; a foreground job of the data-sync kind; and boot completed with a wake lock, for downloads. A permission that the app defines for itself, as AndroidX adds one, does not count. It asks for location and notifications only as POS-2 and REG-5 say.

**ANDROID-3 Platform behaviour.** Positions come from the platform's own location service, not from Google Play services. The device is online while its default network has validated internet access. Region downloads run as background work that the platform resumes after the network returns, storage recovers, the process ends or the device restarts; while one runs it is a data-sync foreground job with its notification in the channel `Offline downloads`, and where the platform refuses that job it continues as ordinary background work without the notification. The overlay's day keeps computing while the process runs in the background. Back is the system back; on the map it closes the map screen, so that the next start is a launch on every Android version. A start for which the platform holds the app's saved state restores it and is no launch (VIEW-4); every other start is a launch: after Back on the map, after the user removed the app from the recent apps, after a force stop or a device restart. Data lives in internal storage, not in the cache directory. Every font scale the system offers is supported. Controls follow Material Design; the clock picker is 24-hour whatever the device's setting.

### 6.2 iOS

**APPLE-1 Devices and identity.** The app runs on iOS 26 and newer, on iPhone and iPad, in portrait and landscape, in every window size that the iPad's multitasking gives. It is named `Sunshine`; its bundle identifier is `com.sunshine.app` where that is free, else the one the product owner names. Signing, channel and version 1.0.0 are decided as on Android.

**APPLE-2 Location.** The app asks only for access while in use. The purpose text is `Sunshine shows where you are on the map and can move the map there.` Access with Precise Location off is approximate access. Access allowed once lasts for the session. `Settings` in a location notice opens the app's page in the Settings app.

**APPLE-3 Platform behaviour.** Region downloads run while the app is in front and, in the background, for as long as the platform allows, as a continued-processing task whose system progress may show. Where the platform stops them, the region reads `Paused · open Sunshine to continue` (REG-6), and they resume when the app is next opened, without fetching stored tiles again. The app shows no download notification of its own. Storage is low below 500 MiB free, counted with the space the system would purge for important use, and from a failed write for lack of space until 500 MiB are free again. The overlay's day computes while the platform allows, and resumes on return without computing finished steps again. Back is each page's back arrow and the swipe from the left edge. A relaunch after the system ended the app restores its state through the platform's scene restoration (VIEW-4); a start after the user closed the app is a launch. Data lives in storage the system does not purge. Every Dynamic Type size is supported. Controls follow Apple's Human Interface Guidelines; the clock is 24-hour. The date and clock pickers (INFO-4) are sheets with `Cancel` and `OK`. With VoiceOver, swiping up on the time tape acts as `Later` and swiping down as `Earlier`; both are also named actions.

### 6.3 Web

**SITE-1 Browsers and hosting.** The website works in the latest two major versions of Chrome, Edge, Firefox and Safari, on desktops, phones and tablets. It is a set of static files served over HTTPS, with no server of its own; every computation runs in the browser. It serves its scripts, styles, fonts and icons from its own origin. It is for the product owner's personal use and is not listed anywhere: every page carries `<meta name="robots" content="noindex, nofollow">`, and the site's root serves a `robots.txt` that disallows all crawlers where the host allows it.

**SITE-2 Online only.** The website has no offline regions, no `Offline maps`, no `Browsed tiles limit` and no `Clear browsed tiles`. Without network it shows what the browser has cached.

**SITE-3 Browser behaviour.** Every page load is a launch. Pages have no addresses of their own, but opening one adds a history entry, so that the browser's back acts as back. Heavy work SHOULD run off the main thread; a hidden page counts as the app in the background. Links open in a new tab.

**SITE-4 Pointer and keyboard.** Buttons, links, fields and dialogs are the matching HTML elements. The date and clock pickers (INFO-4) are the website's own dialogs with `OK` and `Cancel`, and the clock is 24-hour whatever the browser's locale. With a mouse, dragging pans the map, the wheel and a double click zoom about the pointer (one notch at most one level), and a click centres. With a keyboard, every control is reachable with Tab; on the focused tape, Left and Right act as `Earlier` and `Later`; Escape closes a dialog, else the page; on the focused map, the arrow keys pan by a quarter of the view and `+` and `-` zoom by one level. The focus is always visible.

**SITE-5 Location.** Positions come from the browser's geolocation. A refusal that the browser remembers counts as refused for good. The website shows no approximate notice and no `Settings` action. Where the browser reports access granted in an earlier visit, positions start when the map shows, without a tap.

**SITE-6 Text size.** The text size is the browser's font size and zoom; the layout holds up to 200 %.

## 7 Development process

### 7.1 Roles

**GEN-4 Product owner.** The product owner owns this spec, the pinned test data and the approved cases, and is the only one who merges into `main`. A merge is the approval: of a spec revision, of cases, and of the scenarios and code of a pull request. The product owner can overrule any design choice. The product owner reviews the spec, the scenarios, the cases and the trust-critical files (QA-8), and does not deeply review other code.

**GEN-5 Agents.** Agents own the code and its design and maintain them long term. They never change `spec/` or an approved case, apart from adding new cases in `spec/extra-cases/` (QA-4), never push to `main` and never merge a pull request. Commits and pull requests carry no attribution line and no link to a session.

**GEN-6 Gaps.** Where the spec is silent, unclear or contradicts itself, the agent takes the reading that best fits the rest of the spec and the principles of section 1, records it, and goes on. A small detail is the agent's decision (GEN-3). Only a contradiction, and a gap that a user meets in normal use, goes to the product owner: in the generation report, or in the pull request of a later change, with the reading taken and the tests that pin it. The product owner decides and revises the spec.

**GEN-7 One platform at a time.** Each implementation is generated in its own run, which never reads the code of another platform; it may read the documents in `docs/`. The website comes first, then Android, then iOS. No agent reads an earlier implementation of Sunshine: the first, kept under the tag `v1-final`, the website generated from draft 0.11, kept under the tag `v2-final`, or the history of `main` up to that tag. The session's folder holds no file of it that the tools load by themselves, such as a `CLAUDE.md` or `.claude/`; instructions or memories, also at user level, that describe it are reported to the product owner and not used.

### 7.2 Tests

**QA-1 Scenarios.** Behaviour is tested by scenarios in Gherkin, in English, in the OpenSpec specs under `openspec/specs/`, written with the one step vocabulary of `openspec/STEPS.md` that all three platforms implement. Every rule of sections 1 to 6, apart from those of 4.2, has at least one requirement whose name starts with the rule's id, and every requirement has at least one scenario, a case or a manual check; each example in a rule is the basis of a scenario. Each scenario names the platforms it runs on. A scenario named `Journey: …` is a journey: one run of the apps through several features in succession, written with the same vocabulary. A journey counts as its requirement's scenario. The scenarios are written from this spec alone, before any code, by an agent that has not seen an implementation, and checked by agents that did not write them. Once code exists, a run changes none of them; it may add its own. The one exception is a scenario of the run's own that contradicts this spec through a writing error: the run may correct it when a checker that did not write it confirms the error, and the generation report lists each correction with the old and the new text. Later runs take the approved scenarios as input and change them only where a rule is new or changed since their approval, written again the same way.

`openspec/STEPS.md` is an approved input like the cases: the product owner approves it by merge, and a generation takes it from `main`. A run may add steps that only its own platform's scenarios use, each in the table of its subject with its platform and with a row in the changelog, and changes no existing line. It defines the scenario format that OpenSpec's strict validation accepts, with the platform tags and the name that identifies a scenario; every step, with its parameters and the platforms that implement it; how a step compares a computed value within its rule's tolerance; the simulated world of QA-6, with permissions, storage, the end of the process and a restart; the test ids (LOOK-6); and what the step definitions need from the app, such as a way to set the camera or a stored setting.

Two checks guard this. The scenario check fails when a runnable copy of a scenario is missing, extra or different from `openspec/specs/`. The rule check fails when a rule has no requirement, a requirement's name starts with an id this spec does not have, or a scenario names no platform.

**QA-2 Tests decide.** The scenarios and the cases decide whether an implementation is correct. Where one of them disagrees with the spec, the code follows the spec; the test stays red, and the report names the conflict with the rule and the computed and expected values.

**QA-3 Every test runs as written.** On each platform every scenario and case of that platform runs as an automated test, apart from the manual checks. No test loosens a tolerance, changes an expected value or skips a step. On the apps, a journey runs on the device (the emulator, the simulator) and every other scenario runs without one; the report holds each test's result from the run that `openspec/STEPS.md` names for it. Each run writes a report of every scenario and case with its result. The report check compares it with the platform's scenarios in `openspec/specs/` and its cases in `spec/cases/` and `spec/extra-cases/`, and fails on any entry that is missing, extra, skipped, pending or marked as expected to fail. Every test program runs in a check that CI runs; a test that no check runs does not count.

**QA-4 Cases.** Calculations are tested by cases: folders in `spec/cases/` with input, expected values and tolerances, in the format of `spec/cases/README.md`; each case's `NOTES.md` names its oracle. New approved cases are written outside any generation, from the spec, by an agent and checked by a second one; the product owner's merge approves them. Each platform's case runner computes the results with the app's own code, not a copy, and compares them within the case's tolerance and no other. Where a case gives synthetic terrain, a synthetic sun position or a synthetic horizon, the runner passes it to the app's own code in place of the ground heights that the tiles would give, the computed sun position or the computed horizon, and replaces nothing else. A case may also give the device's time zone. Each case starts with empty caches; a case of a kind the runner does not know fails. Terrain cases read only the pinned tiles of `spec/testdata/` and the tile sets that `spec/testdata/SETS.md` defines: a recorded 404 is answered with 404, and reading a tile outside the case's set fails it. A generation may add cases of known kinds in `spec/extra-cases/`, with names that cannot clash with approved ones, checked by an agent that did not write them; after the merge they move unchanged to `spec/cases/`. A new kind is proposed in the generation report instead.

**QA-5 Locked expectations.** CI never updates the spec or a case. A CI job compares each pull request with its base branch and fails, naming the files, when `spec/SPEC.md` changes, a file in `spec/testdata/` or `spec/cases/` is added, changed or deleted, or a file in `spec/extra-cases/` is changed, deleted or added to an existing case, or a line that the base branch's `openspec/STEPS.md` holds is changed or deleted. A new case in `spec/extra-cases/` passes, and so does a case that moves unchanged from there to `spec/cases/`. The job has no way to accept a change and is not a required check: the product owner merges such changes knowing that it fails.

**QA-6 Hermetic tests.** Tests never call a live server. The network, the clock, the device's position and time zone, and the terrain are simulated as the scenario states; terrain reaches the app as elevation tiles. The simulated clock drives every wait, age, window and timeout of the app, as `openspec/STEPS.md` defines, also while a request limit or a server's pause holds a request back; only the durations of the app's own work are real time.

**QA-7 Manual checks.** A scenario named `Manual check: …` is run by the product owner on a device; the device budgets of section 4 are manual checks. `docs/manual-checks.md` lists every one with its requirement, and a check fails when the list and the specs differ.

**QA-8 Trust-critical files.** Since nobody reads the rest of the code, these files must be right, and the product owner reviews them: the CI configuration, the local check script and every check, whatever produces the runnable scenarios, `openspec/STEPS.md` and each platform's step definitions, each case runner with its comparison of values, the code that writes the test report, the agents' settings and session hook, where the repository holds any, and the files that pin tools and dependencies. `docs/trust-critical-files.md` lists their paths, and CI lists, for each pull request, the trust-critical files and the scenarios it changes.

### 7.3 Repository, CI and documents

**GEN-8 Repository.** One repository, `lukaspestalozzi/sunshine` on GitHub, holds `spec/` (the product owner's), `openspec/` (the requirements, scenarios, step vocabulary and changes), `android/`, `ios/` and `web/` (one implementation each, with its build, tests, case runner and test report) and `docs/`. `main` is protected so that only the product owner merges.

**GEN-9 CI and the local check.** GitHub Actions runs on every pull request and on `main`, and builds and tests every implementation, iOS on its macOS runners. One script runs locally every check of CI that the machine can run, with the same pinned tools and browser builds. An agent opens a pull request as a draft once the checks of what it changed pass locally (the quick check and the targeted tests of the touched parts); CI on the draft runs every check. The agent marks a pull request ready for review only when CI passes on its last commit, apart from conflicts with the spec (QA-2). Branches are pushed often.

**GEN-10 Documents.** Each generation writes or updates, in `docs/`, how to build, install, run and test each implementation, read its test report and run the manual checks, all linked from one index. Three have fixed names: `implementation-overview.md` (the parts of each implementation, where they are, and the decisions a user could notice, GEN-3), `trust-critical-files.md` (QA-8) and `manual-checks.md` (QA-7). A change that alters an implementation updates them in the same pull request.

### 7.4 A generation

**GEN-11 What goes in.** A generation starts from `main`: this spec, the test data, the cases and the step vocabulary `openspec/STEPS.md` (QA-1). Before the first accepted generation, `main` holds only these, the licence and a short README. A later generation also takes the approved specs and scenarios, the checks, CI and the documents, but not another platform's code. From the go until the generation's pull request is merged or closed, or a probe has reported, the base branch takes only changes that concern other platforms alone: their folders, their OpenSpec changes and documents, and their CI jobs.

**GEN-12 Phase 1: ready to run alone.** With the product owner, the agent names the tools it needs and checks, by trying, its access to the repository and to CI results, its session's permissions and each tool. It notes everything in the spec that is missing, unclear or contradictory and that would change what it builds. It asks for the run's budget (time, usage and CI minutes) and anything else the spec leaves to the product owner, such as the base branch or the iOS bundle identifier. It puts all of it in one message, each question with the answer it recommends, and waits for the go. After the go, nothing waits for approval: the approved spec approves the run.

**GEN-13 Phase 2: the run.** The agent works alone until done, in this order:

1. The requirements and scenarios of every rule, for all three platforms, are written with the approved step vocabulary (QA-1) and pass OpenSpec's strict validation and the rule check. A later generation takes them from `main`. Once app code exists, none of them changes.
2. The test harness proves itself before any feature code: a wrong calculation fails a case, a scenario missing from a report fails the report check, a changed case fails the lock.
3. The implementation, as OpenSpec changes, with the offline regions for an app.

The agent orchestrates and gives each helper agent one task in its own worktree, on a branch made from the current commit of the generation branch, which the helper checks before it reads a file. A helper commits only its own work, once its tests pass, and runs its checks on a fresh checkout before it delivers; the agent then merges its branch. A progress record in the repository says what is done, in progress and next, so that a new context can resume.

**GEN-14 Spec probe.** Before the website's first full generation, spec probes test this spec. A probe runs points 1 and 2, implements the calculations of section 2 and of the place search with their cases, and writes the website's step definitions against a stub that has the test ids but no behaviour, running each at least once in a scenario that uses it. It then stops, opens no pull request, also when its budget runs out, and reports, listing the steps it could not define against the stub. The product owner takes the contradictions and everyday gaps into the spec, and probes repeat until one finds none, or the product owner judges that none is needed.

**GEN-15 Done.** A generation is done when:

- every scenario and case of the platform passes, apart from conflicts with the spec (QA-2);
- the strict validation, the scenario check, the rule check, the report check and the lock pass;
- the tests are shown stable in CI's configuration; a failure that comes and goes gets at most 2 attempts at a fix, then it is reported and counts against no point of this list;
- the app itself, not only the case runner, shows at Interlaken on 21 December 2025, on the pinned tiles, the two sun periods of case `ref-60` in its headline;
- an agent with a fresh context has reviewed the result against the spec, and each finding is fixed or reported;
- CI has built the deliverable: an APK; a simulator build for iOS, until signing is decided; the static files of the website;
- the documents match the implementation;
- the pull request is open, ready for review, with CI green apart from conflicts with the spec;
- the generation report is written.

A check that neither the agent nor CI can run, or a build that CI cannot make, such as iOS without a macOS machine, does not stop the generation from being done; the product owner runs or makes it on a Mac before the merge. If the budget runs out first, the agent stops at a consistent state, pushes, opens the pull request and reports what is not done.

**GEN-16 The generation report.** The agent writes `docs/generation/<platform>-report.md`, and gives it as its last message, with: the state against each point of GEN-15, as CI showed it; the time and usage of each step; the questions of phase 1 with their answers; each contradiction and everyday gap with who meets it, its reading and its tests, and each conflict of QA-2 (a defect of the harness or of the agent's own files is no gap of the spec); the decisions a user could notice, and the binding decisions of earlier generations it could not follow (GEN-3); the checks it could not run, the builds CI could not make, and the tests it thinks wrong; how stability was shown, how the timing tests give the same verdict every run, and which failures came and went; what the product owner must still do; and its suggestions to improve this spec and the first prompt (GEN-20). Everything else in it is the agent's choice.

**GEN-17 After a generation.** The product owner reads the report, reviews the trust-critical files, runs the manual checks, merges, revises the spec for the reported gaps, and has added cases moved. A merged generation of a platform is generated again only as a rebuild.

**GEN-18 Revisions and rebuilds.** After a revision of this spec, each implementation follows through one OpenSpec change per platform, without supervision; the product owner's merge of the revision is its approval. The change names the commit of the spec it implements and first updates the requirements and scenarios of the new and changed rules, as QA-1 says. A rebuild, only when the product owner asks, starts the same way, deletes the platform's folder without reading it and writes the implementation again; it is done when GEN-15 holds and the product owner has read the trust-critical files again.

### 7.5 Setup

**GEN-19 The working environment.** Agents run as Claude Code, in a cloud session or on the product owner's machine, with OpenSpec and a way to open pull requests (such as `gh`); further tools follow the agent's choices. An iOS generation runs in a cloud session too: the code that needs no Apple framework builds and is tested there with Swift on Linux, and GitHub's macOS runners build the app and run its scenarios on the simulator. The step definitions say which steps the simulator cannot perform and what they model instead. Android scenarios run on the JVM locally, for example with Robolectric, because a cloud session has no emulator, and on an emulator in CI; the step definitions say which steps need the emulator. A session may use every tool and every git command without asking; the protection of `main` is the boundary. The network is needed only for package registries and GitHub's API; tests need none.

**GEN-20 The first prompt.** A run starts with this spec, access to the repository and this prompt, with `<platform>` and `<run>` filled in:

```
You build the <platform> implementation of Sunshine from spec/SPEC.md.
This run is <a full generation | a spec probe> (GEN-13, GEN-14).
The work has two phases.

Phase 1, with Q: the check (GEN-12)
- Read the whole spec before you build anything.
- Check, by trying, that you have all you need: the repository (clone,
  and push of a branch), CI results, the tools to build and test
  locally, the spec-driven-setup skill, and the permission to work
  without questions. Run each tool once. For a tool that is missing,
  give Q the command that installs it, or ask to install it yourself.
- Check where your session started (GEN-7). If a file that your tools
  load by themselves, or a memory, describes v1-final or v2-final, do
  not use it.
- Note everything in the spec that is missing, unclear or
  contradictory and that would change what you build.
- Put all of this to Q in one message, with the run's budget and each
  open question, each with the answer you recommend. If nothing is
  open, say so. Then wait for Q's answers and the go.

Phase 2, without Q: the run
After the go you work alone until GEN-15 holds (a probe: until GEN-14's
stop), and Q comes back at the end. So do not stop to ask, and do not
wait for approval.

Your sources
- The spec is your only source for what to build; GEN-1 says what
  binds you. Never read v1-final, v2-final or another platform's code, and do
  not look for them.
- Where you find a further gap (the spec lacks something, is unclear
  or contradicts itself), take the reading that best fits the spirit and intent
  of the rest of the spec and go on. Write the gap and your reading
  into the report (GEN-6).

How the result is trusted
- Q reads the report, the scenarios, the cases and the trust-critical
  files (QA-8). Nobody reads your other code, so the tests must prove
  that it is right.
- Have the scenarios written from the spec alone, before any code, by
  an agent that has not seen an implementation (QA-1). Otherwise a
  test only repeats the misunderstanding of the code it checks.
- Never change an approved case. You can add tests of your own, and
  cases in spec/extra-cases/ (QA-4).
- Never weaken, skip or delete a test or an expected value to get a
  green run. If a scenario or a case looks wrong, keep it: the code
  follows the spec, the test stays red, and the report names the
  conflict (QA-2).

How to work
- Plan before you build: how to split the work, in which order, and
  how to check each part. GEN-13 fixes only the order of its three
  points.
- You can work as a team of helper agents with different roles, for
  example an architect, implementers, a test author, a tester and a
  reviewer with a fresh context. How you organise it is up to you;
  GEN-13 says how helpers hand over their work.
- Keep the progress record current (done, in progress, next), so that
  the work survives a lost context. A usage limit can pause your
  session: stop your helpers, and resume from the record later.
- Keep a wake-up for every job running in the background instead of
  ending your turn.
- Push branches often. Open the pull request as a draft once the
  checks of what you changed pass locally, and mark it ready for
  review at the end, when CI passes on its last commit (GEN-9; a
  probe opens none). Never merge, and never push to main.
- Where this prompt and the spec-driven-setup skill differ, this
  prompt wins.
- Commits and pull requests carry no attribution line and no link to
  a session (GEN-5).

At the end, write the report of GEN-16, as a file and as your last
message, with your suggestions to improve the spec and this prompt
for the next run.
```
