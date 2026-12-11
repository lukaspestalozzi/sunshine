# Sunshine step vocabulary

The one fixed vocabulary of the Gherkin steps that the scenarios in `openspec/specs/` use (TEST-1),
and the format in which those scenarios are written. Android, iOS and the website implement every
step as a step definition; a scenario uses no other step. This file is trust-critical (PROJ-3). Its
version and changes are in section 9.

Where this file and `spec/SPEC.md` disagree, the spec applies (PROJ-2).

## Contents

1. [Terms](#1-terms)
2. [The scenario format](#2-the-scenario-format)
3. [Notation of steps and parameters](#3-notation-of-steps-and-parameters)
4. [The simulated world](#4-the-simulated-world)
5. [Simulated time](#5-simulated-time)
6. [The steps](#6-the-steps)
7. [Conventions for writers](#7-conventions-for-writers)
8. [Complete examples](#8-complete-examples)
9. [Changelog](#9-changelog)

## 1 Terms

| Term | Meaning |
| --- | --- |
| S | The simulated clock: the device's clock as the app sees it (section 5). |
| σ | The settle second: 1 s of S that some steps add after their action (5.3). |
| Idle | The app has nothing left that it can do without S moving or a server answering (5.2). |
| Elapsed time | S minus the scenario's start; `3 s` means 3 s after the start (5.1). |
| Writer | An agent that writes requirements and scenarios from the spec (TEST-3). |
| Definitions | A platform's step definitions and the harness code they use. |
| Generator | What produces the runnable copies of the scenarios (TEST-1). |

## 2 The scenario format

### 2.1 A capability spec

Each capability is one file `openspec/specs/<capability>/spec.md`, in exactly this shape:

```markdown
# <capability> Specification

## Purpose

<At least 50 characters: what the capability covers, and the sections of the spec it implements.>

## Requirements

### Requirement: <ID> <Title>
<Requirement text>

#### Scenario: <Name>
@android @ios @web
- GIVEN <step>
- AND <step>
- WHEN <step>
- THEN <step>
- AND <step>
```

- Inside `## Requirements` there are only `### Requirement:` headings, their texts and their
  `#### Scenario:` headings with their bodies: no other heading of level 2 to 5, no code block, no
  HTML, no `Background`, `Scenario Outline` or `Examples`.
- A delta spec in an OpenSpec change has `## ADDED Requirements` (or `## MODIFIED Requirements`) in
  place of `## Purpose` and `## Requirements`; everything from the requirement heading down is the
  same.

### 2.2 Requirements

- **Heading.** `### Requirement: <ID> <Title>`, where `<ID>` is the rule's id (`[A-Z]+-[0-9]+`) and
  `<Title>` the rule's title as the spec writes it, without its final period, e.g.
  `### Requirement: HOR-6 Incomplete horizon: lower bound` or
  `### Requirement: OFF-1 Kept tiles (apps only)`.
- **A long rule** becomes several requirements: the first is named as above, each further one
  `<ID> <Title> – <aspect>` (space, en dash U+2013, space), e.g.
  `### Requirement: MAP-12 Offline notice – slowed notice of the website`. Requirement names are
  unique within a file (strict validation fails on a duplicate).
- **Text.** The rule, or its part, in the spec's words, as plain lines directly below the heading
  (no bold labels, no lists, no headings). It MUST contain `SHALL` or `MUST` in capitals (`MUST NOT`
  counts; `SHOULD` and a lowercase `shall` do not). It is at most 500 characters, counted as
  OpenSpec 2.3.0 counts them: its lines, each trimmed, blank lines left out, joined by one line
  break each, so each line break counts as one character; `°`, `…` and `–` count one each. A text
  that would be longer is split (7.1).
- **Scope.** A requirement keeps the platform scope of its rule (2.4). A part of a rule with another
  scope (a `Web:` sentence, an exception for one platform) becomes its own requirement, whose text
  starts with `Web:`, `Android:` or `iOS:`.

### 2.3 Scenarios

- **Heading.** `#### Scenario: <Name>`. The name says what the scenario shows, in sentence case,
  without a final period. Names are unique within a capability file. Only a manual check (2.6)
  starts with `Manual check:`.
- **Tag line.** The first line under the heading is the tag line: the platform tags of 2.4, in the
  order `@android @ios @web`, separated by one space, and nothing else. No other tag is written.
- **Steps.** Then one bullet per step: `- `, a keyword in capitals, one space and the step text:
  `- GIVEN`, `- WHEN`, `- THEN` or `- AND`. A step text is one line. The first step is a `GIVEN` or
  a `WHEN`, every scenario has at least one `THEN`, `AND` continues the kind of the step before it,
  and a `WHEN` may follow a `THEN` (several actions and checks in one scenario). Keywords must be in
  capitals: strict validation counts neither `Given` nor a step in a code block.
- **Step text.** Each step text matches exactly one pattern of section 6, as a whole, with its
  parameters written as section 3 says: no comment, no free text, no other step (a manual check
  excepted, 2.6).
- **Data tables.** A pattern that ends with `:` takes a data table: the lines right below the step,
  each indented by two spaces and starting and ending with `|`; the first is the header row with the
  column names that the step names. Cells are trimmed; a `|` inside a cell is written `\|`. There is
  no separator row (`| --- |`).
- No blank line inside a scenario; one blank line after it.

### 2.4 Platform tags

A scenario's tags follow its requirement's platform scope (TEST-3, 0.2):

| Requirement | Tags |
| --- | --- |
| A rule of sections 1–5 or Appendix A without a platform mark | `@android @ios @web` |
| A rule marked "(apps only)", a rule of 3.8 | `@android @ios` |
| A `Web:` sentence, a rule of section 8 | `@web` |
| A rule of section 6 | `@android` |
| A rule of section 7 | `@ios` |
| A rule with an exception for one platform | split, one requirement per scope |

A scenario carries fewer tags than its requirement's scope only when it uses a step that section 6
marks as unavailable on a platform. The requirement then still needs, for each platform of its
scope, at least one scenario or manual check tagged with that platform. A scenario never carries a
tag outside its requirement's scope.

### 2.5 Case scenarios

A requirement about a calculation names the cases that prove it (TEST-4), with one case scenario per
case, which has exactly these three steps and nothing else:

```markdown
#### Scenario: Interlaken has two sun periods on 21 December
@android @ios @web
- GIVEN the case `ref-60`
- WHEN the case runs
- THEN the result of the case is as expected
```

The case is named by its folder in `spec/cases/` or `spec/extra-cases/`. The scenario's tags follow
its requirement; every approved case runs on all three platforms (`spec/cases/README.md`, field
`platforms`).

### 2.6 Manual checks

A scenario whose name starts with `Manual check:` is a manual check (TEST-8), which the product
owner runs on a device. It has the same format: the tag line (the platforms on whose devices it is
run), then `GIVEN`, `WHEN` and `THEN` steps. Its steps use the patterns of section 6 where one fits,
and are otherwise plain English that a person can follow, with the expected result and its tolerance
in a `THEN` step. The generator makes no runnable copy of it; `docs/manual-checks.md` lists it with
its requirement; its name is unique like any other. Manual checks are only for what an automated
test cannot check: the device budgets of PERF-1, and what a person must judge on a real device. They
never stand in for a missing step (7.5).

### 2.7 What the generator does

For each capability file it writes one Gherkin feature file and, for each scenario that is not a
manual check, in the order of the file:

- the tag line, with the tags it adds: `@<ID>` of the requirement (e.g. `@HOR-6`), `@case` for a
  case scenario, and `@timing` for a scenario that uses a step of 6.16;
- `Scenario: <Name>`, exactly as written;
- each step, with its keyword written `Given`, `When`, `Then` or `And` and its text exactly as
  written, followed by its data table lines without their indentation.

It MAY group a requirement's scenarios under `Rule: <requirement name>`. Each platform runs the
scenarios tagged with its platform; the `@timing` scenarios run in their own serial job (PERF-1).
The scenario check (TEST-1) compares these copies with the specs, and also fails on a step that
matches no pattern of section 6, on a duplicate scenario name in a file, and on a tag line not as
2.3 says. Where a check or CI quotes tags in a pull request or a comment, it puts them in backticks,
as GitHub notifies the account of a bare `@name`.

### 2.8 What strict validation checks

Found by experiment with OpenSpec 2.3.0, `openspec validate --all --strict --no-interactive`, in
which any warning fails:

- `## Purpose` with at least 50 characters, and `## Requirements`.
- Each requirement: a text with `SHALL` or `MUST` as a capitalised whole word, at most 500
  characters as 2.2 counts them, and at least one scenario with a body.
- Requirement names unique in the file.
- Each scenario: a trigger (`GIVEN` or `WHEN` in capitals) and an outcome (`THEN` in capitals),
  outside code blocks. `- GIVEN …` bullets pass; `- Given …` and fenced Gherkin fail.
- Not checked by OpenSpec: scenario names (duplicates pass), the tag line, the step patterns and the
  data tables. The scenario check checks them (2.7).

## 3 Notation of steps and parameters

### 3.1 Patterns

Section 6 writes each step as a pattern, which the whole step text must match:

- `{type}` is a parameter of a type of 3.2 or an enumeration of 3.3;
- `a/b` is one of the alternative words, e.g. `is/are`, `on/off` (single words only);
- `( … )` is an optional part, e.g. `( with the header {text})`; patterns hold no literal
  parentheses (tolerances and points are parameters);
- a final `:` means that a data table follows (2.3).

Any step can be written with any keyword; section 6 groups them by the keyword that usually fits. No
step text matches two patterns.

### 3.2 Parameter types

| Type | Written as | Examples |
| --- | --- | --- |
| `{text}` | Any characters in backticks, used exactly, spaces included. Text the app shows is compared code point by code point (DOM-34). The placeholders `<version>`, `<application id>`, `<bundle identifier>` and `<origin>` stand for the implementation's version name (ABOUT-2), its application id or bundle identifier (AND-2, IOS-2) and, on the web, the origin from which the tests serve the website. | `` `Sunshine …` ``, `` `Sunshine <version>` `` |
| `{target}` | In backticks: `#` and a test id of UI-49 with each `<n>` replaced by its number, for the element that carries the id; or a visible text (3.4), for the innermost element on the screen whose whole visible text it is, which must be unique. In a dialog that the platform supplies, a text target ignores letter case (UI-36). | `` `#now-button` ``, `` `#search-result-2-title` ``, `` `Got it` `` |
| `{position}` | `<lat>° N/S, <lon>° E/W` in decimal degrees; or a place of DOM-4's table by the name before its parenthesis (`Interlaken`, `Eiger`, `Viganella church`); or `the Alps overview` (DOM-4). | `46.6863° N, 7.8632° E`, `Lauterbrunnen` |
| `{n}` | A decimal number with a dot; negative with `-` or `−`. Where a step says whole, an integer. | `12`, `0.25`, `-1.0` |
| `{zoom}` | A map zoom of DOM-5, written as `{n}`. | `12.4` |
| `{distance}`, `{height}` | `{n}`, a space, and `m` or `km`. | `5.1 km`, `500 m` |
| `{angle}` | `{n}` and `°`, without a space. | `30°`, `-1.0°` |
| `{duration}` | `{n}`, a space, and `ms`, `s`, `min`, `h`, `day` or `days`. | `300 ms`, `1 day`, `31 days` |
| `{date}` | `YYYY-MM-DD`. | `2025-12-21` |
| `{time}` | `HH:MM` or `HH:MM:SS` (24-hour), optionally followed by a space and the UTC offset as DOM-18 writes it. A wall-clock time of the app's zone (the device's zone at the app's launch; before the first launch, the zone it will start in), on the selected date unless the step gives a date. Without an offset the time must occur exactly once on that date; with one it names the instant at which the clock shows it at that offset. | `08:05`, `02:30 UTC+2` |
| `{clock}` | `HH:MM` (24-hour): a reading of the clock dialog, the wall-clock time as it is set there, on the selected date. It need not occur exactly once that day: the app resolves a time that the zone skips or repeats as DOM-16 says. | `02:30` |
| `{datetime}` | `{date} {time}`. | `2025-03-09 12:00` |
| `{instant}` | An instant of S: `{n} s` (elapsed time, 5.1); a `{datetime}`; or `{duration} after {request}` (3.6). | `3 s`, `2025-12-21 15:00`, 0.1 s after the first request for the search `eig` |
| `{zone}` | An IANA time zone id in backticks. | `` `America/New_York` `` |
| `{server}` | A server of NET-3 in backticks. | `` `tiles.mapterhorn.com` `` |
| `{key}` | A tile key `z/x/y` (DOM-6) in backticks. | `` `12/2137/1445` `` |
| `{zooms}` | A zoom, `a and b`, or `a to b` (both included). | `12`, `13 and 14`, `10 to 14` |
| `{sets}` | One or more tile sets of B.11 in backticks, joined by `and`. | `` `T-INT` and `T-INT-O` `` |
| `{colour}` | `#RRGGBB`. | `#89A2C0` |
| `{tolerance}` | `(±{n} {unit})` in the unit of the value (`°`, `pt`, `m`, `ms`, `s`, `min`); `(±{n} %)` relative to the expected value; `(±{n} per channel)` for a colour. A step's default applies when none is written. | `(±0.0001°)`, `(±10 %)`, `(±2 per channel)` |
| `{label}` | A name in backticks: of a measurement (6.16) or of a noted text or bounds (step 221). | `` `held` `` |
| `{text-list}`, `{target-list}` | Several items of the type, separated by `, `, the last optionally by ` and `. | `` `Earlier` and `Later` `` |
| `{point}` | A point on the screen (3.5). | `100 pt right of the crosshair` |
| `{requests}`, `{request-kind}`, `{request}` | Sets of requests, kinds to count, one request (3.6). | `every elevation tile of zoom 14` |

### 3.3 Enumerations

An enumeration takes one of the values listed, written as listed, without backticks; `{n}` and the
other types inside a value are parameters.

| Enumeration | Values |
| --- | --- |
| `{count}` | `no`; `exactly {n}`; `at most {n}`; `at least {n}` (whole numbers) |
| `{dir}` | `left`; `right`; `up`; `down` (the direction in which the finger moves) |
| `{side}` | `above`; `below`; `left of`; `right of` |
| `{state}` | `sun`; `shade`; `night`; `unknown`; `not computed` (TIME-14, UI-54) |
| `{access}` | `not decided`; `precise`; `approximate`; `precise for this session only` (iOS); `refused` (the platform would ask again; not on iOS); `refused for good` |
| `{answer}` | `allows precise access`; `allows approximate access`; `allows access once` (iOS); `refuses` (the platform will ask again; not on iOS); `refuses for good`; `closes the prompt without deciding` (web) |
| `{accuracy}` | `with an accuracy of {distance}`; `without an accuracy` (apps) |
| `{setting}` | `reduce-motion setting`; `screen reader` (apps: where the platform can tell); `dark mode`; `12-hour clock` |
| `{insets}` | `T {n} pt`, `B {n} pt`, `L {n} pt`, `R {n} pt`, any of them joined by `and` (the others are 0) |
| `{defect}` | `an unreadable body` (a search answer that is no JSON, a tile that is no image); `an undecodable file` (no WebP); `an image of {n} × {n} px`; `a pixel of {height}` (the terrain's tile with its top-left pixel at that height) |
| `{stored}` | `the saved places`; `some browsed tiles` |
| `{settings-page}` | `the app's page`; `the location settings` |
| `{text-tolerance}` | `with each time ±{n} min`; `with each number ±{n}`; `with each number ±{n} % of its value` |
| `{identity}` | `application id`; `bundle identifier`; `name` |
| `{bound}` | `at most`; `less than` |
| `{role}` | `a button`; `a switch`; `a slider`; `an adjustable control` (on the web the ARIA role `slider`, which UI-46 gives the time tape); `a link`; `a heading`; `a text field`; `a group of single choices` |
| `{work}` | the works of 6.16 |
| `{computation}` | `Sun & shade computation`; `Sun & shade computations`: the computation of the cells of one step of a `Sun & shade` day (SHADE-12), the selected time's included; a step resumed after an interruption starts again. `horizon computation`; `horizon computations`: the computation of the crosshair's horizon profile (HOR-10); the horizons of the agreement check (DEBUG-7) and of overlay cells do not count. |

### 3.4 Visible text

The visible text of an element is the text of the element and its descendants in reading order, each
part trimmed, the parts joined by one space, every run of white space made one space; where text
wraps on the screen nothing is added. So a detail cell reads `Altitude 568 m`, and a headline that
wraps after `14:51,` reads `Sunshine 10:09–14:51, 15:11–15:52`. The parts are the element's blocks
(lines, cells, rows); inline runs inside one line of text, such as the links of an attribution
line, are no parts of their own: the line's text is taken as it is drawn, with only the spaces that
the line has. So `Map style: © OpenTopoMap (CC-BY-SA)` stays as written, never
`Map style: © OpenTopoMap ( CC-BY-SA )`. An empty text field's visible text
is its placeholder: while the search field is empty, `#search-field` shows
`Search places or coordinates` (SRCH-3).

### 3.5 Points on the screen

| `{point}` | The point |
| --- | --- |
| `the crosshair` | The map's centre (UI-15). |
| `{n} pt right of the crosshair`; `{n} pt left of the crosshair`; `{n} pt above the crosshair`; `{n} pt below the crosshair` | Offset from the map's centre. |
| `({n}, {n}) pt from the crosshair` | Offset x to the right, y downwards. |
| `the map position {position}` | Where the map draws that position now. |
| `the time tape at {time}` | On the strip, the middle of the step that holds that time of the selected day. |
| `{n} pt left of the time tape's needle`; `{n} pt right of the time tape's needle` | At the height of the strip's middle, that far from the needle, wherever the selected day's steps are (UI-19). |
| `the centre of {target}` | The centre of the element's bounds. |

A gesture at a point acts there, whatever element lies under it.

### 3.6 Requests

`{requests}`, the requests that an answer rule (6.2) applies to:

| Form | Requests |
| --- | --- |
| `every request to {server}`; `the next request to {server}`; `the next {n} requests to {server}` | All of that server's, or the next one or n sent from now on. |
| `every map tile`; `every map tile of zoom {zooms}`; `the map tile {key}` | Requests to `tile.opentopomap.org` for those tiles. |
| `every elevation tile`; `every elevation tile of zoom {zooms}`; `the elevation tile {key}` | Requests to `tiles.mapterhorn.com` for those tiles. |
| `every search`; `the search for {text}` | Requests to `photon.komoot.io`; "for {text}": those whose decoded `q` equals the text. |

`{request-kind}`, what a count (6.13) counts: `request(s) to {server}`; `map tile request(s)`,
`elevation tile request(s)`, each optionally followed by ` of zoom {zooms}`; `search request(s)`;
`request(s) for the map tile {key}`; `request(s) for the elevation tile {key}`;
`request(s) for the search {text}`; `different map tiles` and `different elevation tiles` (distinct
keys among the requests), optionally followed by ` of zoom {zooms}`.

`{request}`, one request: `the first/last request to {server}`;
`the first/last request for the map tile {key}`;
`the first/last request for the elevation tile {key}`;
`the first/last request for the search {text}`.

## 4 The simulated world

Tests make no request to a live server (TEST-6). Each scenario starts a new world, described below,
with a freshly installed app; nothing carries over from another scenario, and scenarios run in any
order. Given steps set up the world; a world step later in a scenario changes it at that moment.

### 4.1 Defaults

What holds where a scenario states nothing else:

| Part | Default |
| --- | --- |
| Clock | S starts at `2025-12-21 12:00:00` in the zone the app will start in, and stands still unless a step moves it (5.1). |
| Time zone | `Europe/Zurich`. |
| Platform | The platform that runs the scenario (its tag). |
| Network | Online, through Wi-Fi. |
| Map tiles | Every map tile is answered at once with HTTP 200: an opaque white (#FFFFFF) PNG of 256 × 256 px, without caching headers or validators. |
| Elevation tiles | Every elevation tile is answered at once with HTTP 200 from the terrain (4.3), without caching headers or validators. |
| Terrain | A plain at 500 m everywhere within the latitude limit (DOM-2). |
| Search | Every search is answered at once with HTTP 200, no places (an empty GeoJSON `FeatureCollection`) and `Cache-Control: max-age=3600`. |
| Every answer | Also carries `Access-Control-Allow-Origin: *` and its content type. |
| Horizon | Computed by the app from the terrain. |
| Location | Switched on; the app's location access not decided; no last known position; no position reported; no heading reported (step 203). |
| Storage | A fresh install: no stored setting (each default of SET-5), details collapsed, first-run hint not dismissed, no last view, no saved place or answer, no stored tile, no region; storage available, with enough free space. |
| Window | 400 × 850 pt, portrait. Web: a 400 × 850 px viewport without insets. Android: a 400 × 850 dp window, with the insets of the emulator's system bars. iOS: the simulator that the iOS definitions use by default, with its insets (step 44). |
| Device settings | Text size 100 % (UI-47); no reduce motion, no screen reader, no dark mode; language English (United States), 24-hour clock; the screen on; the app, once launched, in the foreground. |
| Input | Touch; on the web a touch screen is emulated. Step 47 switches to a mouse and keyboard. |
| Device and browser | The display's own density (web: 1 pixel per pt; step 210). Android: the newest Android version that the Android definitions use, with Google Play services (steps 211, 212). Web: the Chromium build that the web definitions pin (step 216). |
| App | Not running: a scenario launches it (6.6). |

### 4.2 Servers

The simulation replaces the three servers of NET-3, not the app's network code: the app's own
requests, limits, timeouts, retries and caches run as in use; only the answers come from the
simulation.

- **Answers.** A server answers each request by the rules of 6.2 that apply to it, else by the
  defaults of 4.1. A request is answered at the instant of S at which it is sent unless a rule
  delays or holds it; an answer arrives whole, headers and body together.
- **Conditional requests.** A tile's validators are the `ETag` and `Last-Modified` headers that
  rules add to it. A request whose `If-None-Match` equals the tile's ETag, or whose
  `If-Modified-Since` is not before its Last-Modified, is answered `304 Not Modified` with the
  rules' headers; any other request with 200. Step 19 changes a tile and its validators.
- **Offline.** While the device is offline, every request that the app starts fails at once with a
  network error and reaches no server.
- **Request log.** The simulation records every request that the app sends (5.4): the instant of S,
  the server, the address as sent (percent-encoding included), the headers, whether a CORS preflight
  preceded it (web), how it ended (answer, failure, cancellation, `offline`) and when. On the web it
  also records the page's requests to its own origin (step 243). A request that the browser's HTTP
  cache answers (step 207) reaches no server and is not in the log.
- **Other hosts.** The app's own files (web: its origin) are served by the harness. A request to any
  other host is refused and fails the scenario (4.7). Opening a link is no request of the app: the
  harness records the address and does not load it (step 111).

### 4.3 Terrain

Terrain reaches the app only as elevation tiles (TEST-6), Terrarium-encoded (DOM-8), at every zoom
the app asks for.

- **Synthetic terrain** (steps 20 and 21) gives a height for every position. A tile is drawn from
  it: each pixel holds the height at the pixel's centre (DOM-8), rounded to the nearest 1/256 m,
  encoded as a lossless 512 × 512 px WebP without alpha. A tile whose square, edges included,
  touches a position without a height (a `no heights` part) is unavailable as a whole: it is
  answered with HTTP 500. So a gap always grows to whole tiles, at every zoom (7.6).
- **Real terrain** (step 22) is the pinned tile sets of B.11: the simulation answers exactly the
  rows of `spec/testdata/manifest.csv` whose `sets` column names one of the scenario's sets, a row
  with status 200 with its file `spec/testdata/mapterhorn/<z>/<x>/<y>.webp` unchanged, a row with
  status 404 with HTTP 404. A request for any other elevation tile fails the scenario. Real terrain
  is never read from the network.
- **Horizon profiles** (steps 23 and 24). Where a scenario states the horizon of a location, the app
  uses that profile, on HOR-1's grid and taken between grid azimuths as DOM-25 says, as the point
  horizon wherever the crosshair is within 0.00015° of that location in latitude and in longitude:
  wider than the ±0.0001° within which a launch restores a stored view (MAP-5) or a tap centres the
  map, and narrower than any move with which a scenario leaves the location (100 pt at map zoom 17
  is about 0.0005°). Where two stated locations are both that near, the nearer one applies; writers
  keep stated locations at least 0.0003° apart. It reads no terrain for that horizon; the altitude
  still comes from the terrain. Overlay cells always use the terrain.

### 4.4 Location and permissions

The simulated device delivers positions only when a step reports one (step 27), at that instant of
S, with the accuracy the step gives. A position reaches the app only while the app receives position
updates (LOC-15); otherwise it only becomes the device's last known position. Location access and
the location switch are as the scenario states; the definitions make the platform behave
accordingly: its permission dialog, a remembered refusal, an access changed in the system settings
(LOC-7), and on the web the browser's prompt and geolocation errors (WEB-13).

### 4.5 Storage

The app's storage starts as a fresh install. Steps 33 to 43 put data into it before a launch, or
change its conditions (low, full, refused, failing). The definitions write and read the app's own
storage format; on the web, the browser's storage for the site.

### 4.6 What the definitions need from the app

Each implementation gives its definitions test-only access to these, and to nothing that changes its
behaviour:

1. **S.** Every wait, age, window and timeout of the app reads S (5.1), in every thread and worker,
   also those of the libraries that the app uses for tiles and requests (retries, timeouts).
2. **Idle.** Whether the app is idle (5.2).
3. **The camera.** Its centre, zoom, bearing and tilt (steps 141 to 143).
4. **The drawn states of UI-54**, under their test ids, and the hour labels of the time tape.
5. **The seams of section 4**: the network at the boundary of the app's HTTP code, and through it
   the terrain; horizon profiles; location and permissions; storage; the time zone; the window and
   the device settings.
6. **The works of 6.16**, run through the code that the app uses, not a copy.
7. **A sun position** for the selected location and instant, used in place of the computed one
   (step 202), as a horizon profile is (4.3); and the device's heading (step 203) through the
   location seam.
8. **Positions**: the parameters of the app's request for positions (step 205) and each position
   that the app takes from it, with its instant of S (step 206).
9. **Frames**: for each frame that the map draws, its instant of S, its camera and its pixels
   (steps 238, 239), and the map tiles it draws with their keys and their bounds on the screen
   (step 240).
10. **The selected time**: each change of it, in order, during a gesture (step 249).
11. **Computations**: each computation of 3.3's `{computation}` that the app starts and each one
    that ends, with its instant of S and, for a `Sun & shade` step, its day (visible area, date,
    resolution) and step (steps 241, 242).
12. **Storage reads**: a storage seam that holds the reading of the offline regions until S has
    advanced (step 208), and that records each read of a kept tile with its instant of S
    (step 248).
13. **Icons**: for each icon on the app's own surfaces, its symbol set, its symbol's name and its
    weight, fill, grade and optical size (step 233).
14. **The browser's HTTP cache** (web): below the website's requests, a cache that answers them as
    the browser's cache does, by the answers' caching headers, and keeps its answers across the
    scenario's page loads; it can be filled before a launch (step 207). An answer that it gives
    reaches no server (4.2).

Each exists only in test builds or behind a test-only switch, and is never shown to the user. The
definitions read what the platform itself shows about the app (its permissions and their dialogs,
its notifications and their channels, its foreground jobs, its system bars, the installed app's
files) from the platform, not through the app.

### 4.7 Checks of every scenario

Besides its own steps, every scenario fails when:

- the app sends a request to a host other than the three servers and, on the web, its own origin
  (NET-3, TEST-6);
- on real terrain, the app requests an elevation tile outside the scenario's sets (B.11);
- the app ends unexpectedly, or an action finds no target;
- a step does not end within the real-time limit of the definitions (5.5).

## 5 Simulated time

TEST-6: S drives every wait, age, window and timeout of the app; the durations of the app's own work
are real time.

### 5.1 The clock S

- S is the device's clock. It gives the app's current time (the launch, `Now`, the year of the date
  chip, the age of a saved answer or a stored tile, the completion date of a region) and drives
  every timer of the app, among them: the camera's rest (DOM-12) where a timer decides it, the
  search pause (SRCH-5), the attribution card's 5 s (ABOUT-1), the 5 s of MAP-12, the slowed
  notice's 2 s (WEB-22), the notices' 8 s (LOC-8), the freshness F of a position (LOC-12), request
  timeouts (NET-6), back-offs and retries (NET-10), server pauses (NET-11), request windows (NET-5,
  WEB-22) and `Reuse searches for` (NET-8).
- S stands still unless a step moves it: steps 3 and 4, the steps with σ (5.3), and step
  94. No other step takes any S.
- The scenario's start is the value of S when it begins: `2025-12-21 12:00:00`, or the time that
  step 1 sets. An elapsed time `{n} s` is the start plus n seconds.
- Real time never moves S: however long the app computes, decodes or draws, S does not advance.
  Drawing, page transitions and the motions of UI-52 MAY run on real time; a step then waits for
  them in real time (5.2).

### 5.2 Idle

The app is **idle** when none of its work can go on without S moving or a server answering: every
computation, decoding, parsing, storage operation, layout, drawing and real-time motion has ended,
and what is left waits for a later instant of S (a timer, a delayed answer, a request held by the
app's own limits or by a server's pause, a read of the regions that step 208 delays), for an answer
that a server holds (step 10), or for the user. The waiting pulse of the location button (UI-52) does not count. The background `Sun & shade`
day (SHADE-12), the agreement check (DEBUG-7) and region downloads are part of the app's work: steps
wait for them too.

Every step ends with the app idle: after its action, the definitions wait in real time until the app
is idle. A check then reads the state at that moment; it does not wait for a state to appear.

### 5.3 The settle second σ

A step marked σ in section 6, while the app runs, does its action and then advances S by exactly 1 s
(5.4). These are the steps that launch the app or can move the camera: every pointer gesture on the
map or the time tape, a drag on an element (step 80), a key press or accessibility action on the
map, a tap of `#location-button` or of a search result, and a change of the window. So the camera
has come to rest (DOM-12: at the latest 300 ms after its last move), every motion that the step
started has ended, and what the app does in answer within 1 s of S has happened. After a σ step, S
is exactly 1 s later than before it; writers count with that (7.4).

### 5.4 Advancing S

When a step advances S from t to t + d:

1. S moves to the next instant in (t, t + d] at which something is due: a timer of the app, a
   delayed answer, the end of a server's pause.
2. Everything due at that instant happens, in the order in which it was scheduled; then the
   definitions wait until the app is idle. Work that this triggers and that is due at the same
   instant happens before S moves on. No due instant is skipped, and none is passed before the app
   is idle at it.
3. Steps 1 and 2 repeat until S = t + d.

A timer due at or before the current S fires while the definitions wait for idle, so that work which
yields with a zero delay goes on. An advance that passes more than 100 000 due instants fails (a
runaway timer); writers avoid long advances while a server keeps failing (7.4).

**When a request counts as sent.** A request is sent at the instant of S at which the app starts it,
that is, hands it to the network after every wait of its own: its request limits (NET-5, WEB-22) and
a server's pause (NET-11). During an advance, a request that a limit or a pause holds back is sent
at the instant at which the app releases it, which step 2 reaches exactly. A held request that the
app drops unsent (WEB-22, NET-11) is never sent and is not in the log. A request started while the
device is offline is sent at that instant (it counts for WEB-22) and fails at once. A request is in
progress from its sending until its answer, failure or cancellation (NET-5).

### 5.5 Real-time limits of the harness

Waiting for idle has a real-time limit per step, which the definitions set (at least 60 s, longer
for steps whose work is long, such as a whole `Sun & shade` day) and document. A step that reaches
it fails, naming what the app was still doing. A limit never moves S and is never a pass. Overlay
scenarios keep the app's work small where the rule allows (7.6).

### 5.6 "Within", "after" and "for at least"

- "Within d" (e.g. MAP-12's 5 s): advance d, then check (`WHEN 5 s pass`, then `THEN …`); the state
  is read at the end of the window.
- "After d" with a tolerance (e.g. NET-6's 20 s ±1 s): check that it has not happened at d minus the
  tolerance and that it has at d plus the tolerance.
- "For at least d" (e.g. LOC-8's 8 s): check that it still holds just before d.
- Relative to a request: `the clock reaches {duration} after {request}` (step 4).
- Real-time budgets are checked only by the timing steps (6.16) and by manual checks.

## 6 The steps

Columns: **#** the step's number; **Pattern**; **Meaning** of an action or a world step, or, for a
check, exactly what passes; **S**: `0` takes no S, `σ` adds the settle second while the app runs
(5.3), `+d` advances S; **On**: the platforms on which the step is available (`all`, `apps` for
Android and iOS, or a list).

Steps added after version 1.0 are numbered on from 202 and stand in the table of their subject, so
the numbers in a table are not always in order (section 9). A step that "arms" an event (steps 61,
218, 219) is written before the step that makes the app do what the event interrupts; the event
then happens during that step.

### 6.1 Clock and time zone

| # | Pattern | Meaning | S | On |
| --- | --- | --- | --- | --- |
| 1 | `the current time is {datetime}` | Sets S, and so the scenario's start. Only before the first launch and before S has moved; with step 2 in either order. | sets | all |
| 2 | `the device's time zone is {zone}` | Before the first launch: the zone the app starts in. Later: the device's zone changes now; the running app keeps its zone until its next launch (DOM-15). | 0 | all |
| 3 | `{duration} pass/passes` | Advances S by the duration (5.4). | +d | all |
| 4 | `the clock reaches {instant}` | Advances S to the instant; fails if S is past it. For `{duration} after {request}`: if that request has not been sent yet, S first advances until it is (for at most 1 h; else the step fails). | +d | all |

### 6.2 Network and servers

An answer rule (steps 8 to 12 and 15 to 18) applies from the moment it is given, to the requests
sent from then on, and to held requests when they are answered. A rule sets one aspect of an answer:
its outcome (status, defect, hold, refusal, network error, places), its delay, its added headers or
its file size; for each aspect, the latest rule that matches the request decides. A `the next …`
rule lapses once used.

| # | Pattern | Meaning | S | On |
| --- | --- | --- | --- | --- |
| 5 | `the device is/goes online/offline` | Online (DOM-29), or offline: no connection, requests fail at once; the platform reports it (web: the browser's online state and its events). `goes online` after offline is "the network returns". | 0 | all |
| 6 | `the device is/goes online through mobile data` | Online through a mobile connection (OFF-14). | 0 | apps |
| 7 | `the device is/goes connected to a network without internet access` | The platform reports a connection (the browser reports online), but every request fails at once with a network error (DOM-29, AND-6). | 0 | all |
| 8 | `{requests} is/are answered with HTTP {n}( and the header {text})` | Outcome: that status with an empty body, e.g. 404, 429, 500, 503; the header as `Name: value`, e.g. `Retry-After: 30`. | 0 | all |
| 9 | `{requests} is/are answered after {duration}` | Delay: the answer comes that long after the request is sent; until then it is in progress. | 0 | all |
| 10 | `{requests} is/are not answered` | Outcome: the server takes the request and sends nothing, until step 13, a timeout of the app or a cancellation. | 0 | all |
| 11 | `{requests} is/are not accepted` | Outcome: no connection is made (the apps' connection timeout, NET-6). On the web as step 10. | 0 | all |
| 12 | `{requests} fail/fails with a network error` | Outcome: the request fails at once, without an answer. | 0 | all |
| 13 | `the held requests to {server} are answered` | Answers now, by their other rules, the requests that step 10 holds at that server. | 0 | all |
| 14 | `{requests} is/are answered normally again` | Removes every rule given before for these requests. | 0 | all |
| 15 | `{requests} is/are answered with {defect}` | Outcome: HTTP 200 with that defect (NET-9, ELEV-2). | 0 | all |
| 16 | `{requests} is/are answered with the header {text}` | Adds the header to the 200 and 304 answers, e.g. `Cache-Control: max-age=60`, `ETag: "v1"`, `Last-Modified: Sun, 21 Dec 2025 10:00:00 GMT`. | 0 | all |
| 17 | `{requests} is/are answered with files of {n} KiB` | Tiles: valid images padded to that whole number of KiB (STORE-2, OFF-22). | 0 | all |
| 18 | `{requests} is/are answered with these places:` | Searches: HTTP 200 with one GeoJSON feature per row, in the rows' order. Columns: `osm` (required: `N`, `W` or `R` and the id, e.g. `N31664302`), `lat` and `lon` (required, degrees) and any of `key`, `value`, `type`, `name`, `street`, `housenumber`, `city`, `county`, `state`, `countrycode`, `extent` (`<west>, <north>, <east>, <south>` in degrees); `key` and `value` are `osm_key` and `osm_value`. An empty cell leaves the field out, `<empty>` sends an empty string and `<blank>` two spaces. A header row alone answers with no places. | 0 | all |
| 19 | `the map/elevation tile {key} changes on the server` | Its content changes and each of its validators gets a new value, so that a conditional request gets 200 (NET-7). | 0 | all |

### 6.3 Terrain, horizon and sun

| # | Pattern | Meaning | S | On |
| --- | --- | --- | --- | --- |
| 20 | `the terrain is a plain at {height}` | Synthetic: every position has that height. Replaces the terrain given before. | 0 | all |
| 21 | `the terrain around {position} is:` | Synthetic terrain of B.6, anchored at the position; replaces the terrain given before. Columns `part`, `from`, `to`, `azimuths`, `height`. Rows: `ground`: the height within 5 m of the anchor (default 500 m); `plain`: the height of every position that no other row gives one (default: the ground's); `sector`: `from` and `to` distances (from included, to excluded), `azimuths` as `170°–190°` (clockwise, both included), `height` as `1500 m`, `1000 m above the eye` or `at 30°` (B.6's elevation angle); `band`: `from` and `to` as distances north of the anchor, e.g. `-100 m` and `0 m`, `height` absolute; `no heights`: `from`, `to` and `azimuths`, no height. Precedence as B.6: no heights, the ground, the first sector that holds the position, a band, the plain. | 0 | all |
| 22 | `the terrain is the pinned tile set/sets {sets}` | Real terrain (4.3). | 0 | all |
| 23 | `the horizon at {position} is complete at {angle} in every direction` | A complete profile with that angle at every grid azimuth (4.3). | 0 | all |
| 24 | `the horizon at {position} is:` | A profile by rows, later rows overriding earlier ones; together they cover every grid azimuth. Columns: `azimuths` (`0°–359.75°`, `80°–100°` or one grid azimuth; clockwise, both included), `angle` (the horizon angle; the lower bound where `upper` is given), `upper` (empty for a complete azimuth, else the upper bound). | 0 | all |
| 202 | `the sun at the crosshair is at the azimuth {angle} and the geometric elevation {angle}` | A synthetic sun (4.6): from now on the sun position of the selected location at the selected instant (SUN-1) is that azimuth and that geometric elevation h (DOM-20), wherever the crosshair is and whatever the selected time. The app derives from it, as from a computed one, the apparent elevation (DOM-21), the details' azimuth and elevation (SUN-8), the sun line (SUN-9) and the sunshine state at that instant. Sun events, day length, sun periods, the strip and the overlay are computed as usual. It shows from the app's next computation of the sun position: write it before the launch, or follow it with a change of the time or the camera. | 0 | all |

### 6.4 Location

| # | Pattern | Meaning | S | On |
| --- | --- | --- | --- | --- |
| 25 | `location is switched on/off on the device` | The device's location switch. | 0 | all |
| 26 | `the app's location access is {access}` | After the launch: a change made outside the app (LOC-7). On the web `precise` and `approximate` are the same (WEB-13). | 0 | all |
| 27 | `the device reports the position {position}( {accuracy})` | A position at the current S (4.4); default accuracy 10 m. | 0 | all |
| 28 | `the device's last known position is {position}, received {duration} ago` | Before the launch. | 0 | all |
| 29 | `the user {answer} in the location permission dialog` | Answers the open dialog. | 0 | all |
| 30 | `the user allows/refuses notifications in the permission dialog` | Android 13 and later (OFF-14, AND-7). | 0 | android |
| 31 | `the location/notification permission dialog is( not) shown( with the text {text})` | The platform's dialog is open now, on iOS with that purpose text (IOS-4); or it is not. | 0 | all |
| 32 | `the app is( not) receiving position updates` | The app has, or has not, a running request for positions (LOC-15). | 0 | all |
| 203 | `the device reports the heading {angle}` | The device's compass heading from now on, 0° = north, clockwise: apps through the platform's heading and orientation sensors; web as `deviceorientationabsolute` and `deviceorientation` events, with `webkitCompassHeading` where the browser has it. Before this step the device reports no heading. | 0 | all |
| 204 | `the app has( not) asked for location access in the background` | Asked: the app has requested, or declares that it may request, location access beyond while in use (LOC-4): on Android `ACCESS_BACKGROUND_LOCATION` in its manifest or in a request; on iOS the `Always` authorization or the `NSLocationAlwaysAndWhenInUseUsageDescription` key. Not asked: none of these. | 0 | apps |
| 205 | `the app's request for positions asks for the platform's highest accuracy` | The app has a running request for positions (step 32) at the platform's highest accuracy (LOC-15): Android satellite positioning (the GPS provider, with the network provider where available, or the high-accuracy priority); iOS `kCLLocationAccuracyBest` or `kCLLocationAccuracyBestForNavigation`; web `enableHighAccuracy: true`. | 0 | all |
| 206 | `the app has taken {count} position/positions( between {instant} and {instant})` | So many positions reached the app's own code from its request for positions and were used by it (4.6), in the scenario or with S in that range, both ends included. A position that the platform withholds under the app's request, or that the app drops on arrival without using it, is not taken (LOC-15: at most one per second). | 0 | all |

### 6.5 Storage

| # | Pattern | Meaning | S | On |
| --- | --- | --- | --- | --- |
| 33 | `the stored settings are:` | Before the launch. Columns `setting`, `value`. Settings by their entry labels (SET-5), `Sun & shade cell`, `Sun & shade step`, the debug switches by name, `Last view` (`{position} at map zoom {zoom}`), `Details` (`expanded`, `collapsed`) and `First-run hint` (`dismissed`, `not dismissed`). Values as the Settings page shows them (`on`, `off` for a switch); a value that is not allowed is stored as written; `unreadable` stores a value that cannot be read, e.g. one of another type (SET-19). | 0 | all |
| 34 | `the stored settings cannot be read as a whole` | Before the launch (SET-19). | 0 | all |
| 35 | `the first-run hint has been dismissed` | Before the launch; as the row `First-run hint`, `dismissed` of step 33. | 0 | all |
| 36 | `the app has saved the answer to {text} for the rounded crosshair {n}, {n}, received {duration} ago, with these places:` | Saved places and a saved answer (SRCH-20), as if Photon had answered the normalized text at that rounded crosshair that long ago; the table as step 18. | 0 | all |
| 37 | `the device has stored the map/elevation tile {key}( as not published), received {duration} ago( with the header {text})` | A browsed tile or a 404 record (OFF-1), with that header of its answer (NET-7). It holds what the server would answer for that tile at the launch: an elevation tile drawn from the scenario's terrain (4.3), a map tile as 4.1 or the answer rules given before the launch say. | 0 | apps |
| 38 | `the device's storage is low/full/sufficient` | Low: the platform's low-storage condition (STORE-4; iOS: under 500 MiB free, IOS-6). Full: no tile can be written (STORE-7). | 0 | apps |
| 39 | `the device has {n} MiB of free storage` | IOS-6. | 0 | ios |
| 40 | `the browser refuses storage for the site` | WEB-10, SET-17, e.g. in private browsing. | 0 | web |
| 41 | `removing {stored} fails` | The next removal of them fails (SRCH-29), or leaves some of them (OFF-24). | 0 | all |
| 42 | `the user clears the app's data` | While the app is closed. Apps: the app's data deleted in the system settings; web: the site's data cleared. A fresh install. | 0 | all |
| 43 | `the app's cache is cleared` | By the system or the user (STORE-1). | 0 | apps |
| 207 | `the browser has cached the map/elevation tile {key}, received {duration} ago( with the header {text})` | Before the launch: the browser's HTTP cache holds the tile's answer from the simulated world, as step 37 says what a stored tile holds (HTTP 200, with that header of its answer, NET-7), received that long before S, as if the website had loaded it then (STORE-6, DOM-10). The web counterpart of step 37; an answer that the cache gives is not in the request log (4.2). | 0 | web |
| 208 | `the app's stored regions are read only after {duration}` | From now on, each read of the offline regions and their states from the app's storage ends that long (of S) after it starts; until then the app waits for a later instant of S (5.2). For the unknown regions' state of OFF-25. | 0 | apps |

### 6.6 Device, window and lifecycle

| # | Pattern | Meaning | S | On |
| --- | --- | --- | --- | --- |
| 44 | `the window is {n} × {n} pt( with the insets {insets})` | The window's size; later in a scenario, a change of the window (UI-6). Insets only on the web; the apps have their system bars'. iOS: only the sizes of the simulators that the iOS definitions use, with their own insets (7.6); a scenario that needs another size leaves out `@ios` (2.4). | σ | all |
| 45 | `the device is rotated to portrait/landscape` | Width and height swap; the insets turn with the device. | σ | all |
| 46 | `the text size is {n} %` | The platform's text size (UI-47): Android's font scale, iOS the Dynamic Type size whose body size is nearest, the web the browser's font size. | 0 | all |
| 47 | `the user uses a mouse and keyboard` | Pointer steps then use the mouse: a tap is a click, a double tap a double click, a drag a mouse drag, a pinch a trackpad pinch (WEB-11). | 0 | web |
| 48 | `the device's {setting} is on/off` | — | 0 | all |
| 49 | `the device's language is {text}` | E.g. `German (Switzerland)`, with that region's formats (UI-48). | 0 | all |
| 50 | `the browser offers no screen wake lock` | SET-7. | 0 | web |
| 51 | `the app is launched` | A launch by the user (DOM-30; web: a page load in a new tab), with the world as it stands. | σ | all |
| 52 | `the app is launched showing {position} at map zoom {zoom}` | Stores that last view (`Start at` must be `Last view`), then step 51. | σ | all |
| 53 | `the user reloads the page` | A launch in the same tab (WEB-9). | σ | web |
| 54 | `the app is closed` | The user closes it (apps: from the recent apps; web: closes the tab). | 0 | all |
| 55 | `the app goes to the background` | DOM-30; web: the page becomes hidden. | 0 | all |
| 56 | `the app returns to the foreground` | Also the user's return after step 59, which recreates the app (UI-7). | 0 | all |
| 57 | `the screen turns off/on` | — | 0 | all |
| 58 | `the app's process ends` | Ended by the platform or the user (OFF-16). | 0 | apps |
| 59 | `the platform ends the app in the background` | For UI-7 and IOS-9. | 0 | apps |
| 60 | `the device restarts` | AND-7, OFF-16. | 0 | apps |
| 61 | `the app's process ends while it stores the map/elevation tile {key}` | Arms the end (STORE-5): the process ends during the app's next write of that tile, after part of it has been written, not at this step. Written before the step that makes the app store the tile (e.g. the launch at a view that needs it); after that step the app is not running. | 0 | apps |
| 209 | `the app is updated to a newer version` | While the app is closed: a build of the same app with a higher version is installed over it, as an update from the store is; its data are kept (DOM-30, STORE-1). | 0 | apps |
| 210 | `the display has {n} pixels per pt` | Before the launch: the display's density; the window's size in pt stays (DOM-31). Android: the dp scale, e.g. `2.625`; iOS: only the scale of a simulator that the iOS definitions use (`3` for the default iPhone, `2` for the 820 × 1180 pt iPad, 7.6); web: `devicePixelRatio`. | 0 | all |
| 211 | `the device runs Android {n}` | Before the launch: the emulator runs that major version of Android, whole, from `10` (API level 29) on (AND-1). | 0 | android |
| 212 | `the device has no Google Play services` | Before the launch: the emulator's system image has no Google Play services (AND-1, AND-5). | 0 | android |
| 213 | `the platform refuses the app's data-sync foreground jobs` | From now on the platform refuses to start a foreground job of the data-sync kind for the app, as Android 12 and later do while the app is in the background and Android 15 does once the app's daily time for such jobs is used up (AND-7); the start fails as the platform fails it. | 0 | android |
| 214 | `the app is shown in Split View at one-third/half/two-thirds of the screen's width` | On the iPad window (820 × 1180 pt, step 44) in its current orientation, the app shares the screen with another app in Split View and takes about that part of its width, at the size that the platform gives it (IOS-1, UI-13); the iOS definitions document the sizes. | σ | ios |
| 215 | `the app is shown in Slide Over` | On the iPad window, the app floats in Slide Over over another app, at the platform's size (IOS-1). | σ | ios |
| 216 | `the browser is {text}` | Before the launch: the website runs in that browser engine, in the build that the web definitions pin: `Chromium` (as Chrome and Edge), `Firefox` or `WebKit` (as Safari) (WEB-1). | 0 | web |
| 217 | `the user's style sheet sets the text spacing of WCAG 1.4.12` | A user style sheet that sets, on every element, the line height to 1.5 times the font size, the spacing after paragraphs to 2 times, the letter spacing to 0.12 times and the word spacing to 0.16 times the font size (UI-47). | 0 | web |
| 218 | `the app's process ends while it deletes a region` | Arms the end, as step 61 does: the process ends during the app's next deletion of a region (OFF-19), after the region has left the list and before all its data are removed. | 0 | apps |
| 219 | `the device loses power while the app stores the map/elevation tile {key}` | Arms the power loss, as step 61 does: during the app's next write of that tile (STORE-5) the device loses power, so the app's process ends and what was written but not yet on the storage medium is lost; the device then starts again, as after step 60. | 0 | apps |

### 6.7 Map gestures

The finger, or the mouse after step 47, acts on the map; the map's content follows the finger.

| # | Pattern | Meaning | S | On |
| --- | --- | --- | --- | --- |
| 62 | `the user drags the map {n} pt {dir}` | One drag from the crosshair, without a fling. | σ | all |
| 63 | `the user drags the map from {point} to {point}` | One drag, without a fling. | σ | all |
| 64 | `the user pans the map to {position}` | As many drags as needed until the map centre is the position (±0.0001°); the zoom stays. The definitions drag by fractions of a pt where needed: at map zoom 5 one pt is about 0.02°. | σ | all |
| 65 | `the user flings the map {dir}` | A fast swipe (at least 2000 pt/s at release); the map moves on and stops by itself. | σ | all |
| 66 | `the user pinches the map to zoom in/out by {n} level/levels( about {point})` | A pinch of scale 2^n about the point (default: the crosshair). | σ | all |
| 67 | `the user double-taps the map at {point}` | — | σ | all |
| 68 | `the user taps the map at {point}` | — | σ | all |
| 69 | `the user tries to rotate/tilt the map with two fingers` | A two-finger rotation by 45°, or a two-finger vertical drag by 100 pt (MAP-4); on the web with two touch points of the emulated touch screen. | σ | all |
| 70 | `the user starts dragging the map at {point}` | Finger down and a first move of 10 pt to the right; the finger stays down. | 0 | web, android |
| 71 | `the user moves the finger {n} pt {dir}` | While a drag of step 70 or 76 is held. | 0 | web, android |
| 72 | `the user lifts the finger` | Ends the held drag, without a fling. | σ | web, android |
| 73 | `the user scrolls the mouse wheel {n} notch/notches forward/backward over {point}` | WEB-11; forward zooms in. A mouse, also without step 47. | σ | web |
| 220 | `the user tries to rotate/tilt the map with the mouse` | The mouse gestures with which map libraries rotate or tilt a map (MAP-4), each from the crosshair: rotate, a drag of 100 pt to the right with the right button held, then the same with the left button and Ctrl held; tilt, a drag of 100 pt up with the right button held, then the same with the left button and Ctrl held. A mouse, also without step 47. | σ | web |

### 6.8 Time tape

| # | Pattern | Meaning | S | On |
| --- | --- | --- | --- | --- |
| 74 | `the user drags the time tape {n} pt left/right` | One drag on the tape, without a fling. | σ | all |
| 75 | `the user drags the time tape until the needle is at {time}` | As many drags as needed, each within the visible strip and ending without a fling; the last one ends with that time of the selected day exactly under the needle. | σ | all |
| 76 | `the user starts dragging the time tape` | Finger down on the tape and a first move of 10 pt to the left; the finger stays down. | 0 | web, android |
| 77 | `the user flings the time tape left/right` | A fast swipe (at least 1500 pt/s at release). | σ | all |
| 78 | `the user taps the time tape at {time}` | A tap on the strip where that time of the selected day is drawn, within the visible span. | σ | all |

### 6.9 Taps, typing, keys and controls

| # | Pattern | Meaning | S | On |
| --- | --- | --- | --- | --- |
| 79 | `the user taps {target}( in {target})` | A tap on the element (on a link in a line, on the link's text); the second target narrows where the first is looked for. Scrolls it into view first only when no part of it can be tapped where it is, by the least scrolling that makes it tappable; an element that can be tapped is tapped without scrolling. | 0; σ for `#location-button` and a search result (`#search-result-<n>` or a part of it) | all |
| 80 | `the user drags {target} {n} pt {dir}` | One drag that starts at the element's centre, e.g. inside the panel (UI-11). | σ | all |
| 81 | `the user goes back` | The platform's back (UI-2): Android's back, on iOS the swipe from the left edge of a page, on the web the browser's back button. | 0 | all |
| 82 | `the user taps outside the dialog` | Closes a dialog where the platform allows it (IOS-8). | 0 | all |
| 83 | `the user dismisses {target}` | Swipes a transient notice away, as the platform offers (LOC-8). | 0 | apps |
| 84 | `the user types {text}( in {target})` | Into the focused field (or the target, focused first), one character at a time, each a change of the text (SRCH-5), all at the current S. | 0 | all |
| 85 | `the user replaces the text of {target} with {text}` | One change of the whole text. | 0 | all |
| 86 | `the user presses {text}( on {target})` | A key, on the focused element or on the target (focused first): `Tab`, `Shift+Tab`, `Enter`, `Space`, `Escape`, `Backspace`, `ArrowLeft`, `ArrowRight`, `ArrowUp`, `ArrowDown`, `+`, `=` or `-`. Apps: on a hardware keyboard attached to the device (iOS: with Full Keyboard Access on), as the platform delivers the key. | 0; σ on `#map` | all |
| 87 | `the user performs the accessibility action {text} on {target}` | E.g. `Zoom in` on `#map`, `Later` on `#time-tape` (UI-46, TIME-12), as the platform's screen reader performs it; on the web, the key that UI-46 names. | 0; σ on `#map` | all |
| 88 | `the user turns {target} on/off` | Taps the switch unless it is already in that state. | 0 | all |
| 89 | `the user moves the slider {target} to {text}` | Drags it to the stop whose value text is the text, and lets go. | 0 | all |
| 90 | `the user moves the slider {target} to {text} without letting go` | — | 0 | web, android |
| 91 | `the user lets go of the slider` | — | 0 | web, android |
| 92 | `the user picks {date} in the date dialog` | Sets the open date dialog's value, without confirming. | 0 | all |
| 93 | `the user picks {clock} in the clock dialog` | Sets the open clock dialog's hour and minute, without confirming. | 0 | all |
| 94 | `the user searches for {text}` | Taps `#coordinates-label`, types the text (step 84), then 1 s passes. | +1 s | all |
| 95 | `the user selects the date {date}` | Taps `#date-button`, picks the date, taps `#date-dialog-ok`. | 0 | all |
| 96 | `the user selects the time {clock}` | Taps `#selected-time`, picks the time (step 93), taps `#time-dialog-ok`. | 0 | all |
| 97 | `the user chooses {text} for {text}` | On the Settings page: taps the choice entry whose label is the second text, then the option that is the first (SET-3). | 0 | all |
| 98 | `the user scrolls {target} up/down by {n} pt` | Scrolls the scrolling element. | 0 | all |
| 99 | `the user scrolls {target} until {target} is in view` | — | 0 | all |
| 221 | `the text/bounds of {target} is/are noted as {label}` | Records, under that name for the rest of the scenario, the element's visible text (3.4) or its visible bounds (6.11), for steps 222 and 226. | 0 | all |

### 6.10 Element checks

| # | Pattern | Passes when | S | On |
| --- | --- | --- | --- | --- |
| 100 | `{target} is( not) shown` | Shown: on the current screen and not hidden; it may lie in a part of a scrolling element that is scrolled out of view. Not shown: absent or hidden. | 0 | all |
| 101 | `{target} is fully visible` | Shown, entirely inside the window and the visible part of its scrolling element, and not covered by another element. | 0 | all |
| 102 | `{target} shows {text}( {text-tolerance})` | Its visible text (3.4) equals the text; with a tolerance, each `HH:mm` time or each number may differ by that much, and all else is equal. | 0 | all |
| 103 | `{target} shows {text} where:` | The text is a pattern whose placeholders `<name>` stand for values, and the visible text matches it. Columns: `placeholder` (the name), `value` (the expected value; `at least {n}` or `at most {n}` for a number; or `any time`, `any number`, `any whole number`, `any duration`, `any text`), `tolerance` (optional: `±{n} min` for a time, `±{n}` for a number in its own unit, e.g. the minutes of `<m> min`, `±{n} %` of the expected value). A placeholder not in the table, other than those of `{text}`, matches any text. | 0 | all |
| 104 | `{target} shows the lines:` | Its separate lines of text (values on lines of their own, as in the debug box), in order and no others, equal the rows of the column `line`; `<name>` in a row matches any text. | 0 | all |
| 105 | `{target} wraps into the lines( {text-tolerance}):` | Its text as drawn breaks into exactly the rows of the column `line`, in order, white space at the breaks left out; with a tolerance, each row is compared as step 102 compares a text. | 0 | web, android |
| 106 | `{target} is enabled/disabled` | — | 0 | all |
| 107 | `{target} is( not) selected` | A toggle segment, or an option marked in a choice dialog. | 0 | all |
| 108 | `{target} is on/off` | A switch. | 0 | all |
| 109 | `{target} has the keyboard focus` | — | 0 | all |
| 110 | `the search results are:` | `#search-result-1` onwards hold exactly the rows, in order. Columns, any of: `title`, `line`, `distance`, compared with the parts `-title`, `-line` and `-distance` (UI-49). | 0 | all |
| 111 | `the address {text} is opened outside the app` | The device's browser was asked to open it (web: in a new tab), and the app's screen stays as it was. The two addresses are compared as the URL standard (WHATWG) writes them out after parsing, which browsers and the platforms do to a link's address: so `https://opentopomap.org` and `https://opentopomap.org/` are the same address. Nothing else is normalised. | 0 | all |
| 112 | `no address has been opened outside the app` | — | 0 | all |
| 113 | `the system settings are opened at {settings-page}` | LOC-5, LOC-9, LOC-10. | 0 | apps |
| 114 | `the choice dialog {text} lists the options {text-list}, with {text} marked` | `#choice-dialog` is open, titled with the first text, with exactly these options in this order, only that one marked. | 0 | all |
| 115 | `the date dialog is open at {date}` | `#date-dialog` is open with that date selected. | 0 | all |
| 116 | `the clock dialog is open at {clock}` | `#time-dialog` is open with that hour and minute, shown as a 24-hour clock whatever the device's clock setting: its hours run from 0 to 23 and it offers no AM/PM choice (TIME-7). | 0 | all |
| 117 | `the date dialog offers the dates from {date} to {date}` | At least that range can be picked (TIME-5). | 0 | all |
| 118 | `no dialog is shown` | No dialog of the app or the platform is open. | 0 | all |
| 119 | `the on-screen keyboard is( not) shown` | — | 0 | apps |
| 120 | `the screen holds no control other than {target-list}` | Every element that reacts to a tap or is announced as a button, link, switch, slider or text field is one of the targets or lies inside one (UI-1, UI-25). | 0 | all |
| 121 | `the browser's address is the same as at the launch` | WEB-9. | 0 | web |
| 122 | `the page's robots directive is {text}` | WEB-2, e.g. `noindex, nofollow`. | 0 | web |
| 123 | `the website's file {text} has the lines:` | The file at that path from the website's root, e.g. `robots.txt`, has exactly the rows of the column `line` (WEB-2). | 0 | web |
| 222 | `{target} shows the text noted as {label}` | Its visible text equals the text noted under that name (step 221). | 0 | all |
| 223 | `{target} is( not) underlined` | Underlined: every character of its visible text is drawn with an underline, as a link in a line is. Not underlined: none is. | 0 | all |
| 224 | `{target} is the HTML element {text}` | The element with that test id, or where the test id sits on a wrapper the one element inside it that the user operates, is that HTML element, by its lower-case tag name: e.g. `button`, `a`, `input`, `dialog` (WEB-11). | 0 | web |
| 225 | `the debug box's {text} line counts {count} network/storage/memory tile/tiles` | The debug box's line that starts with that label (DEBUG-5: `Grid tiles`, `Horizon tiles`) gives so many tiles that came from the network, from storage on the device or from memory. The definitions read the line in the implementation's own format of DEBUG-5, which they document; a source that the line does not give counts as 0. | 0 | all |

### 6.11 Layout and drawing checks

Bounds are visible bounds as UI-23 measures them (for the attribution button, its circle) unless a
step says "to touch". The floating elements are those of UI-12 that are shown: `#coordinates-label`,
`#settings-button`, `#location-button`, `#attribution-button`, `#overlay-toggle`,
`#overlay-status-card`, `#attribution`, `#first-run-hint`, `#debug-box`, `#sun-panel`,
`#offline-notice` and `#slowed-notice`. Sizes and distances are met within ±0.5 pt unless a
tolerance is given (DOM-35).

| # | Pattern | Passes when | S | On |
| --- | --- | --- | --- | --- |
| 124 | `{target} lies {side} {target}( at least {n} pt apart)` | Its bounds lie entirely on that side of the other's, with at least that gap. | 0 | all |
| 125 | `{target} and {target} share their left/right/top/bottom edge` | — | 0 | all |
| 126 | `{target} is {n} × {n} pt( {tolerance})` | Width × height. | 0 | all |
| 127 | `{target} is at least {n} × {n} pt to touch` | Its touch target (UI-45). | 0 | all |
| 128 | `the compact/wide layout is shown` | Compact: `#sun-panel` spans the window's full width and reaches its bottom edge. Wide: `#sun-panel` lies left of the crosshair's box and `#overlay-toggle` right of it (UI-13). | 0 | all |
| 129 | `the floating elements are at least {n} pt apart and do not overlap` | Every pair of shown floating elements, by visible bounds; and their touch targets do not overlap. | 0 | all |
| 130 | `every floating element lies inside the safe area, at least {n} pt from its edges` | Visible bounds; touch targets inside the safe area (UI-10). UI-10's exception: in the compact layout the information panel's background may reach the window's bottom and side edges, so `#sun-panel` counts there by the bounds of its content. | 0 | all |
| 131 | `no floating element lies within {n} pt of the crosshair's box` | UI-23. | 0 | all |
| 132 | `no text on the screen is truncated or cut off` | Every text of the current screen is shown whole, apart from the debug box's lower lines (UI-21, UI-23). | 0 | web, android |
| 133 | `the content of {target} does( not) scroll` | Its content is taller than its visible part, or fits. | 0 | all |
| 250 | `{target} can/cannot be scrolled` | A drag on it, the mouse wheel over it or the platform's scroll action moves its content; or none does, so content that does not fit stays cut off (UI-21). | 0 | all |
| 134 | `{target} is scrolled by {n} pt( {tolerance})` | Its scroll offset from the top. | 0 | all |
| 135 | `the pixel at {point} is {colour}( {tolerance})` | The colour drawn there; exact unless a tolerance is given. | 0 | all |
| 136 | `the background/foreground of {target} is {colour}` | Background: the colour of most of the element's pixels. Foreground: the colour in which its text and icons are drawn, ±8 per channel. Antialiasing blends that colour into the background, so it is read from the other pixels, those more than 8 from the background in some channel: the seed is the most common colour among the other pixels whose RGB distance from the background is at least 0.97 of the largest; the blends are the other pixels that in every channel, counted from the background towards the seed (upwards where the two are equal), lie from 2 short of the background to 8 beyond the seed; in each channel the foreground has the value of the blends that lies farthest from the background's. Other pixels outside that range, such as those of an edge in another colour, are left out. An element without other pixels has no foreground, and the check fails. | 0 | all |
| 137 | `the contrast of the foreground of {target} against its background is at least {n}:1` | The WCAG 2 ratio of the two colours of step 136 (UI-53). | 0 | all |
| 138 | `the text of {target} is set in {text}( at least {n} pt)` | Its typeface family, and its size at least that (UI-36). | 0 | web, android |
| 139 | `{target} shows the symbol {text}` | The exposed symbol name (UI-37, UI-54), e.g. `my_location`. | 0 | all |
| 140 | `{target} shows a focus ring at least {n} pt thick with a contrast of at least {n}:1` | The ring's pixels against the same pixels unfocused (UI-38). | 0 | all |
| 226 | `{target} has the bounds noted as {label}( {tolerance})` | Its visible bounds equal those noted under that name (step 221), each edge within ±0.5 pt or the tolerance. | 0 | all |
| 227 | `{target} is {n} pt wide/tall or more/less` | Its visible width, or height, is at least (`or more`) or at most (`or less`) that. | 0 | all |
| 228 | `{target} and {target} are equally wide/tall` | Their visible widths, or heights, are equal. | 0 | all |
| 229 | `the touch targets of {target-list} do not overlap` | No two of the elements' touch targets (UI-45) share a point. | 0 | all |
| 230 | `the hatching around {point} is {colour}( {tolerance}) on {colour}` | The pixels of the 16 × 16 pt square centred on the point, as far as it lies inside the element drawn there (the overlay, the tape's strip, or a legend swatch less its rounded corners; on the map without the pixels that 6.12 leaves out): each is within ±8 per channel of a mix of the first colour, the stripes', and the second, the ground's, and is a stripe pixel when it is nearer the first colour, else a ground pixel; the stripe pixels form stripes rising to the right (from lower left to upper right), each narrower than the gaps beside it, with at least one stripe and one gap (UI-35). With a tolerance, every stripe pixel is within it of the first colour, as crisp stripes are (SHADE-8); without one, the pixels at a stripe's edges may be smoothed. | 0 | all |
| 231 | `the text of {target} is set at the same size as the text of {target}` | Their font sizes are equal (UI-36). | 0 | web, android |
| 232 | `the bundled typeface {text} has a glyph for every character of {text}` | The font files of that family that the implementation ships (UI-36) map every character of the second text to a glyph of their own, so that no fallback font draws it. | 0 | all |
| 233 | `every icon on the screen is a {text} symbol of one weight and style` | Every icon of the app's own surfaces on the current screen (UI-37), native controls of the platform aside, exposes (4.6) that symbol set, the name of a symbol that the set has, and its weight, fill, grade and optical size, which are the same for all of them. An icon may be drawn from the set's font or from the symbol's vector image. | 0 | web, android |
| 234 | `the system bars' icons are dark/light` | The icons that the platform draws over the app in its status bar and navigation bar (UI-32): Android the light-bars appearance (dark icons) or not; iOS the status bar style with dark content, or light content. | 0 | apps |

### 6.12 Map, overlay, sun line, strip and position

Overlay checks classify the map's pixels at the `Overlay opacity` chosen at the time, over the
default white map tiles: **sun** (untinted) within ±8 per channel of #FFFFFF; **shade** within ±8 of
Shade (#3A6496) drawn over white at the opacity; **unknown** each pixel a mix of white and Hatch
(#66717D) drawn over white at the opacity (±8), with at least one pixel within ±8 of each. Pixels
within 2 pt of the crosshair, the sun line, the position dot or its accuracy circle, or under a
floating element, are left out (UI-23).

| # | Pattern | Passes when | S | On |
| --- | --- | --- | --- | --- |
| 141 | `the map centre is {position}( {tolerance})` | The camera's centre; default ±0.0001°. | 0 | all |
| 142 | `the map zoom is {zoom}( {tolerance})` | The camera's zoom (DOM-5); default ±0.01. | 0 | all |
| 143 | `the map is north-up and flat` | Bearing 0° and tilt 0° (MAP-4). | 0 | all |
| 247 | `the map centre's latitude is between {angle} and {angle}` | The camera's centre has a latitude in that range, both ends included, whatever its longitude (DOM-2). | 0 | all |
| 144 | `the overlay shows sun/shade/unknown around {point}` | Every counted pixel of the 16 × 16 pt square centred on the point is of that class. | 0 | all |
| 145 | `the overlay shows sun/shade/unknown in the whole visible area` | Every counted pixel of the map is of that class. | 0 | all |
| 146 | `the map shows no pixel of the colour {colour}` | No counted pixel of the map is within ±8 per channel of it, e.g. Fog #E1E6EB for a blank tile (MAP-11). | 0 | all |
| 147 | `the sun line is solid/dashed/dotted` | Its exposed style (UI-54). | 0 | all |
| 148 | `the sun line points to the azimuth {angle}( {tolerance})` | Its exposed azimuth; default ±1° (SUN-9). | 0 | all |
| 149 | `the sun line is {n} pt long( {tolerance})` | Its exposed length. | 0 | all |
| 150 | `the strip step at {time} is {state}` | The exposed state of the step that holds that time (UI-54). | 0 | all |
| 151 | `the strip steps from {time} to {time} are {state}` | Every step from the one that holds the first time to the one that holds the second. | 0 | all |
| 152 | `every/no strip step is {state}` | — | 0 | all |
| 153 | `the first/last strip step that is not {state} is between {time} and {time}` | The step's start lies in that range, both ends included (TIME-14). | 0 | all |
| 154 | `the strip has {n} steps of {duration}` | The selected day's steps (DOM-19, REF-22). | 0 | all |
| 155 | `the time under the needle is {time}` | The exact time at the needle (TIME-11), seconds allowed. | 0 | all |
| 249 | `the selected time took every step that the last fling passed` | During the last fling of the time tape (step 77) the selected time changed step by step (4.6): in order, it took every step of the selected day from the step selected when the fling began to the step on which the needle stopped, none skipped (TIME-10). | 0 | all |
| 156 | `the time tape's hour labels are {text}` | The labels over the whole selected day, in order, separated by one space (TIME-9). | 0 | all |
| 157 | `the position dot is fresh/old at {position}( {tolerance})` | `#position-dot` is shown there (default ±0.0001°) with that exposed state (UI-54). | 0 | all |
| 158 | `the accuracy circle has a radius of {distance}( {tolerance})` | `#position-accuracy`, measured on the ground; default ±10 % (LOC-11). | 0 | all |
| 159 | `the location button is idle/waiting/ready` | Idle: symbol `location_searching`, icon `steady`. Waiting: `location_searching`, `pulsing`, or `dimmed` under reduce motion. Ready: `my_location`, `steady` (LOC-2, UI-54). | 0 | all |
| 160 | `the location button's icon is pulsing/dimmed/steady` | Its exposed state (UI-54). | 0 | all |
| 161 | `the app does( not) keep the screen on` | Apps: the screen timeout is held off; web: a screen wake lock is held (SET-7). | 0 | all |
| 162 | `the app is( not) in the foreground` | Not in the foreground: the app has been left, e.g. by the platform's back on the map screen (UI-2); web: the page is hidden or another page is shown. | 0 | all |
| 235 | `the position dot shows no direction` | `#position-dot` is shown, and what is drawn within 48 pt of its centre is the same (±8 per channel) as at the end of the last step that reported a position (step 27): a heading reported since (step 203) has changed nothing there, so no arrow, cone or compass shows it (LOC-11). | 0 | all |
| 236 | `the needle is on a step` | The time under the needle (step 155) is exactly the time of one of the selected day's steps (DOM-19, TIME-8). | 0 | all |
| 237 | `the state badge is {state}` | The exposed state of `#sun-state` (UI-54). | 0 | all |
| 238 | `the map has drawn no frame with another camera since the launch/return` | Every frame that the map has drawn since the app's last launch, or since the start of the map screen's last return from a page (the tap or back that left the page), shows the camera that the map shows now (centre ±0.0001°, zoom ±0.01, north-up and flat), and it has drawn at least one: no move, animated or not, led there (UI-8, UI-9, SRCH-27). | 0 | all |
| 239 | `every map frame drawn since {instant} shows only sun, shade and unknown overlay pixels` | In every frame that the map has drawn while S was at or after the instant, every counted pixel (6.12) is sun, shade, or a pixel of the unknown hatching (white, or Hatch over white at the opacity, ±8 per channel): no frame blends two overlays or smooths a cell edge (SHADE-8). | 0 | all |
| 240 | `the map shows only map tiles of zoom {zooms}, each drawn {n} pt wide( {tolerance})` | Every map tile that the map draws now inside the window has a tile zoom of `{zooms}` and is drawn that wide (default ±0.5 pt), and at least one is drawn (DOM-7). | 0 | all |
| 241 | `{count} {computation} has/have started( between {instant} and {instant})` | So many computations of that kind (3.3) have started in the scenario, across launches, or with S in that range, both ends included. | 0 | all |
| 242 | `no Sun & shade step has been computed twice` | Within each launch, no step of a `Sun & shade` day (one visible area, date and resolution: DOM-13, SHADE-13) has been computed again after a computation of it had ended; a computation abandoned before its end does not count (SHADE-13, IOS-7). | 0 | all |

### 6.13 Request checks

Counts and times come from the request log (4.2) of the whole scenario, across launches.

| # | Pattern | Passes when | S | On |
| --- | --- | --- | --- | --- |
| 163 | `{count} {request-kind} has/have been sent( between {instant} and {instant})` | So many such requests have been sent in the scenario, or with S in that range, both ends included. | 0 | all |
| 164 | `a request to {text} has been sent` | One with exactly that address. | 0 | all |
| 165 | `every request to {server} has an address of the form {text}` | E.g. `https://tile.opentopomap.org/<z>/<x>/<y>.png`: each `<name>` matches one or more characters other than `/`, `?`, `&` and `=`. | 0 | all |
| 166 | `{request} was {text}` | Its address is exactly the text. | 0 | all |
| 167 | `{request} was sent at {instant}( {tolerance})` | Exactly unless a tolerance is given. | 0 | all |
| 168 | `{request} was sent at least {duration} after {request}` | — | 0 | all |
| 169 | `the requests for the map tile {key} were sent at least {duration} apart, the gaps never shrinking` | NET-10. | 0 | all |
| 170 | `every/no request to {server} carried the header {text}` | The text is `Name: value` (that value exactly), or `Name` alone (any value). | 0 | all |
| 171 | `every request to {server} carried a header {text} that starts with {text}` | E.g. `Referer` starting with `<origin>` (NET-2). | 0 | all |
| 172 | `{request} carried the/no header {text}` | As step 170. | 0 | all |
| 173 | `no request to {server} needed a CORS preflight` | NET-2. | 0 | web |
| 174 | `at most {n} requests to {server} were in progress at the same time` | In the whole scenario (NET-5, 5.4). | 0 | all |
| 175 | `at most {n} requests to {server} were sent in any {duration} window` | Within each launch (web: each page load, WEB-22). | 0 | all |
| 176 | `no request contained the coordinates of {position}` | No address, header or body holds its latitude or its longitude written with 2 or more decimals (PRIV-2). | 0 | all |
| 243 | `every request to the website's origin was for one of its built files` | Every request that the page sent to its own origin (4.2) was a `GET` of a file of the website's build output: none sent the page's data to the origin or asked it to compute anything (WEB-2). | 0 | web |

### 6.14 Stored data and the installed app

| # | Pattern | Passes when | S | On |
| --- | --- | --- | --- | --- |
| 177 | `the device has( not) stored the map/elevation tile {key}( as not published)` | OFF-1, STORE-5. | 0 | apps |
| 178 | `the stored map/elevation tiles take {n} MiB( {tolerance})` | The sum of their data (STORE-3). | 0 | apps |
| 179 | `the app has saved {count} place/places( titled {text})` | Saved places (SRCH-20), or those with that title. | 0 | all |
| 180 | `the app has( not) saved an answer to {text}` | A saved answer for that normalized text. | 0 | all |
| 248 | `{count} stored map/elevation tile/tiles has/have been read( between {instant} and {instant})` | So many reads of kept tiles (OFF-1) from the device's storage, each read of a tile counted, in the scenario or with S in that range, both ends included; a tile that the app holds in memory is not read from storage (HOR-10). | 0 | apps |
| 181 | `a progress notification shows the title {text} and the progress {text}( in the channel {text})` | OFF-14, AND-7. | 0 | android |
| 182 | `no progress notification is shown` | Android: no notification of the app with a progress is shown; iOS: the app shows no notification (IOS-5). | 0 | apps |
| 183 | `the installed app's {identity} is {text}` | AND-2, IOS-2. | 0 | apps |
| 184 | `the app uses only the platform permissions:` | Column `permission`, by the platform's names (AND-4). | 0 | android |
| 244 | `the progress notification is ongoing and silent` | The progress notification of step 181 is ongoing (the user cannot swipe it away) and silent: it makes no sound or vibration and does not pop up, in a channel without sound (OFF-14). | 0 | android |
| 245 | `the app runs a foreground job of the data-sync kind` | The app runs a foreground service of the type `dataSync` (AND-7). | 0 | android |

### 6.15 Accessibility checks

| # | Pattern | Passes when | S | On |
| --- | --- | --- | --- | --- |
| 185 | `the accessible name of {target} is {text}` | UI-46. | 0 | all |
| 186 | `the accessible value of {target} is {text}` | E.g. the tape's `12:00` (TIME-12). | 0 | all |
| 187 | `{target} is announced as {role}` | — | 0 | all |
| 188 | `{target} offers the accessibility actions {text-list}` | E.g. `Earlier` and `Later`; `Zoom in` and `Zoom out`. | 0 | all |
| 189 | `{target} is not announced` | Hidden from screen readers (UI-46). | 0 | all |
| 190 | `{target} is announced politely when it changes` | A polite status message that does not move the focus (UI-46). | 0 | web, android |
| 246 | `{target} is not announced when it changes` | A change of its text is no live region, status message or announcement: a screen reader reads it only when the user moves to it (UI-46). | 0 | web, android |
| 191 | `the screen reader reads {target-list} in this order` | — | 0 | all |
| 192 | `{target} names the key shortcuts {text}` | WEB-11, UI-46, e.g. `+ -`. | 0 | web |
| 193 | `{target} can be reached with the Tab key` | Pressing Tab from the start of the page reaches it (WEB-11). | 0 | web |

### 6.16 Timing and data volume

A timing step runs the app's own code, not through the screen, on a view that a Given step defines.
A measurement is the real time of the work, without waits for tiles: before timing, the definitions
run the work once cold, recording the tiles it reads, and as often as they need to warm up, so that
the tiles it reads are held unless they are unavailable; the measurement is the median of their
repetitions. The repetitions, warm-up and isolation are the definitions', chosen so that a timing
test gives the same verdict in every run (PERF-1). CI checks only absolute budgets of 20 ms or less
on data in memory, and ratios (PERF-1); every other budget is a manual check.

The works (`{work}`): `the sun position, events and day length at the timed view's centre` (PERF-3);
`the altitude at the timed view's centre` (PERF-4); `the horizon at the timed view's centre`
(PERF-5); `the sun periods at the timed view's centre`, from its horizon (PERF-6);
`the overlay of the timed view`, one time (PERF-7); `a fresh day of the timed view`, the whole
`Sun & shade` day without a kept day to reuse;
`the day of the timed view after a pan by half its width to the east`, with the day before the pan
complete and kept, only the new area's day being timed (SHADE-14, PERF-10);
`a fresh day of the timed view after a pan by half its width to the east`, the same area without a
kept day.

| # | Pattern | Meaning | S | On |
| --- | --- | --- | --- | --- |
| 194 | `the timed view is {n} × {n} pt at map zoom {zoom} centred on {position}, at {datetime}( with {text})` | The view, the instant and the shade resolution (default `Normal`) of the works. | 0 | all |
| 195 | `{work} is measured as {label}` | — | 0 | all |
| 196 | `the measurement {label} is {bound} {n} ms` | — | 0 | all |
| 197 | `the measurement {label} is at most {n} times the measurement {label}` | A ratio (PERF-5, PERF-10). | 0 | all |
| 198 | `the work measured as {label} read {count} different elevation tiles( of zoom {zooms})` | In its cold run (PERF-18). | 0 | all |

### 6.17 Cases

| # | Pattern | Meaning | S | On |
| --- | --- | --- | --- | --- |
| 199 | `the case {text}` | The case of that name in `spec/cases/` or `spec/extra-cases/`. | 0 | all |
| 200 | `the case runs` | The platform's case runner computes it as TEST-4 and `spec/cases/README.md` say. | 0 | all |
| 201 | `the result of the case is as expected` | Every field of its `[expected]` passes (README 2.7, 2.8). | 0 | all |

## 7 Conventions for writers

### 7.1 Requirements

- One or more requirements per rule of sections 1–8 and Appendix A (TEST-2), named and scoped as 2.2
  and 2.4 say; none for the rules of sections 0 and 9.
- The text restates what the rule requires, in its words, with `MUST` or `SHALL`; its examples go
  into scenarios. Split a rule where the text would pass 500 characters, where a part has another
  platform scope, or where parts are tested apart.
- A rule that states only `SHOULD` still needs `MUST` or `SHALL` (2.8). For a `SHOULD` that names a
  means, the requirement states with `MUST` the result that the means serves (PROJ-13), e.g. WEB-8:
  the website MUST meet PERF-2 while horizons and overlays run, running them off the main thread
  being advised. For any other `SHOULD`, it keeps the `SHOULD` and states the check that the spec
  gives it with `MUST`, e.g. PERF-9: it MUST be checked on the reference device (PERF-1).
- A rule that states what holds without an RFC 2119 word (a definition or a platform mapping, such
  as DOM-30, DOM-31, AND-9 or WEB-19) is binding all the same (0.1): its requirement states it with
  `MUST`, e.g. DOM-31: sizes on screen MUST be given in pt.
- Nothing is added that the rule does not say. A gap is recorded (PROJ-6), not filled.

### 7.2 Scenarios

- Each requirement has at least one scenario (TEST-2): a behaviour scenario, a case scenario or a
  manual check. A requirement about a calculation has one case scenario per case that proves it (the
  `rules` field of a `case.toml` names the rules a case proves).
- Each example of a rule is the basis of at least one scenario; one scenario may cover several
  examples of a rule. Most requirements need one to three scenarios; a scenario shows one behaviour
  and rarely needs more than 15 steps.
- Expected values come from the spec: its examples, its reference values (Appendix B) and its
  formats. A writer never computes an expected value with astronomy or terrain of its own; where the
  spec gives no value, the scenario checks a property (a format with `any time`, an order, a
  presence, a bound) or uses a world whose result the spec states (an injected horizon, a plain).
- Tolerances are the rule's or DOM-35's, never wider.
- A detail left to the agent (PROJ-14) is tested only through the rule's bounds. LOC-12's F lies
  from 20 s to 60 s: a position is fresh 19 s after it arrived and old 61 s after. SRCH-5's pause
  lies from 250 ms to 1 s: no request 0.24 s after the last change, one 1 s after. SRCH-16's radius
  lies from 200 m to 500 m: entries 150 m apart merge, entries 600 m apart do not.

### 7.3 Choosing steps

- Address elements by the test ids of UI-49 (`#…`); use a visible text only for a button, option,
  entry or link whose text is unique on the screen.
- Write texts exactly as the spec writes them in backticks, with its characters (`…` U+2026, `–`
  U+2013, `·` U+00B7, `°`, `×`).
- State only what the scenario needs; the defaults (4.1) do the rest. A scenario about the top
  column or the attribution dismisses the first-run hint (step 35), unless it tests the hint.
- The details are collapsed by default: expand them (step 33, `Details` `expanded`, or a tap on
  `#details-toggle`) before checking `#details-…`.
- A step available on some platforms only limits its scenario to them (2.4).

### 7.4 Time

- A σ step and step 94 take 1 s of S, steps 3 and 4 the time they name, every other step none.
  Launching takes σ: the app launches at 0 s, and the next step runs at 1 s.
- To see a state that lasts only while something is pending (`Altitude …`, `Searching…`,
  `Sunshine …`, `Computing sun and shade …`, a region's `Waiting`), hold the answers it waits for
  (step 10) and answer them later (step 13), or check during a held drag (steps 70 to 72).
- Anchor times to requests with `the clock reaches {duration} after {request}` (step 4) where the
  app's own choices (a pause, a queue, the camera's rest) decide when a request is sent.
- Do not advance S by hours or days while a server keeps failing: the app's retries make such an
  advance long (5.4). Set ages with "received … ago" instead (steps 28, 36 and 37).

### 7.5 Missing steps

A writer never invents a step. When a rule cannot be expressed with these steps, the writer writes
the scenarios it can and lists in its delivery each missing step: the proposed pattern, its meaning,
its platforms and the rule that needs it. The steps author extends this file (section 9), and the
writer then completes the scenario. A manual check is no substitute for a missing step.

### 7.6 Easy to get wrong

- **Terrain arrives as whole tiles.** A `no heights` part makes every tile that it touches
  unavailable at every zoom, so the gap that the app sees is wider than the part, and B.6's analytic
  values, which read no tiles, do not hold in scenarios; the cases test them. Scenarios on synthetic
  terrain check results that hold wherever the tile borders lie, such as `Sunshine unknown`.
- **Real terrain only near its sets.** On a point set such as `T-INT`, keep the crosshair at the
  set's centre; for an overlay, use the overlay set (`T-INT-O`, `T-LAU-O`) with a 400 × 850 pt
  window at map zoom 12 centred on its centre (B.11), together with the point set of that centre,
  which the crosshair's horizon needs (`T-INT` and `T-INT-O`). Any other elevation tile fails the
  scenario.
- **The default terrain is a plain at 500 m.** The altitude is `Altitude 500 m`, the horizon about
  −0.04° in every direction (REF-45); the sun periods then depend on astronomy that a writer does
  not compute (7.2).
- **Overlay scenarios cost real time.** The whole `Sun & shade` day is computed before a step ends
  (5.2). Use `Fast`, a night time (SHADE-5) or a small window, unless the rule needs the reference
  view.
- **Overlay pixel checks** need the default white map tiles and points away from the floating
  elements; in the crosshair's box they hold only as UI-23 says.
- **iOS windows.** The iOS simulators of iOS 18 offer, in portrait, 375 × 667, 393 × 852, 402 × 874
  (the default), 440 × 956 and 820 × 1180 pt, each with its own insets, and the same rotated. A
  scenario with another window size leaves out `@ios`, and the requirement gets an iOS scenario with
  one of these sizes or an iOS manual check (2.4).
- **Native dialogs** may write `OK` and `Cancel` in the platform's letter case: a text target there
  ignores case; step 102 does not.
- **Placeholders.** Write `Sunshine <version>`, never a version number.
- **Clock readings.** The clock dialog's steps (93, 96, 116) take a `{clock}`, which may be skipped
  or repeated on the selected date; every other time is a `{time}` that names one instant.
- **Counting computations.** The `Sun & shade` day goes on in the background after each change
  (SHADE-12): a count of step 241 that should be `no` starts its range after that work has ended,
  or after the change that must start none.

## 8 Complete examples

These scenarios pass strict validation in a capability file (2.8).

```markdown
#### Scenario: A double tap zooms in by one level about the tapped point
@android @ios @web
- GIVEN the app is launched showing 46.6863° N, 7.8632° E at map zoom 12
- WHEN the user double-taps the map at 100 pt right of the crosshair
- THEN the map zoom is 13 (±0.01)
- AND the map centre is 46.6863° N, 7.871783° E (±0.0002°)

#### Scenario: The search request carries the normalized text and the rounded crosshair
@android @ios @web
- GIVEN the app is launched showing 46.6863° N, 7.8632° E at map zoom 12
- WHEN the user searches for ` Eiger  `
- THEN a request to `https://photon.komoot.io/api/?q=eiger&lat=46.7&lon=7.9&limit=10` has been sent
- AND exactly 1 request to `photon.komoot.io` has been sent

#### Scenario: Searching… is shown while the request is in progress
@android @ios @web
- GIVEN every search is not answered
- AND the app is launched
- WHEN the user searches for `eiger`
- THEN `#search-notice` shows `Searching…`
- WHEN the held requests to `photon.komoot.io` are answered
- THEN `#search-notice` is not shown
- AND `#search-none-found` shows `No places found`

#### Scenario: A second search request waits until 1 s after the first
@web
- GIVEN the app is launched
- AND the user taps `#coordinates-label`
- WHEN the user types `eig`
- AND the clock reaches 0.1 s after the first request for the search `eig`
- AND the user types `e`
- AND 2 s pass
- THEN the first request for the search `eige` was sent at least 1 s after the first request for the search `eig`
- AND exactly 2 search requests have been sent

#### Scenario: An elevation tile that sends nothing fails after 20 s
@android @ios @web
- GIVEN every elevation tile is not answered
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the clock reaches 18.9 s after the first request for the elevation tile `12/2137/1445`
- THEN `#details-altitude` shows `Altitude …`
- WHEN 2.2 s pass
- THEN `#details-altitude` shows `Altitude unknown`

#### Scenario: A position stays fresh for at least 20 s and at most 60 s
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched
- WHEN the user taps `#location-button`
- AND the device reports the position 46.6863° N, 7.8632° E
- THEN the location button is ready
- AND the position dot is fresh at 46.6863° N, 7.8632° E
- WHEN 19 s pass
- THEN the position dot is fresh at 46.6863° N, 7.8632° E
- WHEN 42 s pass
- THEN the position dot is old at 46.6863° N, 7.8632° E
- AND the location button is idle

#### Scenario: A shade cell over a white map pixel at 60 % opacity
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the overlay shows shade around the crosshair
- AND the pixel at (8, 8) pt from the crosshair is #89A2C0 (±2 per channel)

#### Scenario: The headline gives each time with its own offset on a clock-change day
@android @ios @web
- GIVEN the device's time zone is `America/New_York`
- AND the current time is 2025-03-09 12:00
- AND the horizon at Interlaken is complete at 0° in every direction
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sunshine-headline` shows `Sunshine 00:56 UTC-5–13:23` with each time ±1 min

#### Scenario: Missing terrain makes the day's sun periods unknown
@android @ios @web
- GIVEN the terrain around Interlaken is:
  | part       | from  | to    | azimuths   | height |
  | ground     |       |       |            | 500 m  |
  | no heights | 20 km | 25 km | 0°–359.75° |        |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sunshine-headline` shows `Sunshine unknown`

#### Scenario: Interlaken has two sun periods on 21 December
@android @ios @web
- GIVEN the case `ref-60`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The altitude at a four-tile corner is ready in under 0.1 ms with its tiles held
@android @ios @web
- GIVEN the terrain is the pinned tile set `T-ELE`
- AND the timed view is 400 × 850 pt at map zoom 12 centred on 46.55886° N, 7.91016° E, at 2025-12-21 12:00
- WHEN the altitude at the timed view's centre is measured as `corner`
- THEN the measurement `corner` is less than 0.1 ms
- AND the work measured as `corner` read at most 4 different elevation tiles of zoom 12

#### Scenario: Manual check: the overlay of one time within 500 ms at Normal
@android
- GIVEN the reference phone of PERF-1, the `Timings` debug switch on, the tiles of Lauterbrunnen held
- WHEN the user selects `Sun & shade` at map zoom 12 over Lauterbrunnen, then changes the time three times
- THEN the median of the three `Grid` timings plus their `image` timings is at most 500 ms
```

## 9 Changelog

A new version adds or changes steps only as this table records. Step numbers may change between
versions; scenarios never refer to them, only to the patterns.

| Version | Date | Change |
| --- | --- | --- |
| 1.0 | 2026-12-10 | First version, for web generation 2: the scenario format, the simulated world and time, and 201 steps. |
| 1.1 | 2026-12-10 | The steps that the writers and the checkers missed (7.5): steps 202 to 250, in the tables of their subjects; the type `{clock}`, now taken by steps 93, 96 and 116, and the enumeration `{computation}`; steps 69, 86 and 140 on every platform and step 182 on the apps; step 105 with a tolerance; new points beside the time tape's needle (3.5); step 130 with UI-10's exception; the double-tap example of section 8 with the restore of MAP-5; settled: an empty field's visible text and the joining of inline links (3.4), step 64's sub-point drags, the address comparison of step 111, the armed end of step 61, step 79's scrolling, `an adjustable control` on the web, the value and tolerance cells of step 103 and the 24-hour clock of step 116; what the definitions need (4.6, items 7 to 14); the radius of a stated horizon (4.3) and what a stored tile holds (step 37). Checked: step 230 lets smoothed stripe edges pass unless a tolerance asks for crisp stripes; step 233 reads the icons' exposed symbols, whether drawn from the font or from vector images. |
| 1.2 | 2026-12-11 | The product owner's fixes of the conflicts of approved scenarios with the spec (PROJ-2), change `fix-conflicting-scenarios`: step 75 is as many drags as needed, each within the visible strip and without a fling, instead of one drag, which could not reach a time more than the strip's width away; step 136's foreground is the colour in which the text and icons are drawn, read from the blends that antialiasing makes, instead of the colour of most of the other pixels, which is often a pale fringe of the text. No step is added or removed. |
