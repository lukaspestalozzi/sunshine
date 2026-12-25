# Sunshine step vocabulary

Version 1.9, for draft 0.16 of `spec/SPEC.md`.

The one fixed vocabulary of the Gherkin steps that the scenarios in `openspec/specs/` use (QA-1),
and the format in which those scenarios are written. Android, iOS and the website each implement, as
a step definition, every step that section 6 marks for them; a scenario uses no other step. This
file is an approved input of every generation, like the cases (QA-1, GEN-11), and it is
trust-critical (QA-8). Its version and changes are in section 9.

Where this file and `spec/SPEC.md` disagree, the spec applies (GEN-1).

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
10. [Test ids and readable states](#10-test-ids-and-readable-states)

## 1 Terms

| Term | Meaning |
| --- | --- |
| S | The simulated clock: the device's clock as the app sees it (section 5). |
| σ | The settle second: 1 s of S that some steps add after their action (5.3). |
| Idle | The app has nothing left that it can do without S moving or a server answering (5.2). |
| Elapsed time | S minus the scenario's start; `3 s` means 3 s after the start (5.1). |
| Writer | An agent that writes requirements and scenarios from the spec (QA-1). |
| Definitions | A platform's step definitions and the harness code they use. |
| Generator | What produces the runnable copies of the scenarios (QA-1, QA-8). |
| Steps author | Who adds a step to this file: the product owner between generations, the run's own agent inside one (7.5). |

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
  `### Requirement: TERR-5 Incomplete horizon` or `### Requirement: REG-1 Kept tiles`.
- **A long rule** becomes several requirements: the first is named as above, each further one
  `<ID> <Title> – <aspect>` (space, en dash U+2013, space), e.g.
  `### Requirement: STATE-2 Offline notice – slowed notice of the website`. Requirement names are
  unique within a file (strict validation fails on a duplicate).
- **Text.** The rule, or its part, in the spec's words, as plain lines directly below the heading
  (no bold labels, no lists, no headings). It MUST contain `SHALL` or `MUST` in capitals (`MUST NOT`
  counts; `SHOULD` and a lowercase `shall` do not). It is at most 500 characters, counted as
  OpenSpec 2.3.0 counts them: its lines, each trimmed, blank lines left out, joined by one line
  break each, so each line break counts as one character; `°`, `…` and `–` count one each. A text
  that would be longer is split (7.1).
- **Scope.** A requirement keeps the platform scope of its rule (2.4). A part of a rule with another
  scope (an "(apps)" or `Web:` sentence, a sentence or a parenthesis about one platform) becomes its
  own requirement, whose text starts with `Apps:`, `Web:`, `Android:` or `iOS:`.

### 2.3 Scenarios

- **Heading.** `#### Scenario: <Name>`. The name says what the scenario shows, in sentence case,
  without a final period. Names are unique within a capability file: a scenario is identified by
  its capability and its name, and the test report, the checks and a run of one scenario (DX-2)
  name it so. Only a manual check (2.6) starts with `Manual check:`, and only a journey with
  `Journey:`.
- **Journeys.** A scenario whose name starts with `Journey: ` is a journey (QA-1): one run of the
  apps through several features in succession, with as few launches as it can. It has the format of
  every other scenario, with several actions and checks. It is tagged `@android @ios` or one of the
  two, never `@web`, since the browser runs every scenario of the website. It stands under the rule
  that it mainly proves, in a requirement without the website in its scope: an existing one, or one
  of its own named `<ID> <Title> – journey` whose text starts with `Apps:`, `Android:` or `iOS:`
  (2.2). It is no case scenario and uses no step of 6.16.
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

A scenario's tags follow its requirement's platform scope (QA-1, SPEC 0.2):

| Requirement | Tags |
| --- | --- |
| A rule of sections 1 to 5 without a platform mark | `@android @ios @web` |
| A rule, a sentence or a table row marked "(apps)"; a rule of 3.8 (REG) | `@android @ios` |
| A rule marked "(web)"; a sentence that starts with `Web:` or a parenthesis `(web: …)`; a rule of 6.3 (SITE); a rule or a sentence about the website alone (BUDGET-7) | `@web` |
| A rule of 6.1 (ANDROID); a sentence or a parenthesis that names Android alone | `@android` |
| A rule of 6.2 (APPLE); a sentence or a parenthesis that names iOS alone | `@ios` |
| A rule with parts of different scopes | split, one requirement per scope (2.2) |

Everything else runs on all three platforms. A `Web:` part says what the website does instead of
the apps (SPEC 0.2): what it replaces is then `@android @ios`. Where a rule of section 6 differs
from a rule of sections 1 to 5, the platform's rule applies on its platform (GEN-1): the scenario
of the general rule's part that differs leaves that platform's tag out, and the platform's rule has
its own requirement and scenario. SITE-2 does so for the offline regions, SITE-5 for the approximate
notice and the `Settings` action of POS-2, and APPLE-2 for the location settings of POS-2.

A scenario otherwise carries fewer tags than its requirement's scope in two cases only:

- It uses a step that section 6 marks as unavailable on a platform. The requirement then still needs,
  for each platform of its scope, at least one scenario or manual check tagged with that platform.
- The model of the iPhone cannot show what it checks (4.9), and it is no journey: it leaves out `@ios`. Its
  requirement may then have only a journey on iOS, or nothing. `docs/ios-not-checked.md` lists these
  scenarios and requirements; whoever adds one adds it there.

A scenario never carries a tag outside its requirement's scope.

### 2.5 Case scenarios

A requirement about a calculation names the cases that prove it (QA-4), with one case scenario per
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
`platforms`). On each platform the case runs once, in the platform's case runner: the test report
(QA-3) lists the case among the cases and each case scenario that names it among the scenarios, with
the same result.

### 2.6 Manual checks

A scenario whose name starts with `Manual check:` is a manual check (QA-7), which the product
owner runs on a device. It has the same format: the tag line (the platforms on whose devices it is
run), then `GIVEN`, `WHEN` and `THEN` steps. Its steps use the patterns of section 6 where one fits,
and are otherwise plain English that a person can follow, with the expected result and its tolerance
in a `THEN` step. The generator makes no runnable copy of it; `docs/manual-checks.md` lists it with
its requirement; its name is unique like any other. Manual checks are only for what an automated
test cannot check: the device budgets of section 4 (BUDGET-2), what a person must judge on a real
device, and what a platform's harness cannot observe (4.4, step 216). They never stand in for a
missing step (7.5).

### 2.7 What the generator does

For each capability file it writes one Gherkin feature file and, for each scenario that is not a
manual check, in the order of the file:

- the tag line, with the tags it adds: `@<ID>` of the requirement (e.g. `@TERR-5`), `@case` for a
  case scenario, `@timing` for a scenario that uses a step of 6.16, `@journey` for a journey, and
  the device tags below;
- `Scenario: <Name>`, exactly as written;
- each step, with its keyword written `Given`, `When`, `Then` or `And` and its text exactly as
  written, followed by its data table lines without their indentation.

Some steps name a device that must be chosen before the scenario starts. For a scenario that uses
one, the generator adds a device tag, from which the platform's runner picks the device, the system
image, the simulator or the browser before the first step. Where the platform cannot set at the
step what the step names, the step only checks that the device is the one named.

| Step | Device tag |
| --- | --- |
| 211, `the device runs Android {n}` | `@android-<n>`, e.g. `@android-10` |
| 212, `the device has no Google Play services` | `@no-play-services` |
| 216, `the browser is {text}` | `@browser-<engine>` in lower case, e.g. `@browser-webkit` |
| 44, `the window is {n} × {n} pt`, where it stands before the first launch | `@window-<w>x<h>`, e.g. `@window-820x1180` |
| A step that needs the Android emulator (4.8) | `@emulator` |

A runner ignores a device tag that means nothing on its platform.

It MAY group a requirement's scenarios under `Rule: <requirement name>`. Each platform runs the
scenarios tagged with its platform; the `@timing` scenarios run in their own serial job (BUDGET-2,
DX-4). The scenario check (QA-1) compares these copies with the specs, and also fails on a step that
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

A generation that pins another version of OpenSpec repeats this experiment before it writes
scenarios, and reports what differs (GEN-16).

## 3 Notation of steps and parameters

### 3.1 Patterns

Section 6 writes each step as a pattern, which the whole step text must match:

- `{type}` is a parameter of a type of 3.2 or an enumeration of 3.3;
- `a/b` is one of the alternative words, e.g. `is/are`, `on/off` (single words only);
- `( … )` is an optional part, e.g. `( with the header {text})`; patterns hold no literal
  parentheses (tolerances and points are parameters);
- a final `:` means that a data table follows (2.3).

Any step can be written with any keyword; section 6 groups them by the keyword that usually fits. No
step text matches two patterns. Which alternative is written, and whether an optional part is
there, belongs to the step's meaning: a definition receives both, as it receives the parameters.

### 3.2 Parameter types

| Type | Written as | Examples |
| --- | --- | --- |
| `{text}` | Any characters in backticks, used exactly, spaces included. Text the app shows is compared code point by code point (SPEC 0.2: text in backticks is shown exactly as written). The placeholders `<version>`, `<application id>`, `<bundle id>` and `<origin>` stand for the implementation's version (CFG-3), its application id or bundle identifier (ANDROID-1, APPLE-1, NETW-2) and, on the web, the origin from which the tests serve the website. | `` `Sunshine …` ``, `` `Sunshine <version>` `` |
| `{target}` | In backticks: `#` and a test id of section 10 with each `<n>` replaced by its number, for the element that carries the id; or a visible text (3.4), for the innermost element on the screen whose whole visible text it is, which must be unique. In a dialog that the platform supplies, a text target ignores letter case (SPEC 0.2). | `` `#now-button` ``, `` `#search-result-2-title` ``, `` `Got it` `` |
| `{position}` | `<lat>° N/S, <lon>° E/W` in decimal degrees; or a place of 3.7 by its name (`Interlaken`, `Eiger`, `Viganella church`); or `the Alps overview` (VIEW-9, 3.7). | `46.6863° N, 7.8632° E`, `Lauterbrunnen` |
| `{n}` | A decimal number with a dot; negative with `-` or `−`. Where a step says whole, an integer. | `12`, `0.25`, `-1.0` |
| `{zoom}` | A map zoom of EARTH-4, written as `{n}`. | `12.4` |
| `{distance}`, `{height}` | `{n}`, a space, and `m` or `km`. | `5.1 km`, `500 m` |
| `{angle}` | `{n}` and `°`, without a space. | `30°`, `-1.0°` |
| `{duration}` | `{n}`, a space, and `ms`, `s`, `min`, `h`, `day` or `days`. | `300 ms`, `1 day`, `31 days` |
| `{date}` | `YYYY-MM-DD`. | `2025-12-21` |
| `{time}` | `HH:MM` or `HH:MM:SS` (24-hour), optionally followed by a space and the UTC offset as INFO-4 writes it, a negative one with `-` (SPEC 0.2). A wall-clock time of the app's zone (CLOCK-1: the device's zone when the app started or last returned to the front; before the first launch, the zone it will start in), on the selected date unless the step gives a date. Without an offset the time must occur exactly once on that date; with one it names the instant at which the clock shows it at that offset. | `08:05`, `02:30 UTC+2`, `00:56 UTC-5` |
| `{clock}` | `HH:MM` (24-hour): a reading of the clock dialog, the wall-clock time as it is set there, on the selected date. It need not occur exactly once that day: the app resolves a time that the zone skips or repeats as CLOCK-2 says. | `02:30` |
| `{datetime}` | `{date} {time}`. | `2025-03-09 12:00` |
| `{instant}` | An instant of S: `{n} s` (elapsed time, 5.1); a `{datetime}`; or `{duration} after {request}` (3.6). | `3 s`, `2025-12-21 15:00`, 0.1 s after the first request for the search `eig` |
| `{zone}` | An IANA time zone id in backticks. | `` `America/New_York` `` |
| `{server}` | A server of SRC-1 in backticks: `tile.opentopomap.org`, `tiles.mapterhorn.com` or `photon.komoot.io`. | `` `tiles.mapterhorn.com` `` |
| `{key}` | A tile key `z/x/y`, as the requests of SRC-1 name a tile, in backticks. | `` `12/2137/1445` `` |
| `{zooms}` | A zoom, `a and b`, or `a to b` (both included). | `12`, `13 and 14`, `10 to 14` |
| `{sets}` | One or more tile sets of `spec/testdata/SETS.md` in backticks, joined by `and`. | `` `T-INT` and `T-INT-O` `` |
| `{colour}` | `#RRGGBB`. | `#89A2C0` |
| `{tolerance}` | `(±{n} {unit})` in the unit of the value (`pt`, `m`, `ms`, `s`, `min`); `(±{n}°)` for an angle or a position, without a space; `(±{n})` for a value without a unit, such as a map zoom; `(±{n} %)` relative to the expected value; `(±{n} per channel)` for a colour. A step's default applies when none is written (3.8). | `(±0.0001°)`, `(±0.01)`, `(±10 %)`, `(±2 per channel)` |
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
| `{state}` | `sun`; `shade`; `night`; `unknown`; `not computed` (INFO-6, 10.3) |
| `{access}` | `not decided`; `precise`; `approximate`; `precise for this session only` (iOS); `refused` (the platform would ask again; not on iOS); `refused for good` |
| `{answer}` | `allows precise access`; `allows approximate access`; `allows access once` (iOS); `refuses` (the platform will ask again; not on iOS); `refuses for good`; `closes the prompt without deciding` (web) |
| `{accuracy}` | `with an accuracy of {distance}` |
| `{setting}` | `reduce-motion setting`; `screen reader` (apps: where the platform can tell); `dark mode`; `12-hour clock` |
| `{insets}` | `T {n} pt`, `B {n} pt`, `L {n} pt`, `R {n} pt`, any of them joined by `and` (the others are 0) |
| `{defect}` | `an unreadable body` (a search answer that is no JSON, a tile that is no image); `an undecodable file` (no WebP); `an image of {n} × {n} px`; `a pixel of {height}` (the terrain's tile with its top-left pixel at that height) |
| `{stored}` | `the saved places`; `some browsed tiles` |
| `{settings-page}` | `the app's page`; `the location settings` |
| `{text-tolerance}` | `with each time ±{n} min`; `with each number ±{n}`; `with each number ±{n} % of its value` |
| `{identity}` | `application id`; `bundle identifier`; `name` |
| `{bound}` | `at most`; `less than` |
| `{role}` | `a button`; `a switch`; `a slider`; `an adjustable control` (INFO-5 makes the time tape one; on the web the ARIA role `slider`); `a link`; `a heading`; `a text field`; `a group of single choices` |
| `{work}` | the works of 6.16 |
| `{computation}` | `Sun & shade computation`; `Sun & shade computations`: the computation of the cells of one step of a `Sun & shade` day (OVL-6, OVL-7), the selected time's included; a step resumed after an interruption starts again. `horizon computation`; `horizon computations`: the computation of the crosshair's horizon (INFO-2); the horizons of the agreement check (CFG-4) and of overlay cells do not count. |
| `{kept}` | `the saved places`; `the stored tiles`; `the offline regions`; `the settings` (the data of PRIVACY-3) |
| `{region-state}` | `complete, downloaded {duration} ago`; `incomplete at {n} %` (a whole number from 0 to 99) |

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
`Search places or coordinates` (FIND-1).

### 3.5 Points on the screen

| `{point}` | The point |
| --- | --- |
| `the crosshair` | The map's centre (VIEW-7). |
| `{n} pt right of the crosshair`; `{n} pt left of the crosshair`; `{n} pt above the crosshair`; `{n} pt below the crosshair` | Offset from the map's centre. |
| `({n}, {n}) pt from the crosshair` | Offset x to the right, y downwards. |
| `the map position {position}` | Where the map draws that position now. |
| `the time tape at {time}` | On the strip, the middle of the step that holds that time of the selected day. |
| `{n} pt left of the time tape's needle`; `{n} pt right of the time tape's needle` | At the height of the strip's middle, that far from the needle, wherever the selected day's steps are (INFO-5). |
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

### 3.7 Named positions

A `{position}` may be one of these names, written as here, without backticks. Each stands for
exactly these coordinates.

| Name | Latitude | Longitude | What it is |
| --- | --- | --- | --- |
| the Alps overview | 46.8182° N | 8.2275° E | The `Alps overview` of VIEW-9, which the app shows at map zoom 10. |
| Interlaken | 46.6863° N | 7.8632° E | A place of BUDGET-1; the centre of `T-INT` and of `T-INT-O`. |
| Lauterbrunnen | 46.5935° N | 7.9091° E | A place of BUDGET-1; the centre of `T-LAU` and of `T-LAU-O`. |
| Grindelwald | 46.6242° N | 8.0414° E | The centre of `T-GRI`. |
| Mürren | 46.5590° N | 7.8920° E | The centre of `T-MUE`. |
| Kleine Scheidegg | 46.5853° N | 7.9610° E | The centre of `T-KS`. |
| Viganella church | 46.0519° N | 8.1939° E | The centre of `T-VIG`. |
| Bristen | 46.7694° N | 8.6918° E | The centre of `T-BRI`. |
| Vicosoprano | 46.3507° N | 9.6216° E | The centre of `T-VIC`. |
| Rattenberg | 47.4399° N | 11.8941° E | The centre of `T-RAT`. |
| Rjukan | 59.8787° N | 8.5942° E | The centre of `T-RJU`. |
| Eiger | 46.57763° N | 8.00547° E | The summit's point in OpenStreetMap, 16 km from Interlaken (case `ref-80`); a search result in examples. |

The tile sets are those of `spec/testdata/SETS.md`; `T-ELE` has no centre, and its scenarios write
coordinates. Any other place is written as coordinates. A step that takes a map zoom with the
position names the zoom itself, also for the Alps overview. A place says nothing about the time
zone: every time is in the device's zone (CLOCK-1), `Europe/Zurich` unless step 2 sets another.

### 3.8 Comparing values

- **Text** is compared exactly, code point by code point (3.2), unless the step takes a
  `{text-tolerance}`.
- **A number, an angle, a time, a size or a colour channel** passes when the value that the app
  shows, draws or exposes differs from the expected one by no more than the tolerance, both ends
  included. Azimuths are compared around the circle (359.9° and 0.1° are 0.2° apart), and times as
  instants.
- **The tolerance** is the one written in the step, which is the rule's (7.2). Where the step has
  none, the default that section 6 gives the step applies. The defaults are this file's own and
  allow only for how a harness measures: ±0.0001° for the map centre and for a position on the map,
  ±0.01 for the map zoom, ±0.5 pt for a size, a distance or an edge on the screen, ±8 per channel
  for a colour that is drawn through blending or antialiasing, ±1° for the sun line's azimuth and
  ±10 % for the accuracy circle's radius. A default never stands for the tolerance of a rule.
- **A count** (`{count}`) and a bound (`at least`, `at most`, `less than`) are compared exactly.
- **A calculation** is proved by its cases, each within the case's tolerance and no other (QA-4,
  2.5). A scenario checks what the app shows of it.

## 4 The simulated world

Tests make no request to a live server (QA-6). Each scenario starts a new world, described below,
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
| Terrain | A plain at 500 m everywhere within the latitude limit (EARTH-2). |
| Search | Every search is answered at once with HTTP 200, no places (an empty GeoJSON `FeatureCollection`) and `Cache-Control: max-age=3600`. |
| Every answer | Also carries `Access-Control-Allow-Origin: *` and its content type. |
| Horizon | Computed by the app from the terrain. |
| Location | Switched on; the app's location access not decided; no last known position; no position reported; no heading reported (step 203). |
| Storage | A fresh install: no stored setting (each default of CFG-1), details collapsed, first-run hint not dismissed, no last view, no saved place or answer, no stored tile, no region; storage available and not low, with enough free space. |
| Window | 400 × 850 pt, portrait (BUDGET-1). Web: a 400 × 850 px viewport without insets. Android: a 400 × 850 dp window that fills the screen, with the insets of the system bars of the device that the Android definitions use (4.8). iOS: the simulator that the iOS definitions use by default, with its insets (step 44, 7.6). |
| Device settings | Text size 100 % (LOOK-5); no reduce motion, no screen reader, no dark mode; language English (United States), 24-hour clock; the screen on; the app, once launched, in the foreground. |
| Input | Touch; on the web a touch screen is emulated. Step 47 switches to a mouse and keyboard. |
| Device and browser | The display's own density (web: 1 pixel per pt; step 210). Android: the newest Android version that the Android definitions use, with Google Play services (steps 211, 212). iOS: the iOS version that the iOS definitions pin, 26 or newer (APPLE-1). Web: the Chromium build that the web definitions pin (step 216). |
| App | Not running and never started: a scenario launches it (6.6). |

### 4.2 Servers

The simulation replaces the three servers of SRC-1 (NETW-1), not the app's network code: the app's
own requests, limits, timeouts, retries and caches run as in use; only the answers come from the
simulation.

- **Answers.** A server answers each request by the rules of 6.2 that apply to it, else by the
  defaults of 4.1. A request is answered at the instant of S at which it is sent unless a rule
  delays or holds it; an answer arrives whole, headers and body together. Answers that are due at
  the same instant arrive in the order in which their requests were sent (5.4).
- **A 404 is an answer.** For a tile it means "not published"; for an elevation tile of zoom 12 or
  coarser it means open sea, 0 m (TERR-2). Every other error status is a failure (NETW-6).
- **Conditional requests.** A tile's validators are the `ETag` and `Last-Modified` headers that
  rules add to it. A request whose `If-None-Match` equals the tile's ETag, or whose
  `If-Modified-Since` is not before its Last-Modified, is answered `304 Not Modified` with the
  rules' headers; any other request with 200. Step 19 changes a tile and its validators.
- **Offline.** While the device is offline, every request that the app starts fails at once with a
  network error and reaches no server.
- **Request log.** The simulation records every request that the app sends (5.4): the instant of S,
  the server, the address as sent (percent-encoding included), the method, the headers, how it
  ended (answer, failure, cancellation, `offline`) and when. Requests sent at the same instant keep
  the order in which the app sent them. On the web it also records which headers the page itself
  set (step 173) and the page's requests to its own origin (step 243). A request that the browser's
  HTTP cache answers (step 207) reaches no server and is not in the log.
- **Other hosts.** The app's own files (web: its origin) are served by the harness. A request to any
  other host is refused and fails the scenario (4.7). Opening a link is no request of the app: the
  harness records the address and does not load it (step 111).

### 4.3 Terrain

Terrain reaches the app only as elevation tiles (QA-6), Terrarium-encoded (TERR-1), at every zoom
the app asks for.

- **Synthetic terrain** (steps 20 and 21) gives a height for every position. A tile is drawn from
  it: each pixel holds the height at the pixel's centre (TERR-1), rounded to the nearest 1/256 m,
  encoded as a lossless 512 × 512 px WebP without alpha. A tile whose square, edges included,
  touches a position without a height (a `no heights` part) is unavailable as a whole: it is
  answered with HTTP 500, never with 404, which would stand for a height (TERR-2). So a gap always
  grows to whole tiles, at every zoom (7.6).
- **Real terrain** (step 22) is the pinned tile sets of `spec/testdata/SETS.md`: the simulation
  answers exactly the rows of `spec/testdata/manifest.csv` whose `sets` column names one of the
  scenario's sets, a row with status 200 with its file `spec/testdata/mapterhorn/<z>/<x>/<y>.webp`
  unchanged, a row with status 404 with HTTP 404. A request for any other elevation tile fails the
  scenario. Real terrain is never read from the network.
- **Horizon profiles** (steps 23 and 24). Where a scenario states the horizon of a location, the app
  uses that profile, on TERR-4's grid of 1440 azimuths and taken between grid azimuths as TERR-4
  and TERR-5 say, as the horizon of the crosshair wherever the crosshair is within 0.00015° of that
  location in latitude and in longitude: wider than the ±0.0001° within which this file takes the
  map centre to be at a position (steps 64 and 141), and narrower than any move with which a
  scenario leaves the location (100 pt at map zoom 17 is about 0.0005°). Where two stated locations
  are both that near, the nearer one applies; writers keep stated locations at least 0.0003° apart.
  It reads no terrain for that horizon; the altitude still comes from the terrain. Overlay cells
  always use the terrain. A stated horizon changes nothing at night: while the sun's upper edge is
  at or below 0°, every point is in shade whatever its horizon (SKY-4, LIGHT-1).

### 4.4 Location and permissions

The simulated device delivers positions only when a step reports one (step 27), at that instant of
S, with the accuracy the step gives. A position reaches the app only while the app receives position
updates (POS-5); otherwise it only becomes the device's last known position. Location access and
the location switch are as the scenario states; the definitions make the platform behave
accordingly: its permission dialog with the choices that it offers, a remembered refusal, an access
changed in the system settings (POS-2, POS-4), and on the web the browser's geolocation with its
errors (SITE-5).

- **Apps.** The dialog is the platform's own. Where the definitions run without the platform
  (Android on the JVM, 4.8), they model it: the dialog is open from the app's request until a step
  answers it, and it offers what the platform would offer for that request.
- **Web.** A harness can neither show nor read a browser's permission prompt. The web definitions
  stand in for the browser at `navigator.geolocation` and `navigator.permissions`: the prompt
  counts as open (step 31) from the page's first request for a position while access is not
  decided, until step 29 answers it. The answer reaches the page as the browser would give it, as
  positions or as the error `PERMISSION_DENIED`, and the permission state that the page can query
  follows it. No scenario checks that a real browser shows its prompt.

### 4.5 Storage

The app's storage starts as a fresh install. Steps 33 to 43, 207, 257 and 258 put data into it
before a launch, or change its conditions (low, full, refused, failing). The definitions write and
read the app's own storage format, through the app's own code where a step says so; on the web, the
browser's storage for the site. What a backup of the device would hold of the app (step 259) is
read from the platform, not from the app.

### 4.6 What the definitions need from the app

Each implementation gives its definitions test-only access to these, and to nothing that changes its
behaviour:

1. **S.** Every wait, age, window and timeout of the app reads S (5.1), in every thread and worker.
   Every timer whose effect a scenario can observe is the app's own and runs on S; a timer inside
   a library, such as an HTTP client's timeout, never fires before the app's own (5.1).
2. **Idle.** Whether the app is idle (5.2).
3. **The camera.** Its centre, zoom, bearing and tilt (steps 141 to 143).
4. **The readable states of 10.3**, under their test ids.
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
10. **Regions**: a way to store an offline region before a launch as the app's own code adds and
    downloads it (step 257), and each region's status line while its list is not on the screen
    (step 260).
11. **Computations**: each computation of 3.3's `{computation}` that the app starts and each one
    that ends, with its instant of S and, for a `Sun & shade` step, its day (visible area, date,
    resolution) and step (steps 241, 242).
12. **Storage**: a storage seam that records each read of a kept tile with its instant of S
    (step 248), and that lets the process end, or the device lose power, during a write (steps 61
    and 219).
13. **Icons**: for each icon on the app's own surfaces, its symbol set and its symbol's name
    (step 233).
14. **The browser's HTTP cache** (web): a harness cannot fill a browser's own cache, so the web
    definitions keep a cache of their own below the website's requests, in its place. It answers a
    request as the browser's cache does (RFC 9111), by the answers' caching headers and by the
    cache mode with which the website made the request, and keeps its answers across the
    scenario's page loads; it can be filled before a launch (step 207). An answer that it gives
    reaches no server (4.2). A request that the website makes in a way that bypasses the cache
    (NETW-5) is never answered from it.
15. **The UI toolkit's clock**: where the platform's UI toolkit runs its gesture timeouts, motions
    and notice durations on a clock of its own, a way to advance that clock together with S (5.1).
16. **The user's close** (iOS): a way to discard the scene restoration data, which iOS discards
    when the user closes the app in the app switcher. The test tooling cannot swipe an app away, so
    the iOS definitions end the app and discard that data to act as the user's close (step 54), and
    end it and keep that data to act as the system's ending (steps 58 and 59).
17. **The download in the background** (iOS): a way to end the continued-processing task of a
    region download as the platform ends it (step 255).

Each exists only in test builds or behind a test-only switch, and is never shown to the user. The
definitions read what the platform itself shows about the app (its permissions and their dialogs,
its notifications and their channels, its foreground jobs, its system bars, the installed app's
files, what a backup would hold of it) from the platform, not through the app. Section 4.8 says
what the Android definitions do where they run without the platform.

### 4.7 Checks of every scenario

Besides its own steps, every scenario fails when:

- the app sends a request to a host other than the three servers and, on the web, its own origin
  (NETW-1, QA-6);
- on real terrain, the app requests an elevation tile outside the scenario's sets (4.3);
- the app ends unexpectedly, or an action finds no target;
- a step does not end within the real-time limit of the definitions (5.5).

### 4.8 Android: the JVM and the emulator

Android scenarios run on the JVM locally, for example with Robolectric, and on an emulator in CI
(GEN-19). On the emulator the definitions drive and read the platform itself. On the JVM there is
no platform: the definitions model what it would do, and the Android definitions document each
model beside the step that uses it.

- **Steps that need the emulator.** Where the platform's own behaviour is what a step observes, a
  model would only test itself. These steps run on the emulator only: 30, 181, 182, 244 and 245
  (what the platform shows of the app's notification and of its foreground job); 60 and 219 (a
  device restart); 183, 184 and 263 (the installed app); 211, 212 and 213 (the system image and
  its rules); 252 and 253 (the platform's windows); and 259 (the device's backup). The Android
  definitions say so for each of them, and name any further step that needs the emulator (GEN-19).
  The generator tags a scenario that uses such a step `@emulator` (2.7): the JVM run leaves it out.
- **What the JVM definitions model.** On the JVM these are models, not observations: the location
  permission dialog, its choices and a remembered refusal (steps 29, 31 and 256); the location
  switch and the positions of the platform's location service (steps 25 to 28); whether the
  default network has validated internet access (steps 5 to 7); the system bars with their insets,
  a rotation and a change of the window (steps 44 and 45); the end of the process with or without
  saved state, the recent apps and a force stop (steps 54, 58, 59, 61 and 254); the job
  scheduler's resuming of background work and its low-storage condition (step 38); the clearing of
  the cache (step 43); the system settings and the external browser that the app opens (steps 111
  and 113); and the screen turning off (step 57). Each model follows the platform's documented
  behaviour for the Android version in use.
- **How the emulator runs a scenario.** The definitions run in a driver: an instrumentation in an
  APK and a process of its own, never in the app's process. An instrumentation in the app's
  process keeps that process alive at a foreground priority, so the platform would never end it,
  freeze it or take back a one-time permission, and a force stop or a restart would end the test
  itself. The driver holds the simulated world, S and the scenario. The app under test is the
  delivered app with an agent added and nothing else changed (its code, manifest and library
  versions); wherever the platform starts its process (a launch, a job, the boot, an update), the
  app's platform reaches the world through the agent. So the platform itself ends, restarts and
  updates the app and takes back its permissions (steps 26, 29, 54, 59, 60, 209 and 254), and
  the definitions observe what follows. Cached processes are frozen and ended as on a device.
  Where the emulator cannot be the world, models remain, each documented beside its step. The
  main ones:
  - The app's own view of the network (steps 5 to 7) is the simulated world's, and its requests
    go to the simulated servers. The device's network follows for the platform's own services:
    connected while the world is online, airplane mode while it is offline or without internet.
    It counts as validated without a probe, and no packet leaves the device, so no app reaches a
    server (QA-6).
  - The platform's job scheduler judges the network itself. The time of a job is S, and the
    driver judges the storage by the world (step 38): when both hold, it asks the scheduler to
    run the job.
  - The refusal of a foreground job (step 213) is made in the app's process, with the exception
    that the platform throws.
  - What the app opens outside itself (steps 111 to 113) is recorded and not started.
  - Where a step ends the process at an instant that the platform would not choose (steps 58, 61
    and 219), the process is killed from within, without telling the app.
  - Step 60 restarts the device through the platform's own shutdown. Step 219 restarts it without
    one after the write that it cuts, whose lost bytes the simulated storage takes away. The world
    and S are kept outside the device and go on after the boot.
- **Which run counts.** The emulator runs the journeys (2.3), the timing scenarios (6.16) and the
  cases, in a pull request and on `main` alike (DX-4). Its results count for the journeys and the
  timing scenarios (QA-3); the JVM run gives the result of every other scenario. So only a journey
  or a timing scenario uses a step that needs the emulator. The JVM also runs each journey without
  such a step, so that it can be run without a device; the report check fails when the two runs
  of a journey differ. A scenario whose result rests on a model passes on the JVM only as far as
  the model is right: the journeys cross the modelled parts of the platform on the emulator.

### 4.9 iOS: the model and the simulator

iOS scenarios run on a model of the device, on Linux, and on the simulator, on GitHub's macOS
runners (GEN-19).

- **What the model has not.** It draws no pixels, lays out no boxes and has no iOS around it. So it
  cannot run a step that reads a drawn colour (135 to 137, 140, 146, 230 and 235), that depends on the
  size of the text or the screen's scale (46 and 210), or that needs the system: its language, its
  keyboard and its dialogs (49, 119 and 256), a restart of the device (60 and 219), or the installed app
  and its files (42, 183, 204, 209, 259 and 263). Nor can it run a layout check (6.11) whose result
  rests on where the views come to stand. The iOS definitions say so for each step.
- **Which run counts.** The simulator runs the journeys (2.3), the timing scenarios (6.16) and the
  cases, in a pull request and on `main` alike (DX-4). Its results count for the journeys and the
  timing scenarios (QA-3); the model's run gives the result of every other scenario, and the cases
  count from their run on Linux. So only a journey or a timing scenario needs the simulator. The
  model also runs each journey that it can; the report check fails when the two runs of a journey differ.

## 5 Simulated time

QA-6: S drives every wait, age, window and timeout of the app, also while a request limit or a
server's pause holds a request back; only the durations of the app's own work are real time.

### 5.1 The clock S

- S is the device's clock. It gives the app's current time (the launch, `Now`, the year of the date
  chip, the age of a saved answer or a stored tile, the completion date of a region) and drives
  every timer of the app, among them: the camera's rest (VIEW-8) where a timer decides it, the
  search pause (FIND-2), the attribution card's 5 s (VIEW-13), the 5 s of STATE-2 and of INFO-1,
  the slowed notice's 2 s (STATE-2), the notices' 8 s (POS-3), the freshness F of a position
  (POS-4), request timeouts (NETW-6), the waits before retries (NETW-8), server pauses (NETW-9),
  request windows (NETW-4), the freshness of a stored tile (NETW-5) and `Reuse searches for`
  (FIND-5).
- **The app's own timers.** Every timer whose effect a scenario can observe is the app's own and
  runs on S; the apps run the timeouts of NETW-6 themselves. A timer inside a library that the app
  uses, such as an HTTP client's timeout or a map library's retry, does not run on S: the app
  switches it off, or sets it so that it never fires before the app's own, as a backstop (NETW-6).
- **The UI toolkit's clock.** Where the platform's UI toolkit runs in tests on a clock of its own
  (gesture timeouts such as the double-tap window, motions, the durations of the platform's
  notices), the definitions advance that clock together with S, by the same amount, in every step
  that moves S. So a single tap on the map, which the toolkit tells from a double tap only after
  its timeout, has reached the app when the step's σ has passed (5.3).
- S stands still unless a step moves it: steps 3 and 4, the steps with σ (5.3), and step
  94. No other step takes any S.
- The scenario's start is the value of S when it begins: `2025-12-21 12:00:00`, or the time that
  step 1 sets. An elapsed time `{n} s` is the start plus n seconds.
- Real time never moves S: however long the app computes, decodes or draws, S does not advance.
  Drawing, page transitions and the motions of LOOK-4 MAY run on real time; a step then waits for
  them in real time (5.2).

### 5.2 Idle

The app is **idle** when none of its work can go on without S moving or a server answering: every
computation, decoding, parsing, storage operation, layout, drawing and real-time motion has ended,
and what is left waits for a later instant of S (a timer, a delayed answer, a request held by the
app's own limits or by a server's pause), for an answer that a server holds (step 10), or for the
user. The waiting pulse of the location button (LOOK-4) does not count. The background
`Sun & shade` day (OVL-7), the agreement check (CFG-4) and region downloads are part of the app's
work, also where they run in the background: steps wait for them too.

Every step ends with the app idle: after its action, the definitions wait in real time until the app
is idle. A check then reads the state at that moment; it does not wait for a state to appear.

### 5.3 The settle second σ

A step marked σ in section 6, while the app runs, does its action and then advances S by exactly 1 s
(5.4). These are the steps that launch the app or can move the camera: every pointer gesture on the
map or the time tape, a drag on an element (step 80), a key press or accessibility action on the
map, a tap of `#location-button` or of a search result, and a change of the window. So the camera
has come to rest (VIEW-8: at the latest 300 ms after its last move), every motion that the step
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
that is, hands it to the network after every wait of its own: its request limits (NETW-4) and
a server's pause (NETW-9). During an advance, a request that a limit or a pause holds back is sent
at the instant at which the app releases it, which step 2 reaches exactly. A held request that the
app drops unsent (NETW-4, NETW-9) is never sent and is not in the log. A request started while the
device is offline is sent at that instant (on the web it counts for the limits of NETW-4) and fails
at once. A request is in progress from its sending until its answer, failure or cancellation
(NETW-4).

**Answers at the same instant.** Answers that are due at the same instant of S arrive one after
another, in the order in which their requests were sent, which is the order of the request log
(4.2); each is complete before the next arrives. So of two answers at one instant, the answer to
the earlier request has finished first.

### 5.5 Real-time limits of the harness

Waiting for idle has a real-time limit per step, which the definitions set (at least 60 s, longer
for steps whose work is long, such as a whole `Sun & shade` day) and document. A step that reaches
it fails, naming what the app was still doing. A limit never moves S and is never a pass. Overlay
scenarios keep the app's work small where the rule allows (7.6).

### 5.6 "Within", "after" and "for at least"

- "Within d" (e.g. STATE-2's 5 s): advance d, then check (`WHEN 5 s pass`, then `THEN …`); the state
  is read at the end of the window.
- "After d" (e.g. NETW-6's 20 s): check that it has not happened shortly before d and that it has
  happened shortly after d. Writers leave 1 s on each side, or the rule's tolerance where it gives
  one.
- "For at least d" (e.g. POS-3's 8 s): check that it still holds just before d.
- Relative to a request: `the clock reaches {duration} after {request}` (step 4).
- Real-time budgets are checked only by the timing steps (6.16) and by manual checks.

## 6 The steps

Columns: **#** the step's number; **Pattern**; **Meaning** of an action or a world step, or, for a
check, exactly what passes; **S**: `0` takes no S, `σ` adds the settle second while the app runs
(5.3), `+d` advances S; **On**: the platforms on which the step is available (`all`, `apps` for
Android and iOS, or a list). A platform's definitions implement the steps that name it.

Steps added after version 1.0 are numbered on from 202 and stand in the table of their subject, so
the numbers in a table are not always in order. A number is never used twice: the number of a
removed step is retired (section 9). A step that "arms" an event (steps 61 and 219) is written
before the step that makes the app do what the event interrupts; the event then happens during that
step.

### 6.1 Clock and time zone

| # | Pattern | Meaning | S | On |
| --- | --- | --- | --- | --- |
| 1 | `the current time is {datetime}` | Sets S, and so the scenario's start. Only before the first launch and before S has moved; with step 2 in either order. | sets | all |
| 2 | `the device's time zone is {zone}` | Before the first launch: the zone the app starts in. Later: the device's zone changes now. The running app keeps its zone until it next returns to the front (step 56) or is launched again; then the new zone takes effect, and the selected time stays the same instant (CLOCK-1). | 0 | all |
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
| 5 | `the device is/goes online/offline` | Online (STATE-2), or offline: no connection, requests fail at once; the platform reports it (web: the browser's online state and its events). `goes online` after offline is "the network returns". | 0 | all |
| 6 | `the device is/goes online through mobile data` | Online through a mobile connection (REG-5). | 0 | apps |
| 7 | `the device is/goes connected to a network without internet access` | The platform reports a connection, but every request fails at once with a network error: there is no working internet (STATE-2). Android: the default network has no validated internet access (ANDROID-3). Web: the browser reports online, which is what the website goes by. | 0 | all |
| 8 | `{requests} is/are answered with HTTP {n}( and the header {text})` | Outcome: that status with an empty body, e.g. 404, 429, 500, 503; the header as `Name: value`, e.g. `Retry-After: 30`. For a tile, 404 means "not published", and for an elevation tile of zoom 12 or coarser open sea, 0 m (TERR-2); every other error status is a failure (NETW-6). | 0 | all |
| 9 | `{requests} is/are answered after {duration}` | Delay: the answer comes that long after the request is sent; until then it is in progress. | 0 | all |
| 10 | `{requests} is/are not answered` | Outcome: the server takes the request and sends nothing, until step 13, a timeout of the app or a cancellation. | 0 | all |
| 11 | `{requests} is/are not accepted` | Outcome: no connection is made (the apps' connection timeout, NETW-6). On the web as step 10. | 0 | all |
| 12 | `{requests} fail/fails with a network error` | Outcome: the request fails at once, without an answer. | 0 | all |
| 13 | `the held requests to {server} are answered` | Answers now, by their other rules, the requests that step 10 holds at that server. | 0 | all |
| 14 | `{requests} is/are answered normally again` | Removes every rule given before for these requests. | 0 | all |
| 15 | `{requests} is/are answered with {defect}` | Outcome: HTTP 200 with that defect (NETW-6, TERR-1). | 0 | all |
| 16 | `{requests} is/are answered with the header {text}` | Adds the header to the 200 and 304 answers, e.g. `Cache-Control: max-age=60`, `Age: 30`, `ETag: "v1"`, `Last-Modified: Sun, 21 Dec 2025 10:00:00 GMT`. | 0 | all |
| 17 | `{requests} is/are answered with files of {n} KiB` | Tiles: valid images padded to that whole number of KiB (REG-7, KEEP-4). | 0 | all |
| 18 | `{requests} is/are answered with these places:` | Searches: HTTP 200 with one GeoJSON feature per row, in the rows' order. Columns: `osm` (required: `N`, `W` or `R` and the id, e.g. `N31664302`), `lat` and `lon` (required, degrees) and any of `key`, `value`, `type`, `name`, `street`, `housenumber`, `city`, `county`, `state`, `countrycode`, `extent` (`<west>, <north>, <east>, <south>` in degrees); `key` and `value` are `osm_key` and `osm_value`. An empty cell leaves the field out, `<empty>` sends an empty string and `<blank>` two spaces. A header row alone answers with no places. | 0 | all |
| 19 | `the map/elevation tile {key} changes on the server` | Its content changes and each of its validators gets a new value, so that a conditional request gets 200 (NETW-5). | 0 | all |

### 6.3 Terrain, horizon and sun

| # | Pattern | Meaning | S | On |
| --- | --- | --- | --- | --- |
| 20 | `the terrain is a plain at {height}` | Synthetic: every position has that height. Replaces the terrain given before. | 0 | all |
| 21 | `the terrain around {position} is:` | Synthetic terrain, anchored at the position; replaces the terrain given before. Columns `part`, `from`, `to`, `azimuths`, `height`. Distances and azimuths are great-circle distances and initial bearings from the anchor (EARTH-3). Rows: `ground`: the height within 5 m of the anchor (default 500 m); `plain`: the height of every position that no other row gives one (default: the ground's); `sector`: `from` and `to` distances (from included, to excluded), `azimuths` as `170°–190°` (clockwise, both included), `height` as `1500 m`, as `1000 m above the ground` (that much above the anchor's ground), or as `at 30°`: at each distance d the height that is seen from the anchor's ground at that elevation angle, the ground's height + d · tan 30° + d² · (1 − k) / (2R), with the k and R of EARTH-3 (TERR-4); `band`: `from` and `to` as distances north of the anchor, e.g. `-100 m` and `0 m`, at every longitude, `height` absolute; `no heights`: `from`, `to` and `azimuths`, no height. Where several rows hold a position, the first of these applies: no heights, the ground, the first sector that holds it, a band, the plain. | 0 | all |
| 22 | `the terrain is the pinned tile set/sets {sets}` | Real terrain (4.3). | 0 | all |
| 23 | `the horizon at {position} is complete at {angle} in every direction` | A complete profile with that angle at every grid azimuth (4.3). | 0 | all |
| 24 | `the horizon at {position} is:` | A profile by rows, later rows overriding earlier ones; together they cover every grid azimuth. Columns: `azimuths` (`0°–359.75°`, `80°–100°` or one grid azimuth; clockwise, both included), `angle` (the horizon angle; the lower bound where `upper` is given), `upper` (empty for a complete azimuth, else the upper bound). | 0 | all |
| 202 | `the sun at the crosshair is at the azimuth {angle} and the geometric elevation {angle}` | A synthetic sun (4.6): from now on the sun position of the selected location at the selected instant is that azimuth and that geometric elevation h (SKY-1), wherever the crosshair is and whatever the selected time. The app derives from it, as from a computed one, the apparent elevation and the upper edge (SKY-2), the details' azimuth and elevation (INFO-9), the sun line with its symbol (INFO-10), the badge (INFO-7) and the sunshine state at that instant (LIGHT-1). Sun events, day length, sun periods, the strip and the overlay are computed as usual. It shows from the app's next computation of the sun position: write it before the launch, or follow it with a change of the time or the camera. | 0 | all |

### 6.4 Location

| # | Pattern | Meaning | S | On |
| --- | --- | --- | --- | --- |
| 25 | `location is switched on/off on the device` | The device's location switch. | 0 | all |
| 26 | `the app's location access is {access}` | After the launch: a change made outside the app (POS-2, POS-4). On the web `precise` and `approximate` are the same (SITE-5). | 0 | all |
| 27 | `the device reports the position {position}( {accuracy})` | A position at the current S (4.4); default accuracy 10 m. While the app receives position updates it is fresh from now on: the dot shows it and the location button is ready, also without a tap (POS-1, POS-4). | 0 | all |
| 28 | `the device's last known position is {position}, received {duration} ago` | Before the launch. | 0 | all |
| 29 | `the user {answer} in the location permission dialog` | Answers the open dialog (4.4). | 0 | all |
| 30 | `the user allows/refuses notifications in the permission dialog` | Android 13 and later (REG-5, ANDROID-2). | 0 | android |
| 31 | `the location/notification permission dialog is( not) shown( with the text {text})` | The platform's dialog is open now, on iOS with that purpose text (APPLE-2); or it is not. | 0 | all |
| 32 | `the app is( not) receiving position updates` | The app has, or has not, a running request for positions (POS-5). | 0 | all |
| 203 | `the device reports the heading {angle}` | The device's compass heading from now on, 0° = north, clockwise: apps through the platform's heading and orientation sensors; web as `deviceorientationabsolute` and `deviceorientation` events, with `webkitCompassHeading` where the browser has it. Before this step the device reports no heading. | 0 | all |
| 204 | `the app has( not) asked for location access in the background` | Asked: the app has requested, or declares that it may request, location access beyond while in use (POS-2, ANDROID-2, APPLE-2): on Android `ACCESS_BACKGROUND_LOCATION` in its manifest or in a request; on iOS the `Always` authorization or the `NSLocationAlwaysAndWhenInUseUsageDescription` key. Not asked: none of these. | 0 | apps |
| 205 | `the app's request for positions asks for the platform's highest accuracy` | The app has a running request for positions (step 32) at the platform's highest accuracy (POS-5): Android satellite positioning (the GPS provider, with the network provider where available, or a high-accuracy request to the platform's own location service, ANDROID-3); iOS `kCLLocationAccuracyBest` or `kCLLocationAccuracyBestForNavigation`; web `enableHighAccuracy: true`. | 0 | all |
| 206 | `the app has taken {count} position/positions( between {instant} and {instant})` | So many positions reached the app's own code from its request for positions and were used by it (4.6), in the scenario or with S in that range, both ends included. A position that the platform withholds under the app's request, or that the app drops on arrival without using it, is not taken (POS-5: at most one per second). | 0 | all |
| 256 | `the location permission dialog offers precise and approximate access` | The open dialog lets the user choose between precise and approximate access (POS-2): on Android 12 and later by its two choices, on iOS by its switch for the precise location (APPLE-2). The dialog of Android 10 and 11 has no such choice: there the step passes when the app's request names both the precise and the approximate permission (ANDROID-2). | 0 | apps |

### 6.5 Storage

| # | Pattern | Meaning | S | On |
| --- | --- | --- | --- | --- |
| 33 | `the stored settings are:` | Before the launch. Columns `setting`, `value`. Settings by their entry labels (CFG-1); `Sun & shade cell` and `Sun & shade step`, the cell and the step of the custom resolution (OVL-9), as `2 pt` and `5 min`; the debug switches by name; `Last view` (`{position} at map zoom {zoom}`); `Details` (`expanded`, `collapsed`); and `First-run hint` (`dismissed`, `not dismissed`). Values as the Settings page shows them (`on`, `off` for a switch); a value that is not allowed is stored as written; `unreadable` stores a value that cannot be read, e.g. one of another type (STATE-4). | 0 | all |
| 34 | `the stored settings cannot be read as a whole` | Before the launch (STATE-4). | 0 | all |
| 35 | `the first-run hint has been dismissed` | Before the launch; as the row `First-run hint`, `dismissed` of step 33. | 0 | all |
| 36 | `the app has saved the answer to {text} for the rounded crosshair {n}, {n}, received {duration} ago, with these places:` | Saved places and a saved answer (FIND-5), as if Photon had answered the text, written as NETW-7 sends it, at that bias (the map centre rounded to 0.1°) that long ago; the table as step 18. | 0 | all |
| 37 | `the device has stored the map/elevation tile {key}( as not published), received {duration} ago( with the header {text})` | A browsed tile or a stored 404 (REG-1, REG-7), with that header of its answer (NETW-5). It holds what the server would answer for that tile at the launch: an elevation tile drawn from the scenario's terrain (4.3), a map tile as 4.1 or the answer rules given before the launch say. | 0 | apps |
| 38 | `the device's storage is low/full/sufficient` | Low: the platform's low-storage condition holds (KEEP-3): on Android the platform's job scheduler counts storage as low; on iOS less than 500 MiB are free, counted with the space that the system would purge for important use (APPLE-3; step 39 gives a number). Full: no tile can be written for lack of space (REG-1); on iOS storage then also counts as low until 500 MiB are free again (APPLE-3). Sufficient: neither. | 0 | apps |
| 39 | `the device has {n} MiB of free storage` | The free space as APPLE-3 counts it, with the space that the system would purge for important use. | 0 | ios |
| 40 | `the browser refuses storage for the site` | STATE-4, e.g. in private browsing. | 0 | web |
| 41 | `removing {stored} fails` | The next removal of them fails (CFG-2), or leaves some of them (REG-7). | 0 | all |
| 42 | `the user clears the app's data` | While the app is closed. Apps: the app's data deleted in the system settings; web: the site's data cleared. A fresh install. | 0 | all |
| 43 | `the app's cache is cleared` | By the system or the user (KEEP-1). | 0 | apps |
| 207 | `the browser has cached the map/elevation tile {key}, received {duration} ago( with the header {text})` | Before the launch: the HTTP cache that the web definitions keep (4.6) holds the tile's answer from the simulated world, as step 37 says what a stored tile holds (HTTP 200, with that header of its answer), received that long before S, as if the website had loaded it then (NETW-5). The web counterpart of step 37. An answer that the cache gives is not in the request log (4.2); its request still counts for the website's own limits (NETW-4). | 0 | web |
| 257 | `the device has stored the offline region of {position} at map zoom {zoom}, {region-state}` | Before the launch: the app's storage holds a region as the app's own code adds and downloads it (4.6). Its area is the map view of the window as it stands at this step, centred on the position at that zoom, and its name is that centre (REG-3, REG-6). Its tiles are those of REG-4, each holding what the server would answer for it at the launch (as step 37). Complete: every tile is stored, and the download ended that long before S, on the date of its status. Incomplete: its first tiles, in the app's own order, are stored, so many that the progress of REG-5 is that number; the download has not ended, and the app goes on with it as REG-5 says. Several such steps add their regions in the steps' order, the last one at the top of the list (REG-3). | 0 | apps |
| 258 | `the app has saved {n} generated places and {n} generated answers, the newest received {duration} ago` | Before the launch, for the limits of FIND-5 and the budgets of BUDGET-4: saved places titled `Generated place 1` to `Generated place <n>`, each a map object of its own at 46.0° N, 8.0° E, and saved answers without places to the texts `generated 1` to `generated <n>` at the bias 46.8, 8.2. Number 1 of each was saved longest ago and each next one 1 s later; the last one was saved that long before S. | 0 | all |

### 6.6 Device, window and lifecycle

| # | Pattern | Meaning | S | On |
| --- | --- | --- | --- | --- |
| 44 | `the window is {n} × {n} pt( with the insets {insets})` | The window's size; later in a scenario, a change of the window (VIEW-4). Insets only on the web; the apps have their system bars'. iOS: only the full-screen sizes of the simulators that the iOS definitions use, with their own insets (7.6); a smaller window on the iPad is step 251, and a scenario that needs another size on an iPhone leaves out `@ios` (2.4). | σ | all |
| 45 | `the device is rotated to portrait/landscape` | Width and height swap; the insets turn with the device. | σ | all |
| 46 | `the text size is {n} %` | The platform's text size (LOOK-5): Android's font scale (ANDROID-3), iOS the Dynamic Type size whose body size is nearest (APPLE-3), the web the browser's font size (SITE-6). | 0 | all |
| 47 | `the user uses a mouse and keyboard` | Pointer steps then use the mouse: a tap is a click, a double tap a double click, a drag a mouse drag, a pinch a trackpad pinch (SITE-4). | 0 | web |
| 48 | `the device's {setting} is on/off` | — | 0 | all |
| 49 | `the device's language is {text}` | E.g. `German (Switzerland)`, with that region's formats (PRIN-7). | 0 | all |
| 50 | `the browser offers no screen wake lock` | CFG-2. | 0 | web |
| 51 | `the app is launched` | The user starts the app from its icon (web: a page load in a new tab), with the world as it stands. Where the app is not running and the platform holds no saved state of it, this start is a launch (VIEW-5): at the scenario's start, after steps 42, 54, 209 and 254, on Android after steps 60 and 219 and after Back on the map screen (step 81, ANDROID-3), and on the web always (SITE-3). The definitions do nothing else to make a start a launch. | σ | all |
| 52 | `the app is launched showing {position} at map zoom {zoom}` | Stores that last view (`Start at` must be `Last view`, VIEW-9), then step 51. | σ | all |
| 53 | `the user reloads the page` | A launch in the same tab (SITE-3). | σ | web |
| 54 | `the app is closed` | The user closes it: on Android by removing it from the recent apps, on iOS in the app switcher (4.6), on the web by closing the tab. The next start is a launch (ANDROID-3, APPLE-3, SITE-3). | 0 | all |
| 55 | `the app goes to the background` | The user leaves the app without closing it; web: the page becomes hidden (SITE-3). | 0 | all |
| 56 | `the app returns to the foreground` | The user comes back to the app; web: the page is shown again. Also the user's return after step 59, which restores the app and is no launch (VIEW-4). At the return a changed time zone takes effect (CLOCK-1), the last position is old until a new one arrives (POS-4), and on iOS a region download that the platform stopped goes on (APPLE-3). | 0 | all |
| 57 | `the screen turns off/on` | — | 0 | all |
| 58 | `the app's process ends` | The platform ends the app's process now, without telling the app (REG-5, KEEP-2). It keeps the saved state that it holds of the app, and it goes on with the background work that it owes the app (ANDROID-3; on iOS a region download waits until the app is opened, APPLE-3). After step 55 this is step 59, and the return is step 56. Otherwise the next start is step 51, and the platform decides whether it is a launch (ANDROID-3, APPLE-3): the scenario then checks nothing that depends on it. | 0 | apps |
| 59 | `the platform ends the app in the background` | The app goes to the background, if it is not there (step 55); then the system ends it and keeps its saved state (Android: the saved instance state; iOS: the scene restoration data, 4.6). The user's return is step 56, which restores the app and is no launch (VIEW-4, ANDROID-3, APPLE-3). | 0 | apps |
| 60 | `the device restarts` | The device shuts down and starts again. The app is not running afterwards. Android: the platform holds no saved state of it, so the next start is a launch (ANDROID-3). iOS: the spec does not say whether that start is a launch; an `@ios` scenario checks nothing after it that depends on launch or return. What is stored stays (KEEP-1). Android then resumes a region download by itself; iOS when the app is next opened (REG-5, APPLE-3). | 0 | apps |
| 61 | `the app's process ends while it stores the map/elevation tile {key}` | Arms the end (KEEP-2): the process ends during the app's next write of that tile, after part of it has been written, not at this step. Written before the step that makes the app store the tile (e.g. the launch at a view that needs it); after that step the app is not running. | 0 | apps |
| 209 | `the app is updated to a newer version` | While the app is closed: a build of the same app with a higher version is installed over it, as an update from the store is; its data are kept (KEEP-1, STATE-4). | 0 | apps |
| 210 | `the display has {n} pixels per pt` | Before the launch: the display's density; the window's size in pt stays (SPEC 0.2). Android: the dp scale, e.g. `2.625`; iOS: only the scale of a simulator that the iOS definitions use (`3` for the default iPhone, `2` for the 820 × 1180 pt iPad, 7.6); web: `devicePixelRatio`. | 0 | all |
| 211 | `the device runs Android {n}` | The device runs that major version of Android, whole, from `10` (API level 29) on (ANDROID-1). The runner picks the system image by the scenario's device tag (2.7), so the step stands before the launch. | 0 | android |
| 212 | `the device has no Google Play services` | The device's system image has no Google Play services (ANDROID-1, ANDROID-3). The runner picks it by the scenario's device tag (2.7), so the step stands before the launch. | 0 | android |
| 213 | `the platform refuses the app's data-sync foreground jobs` | From now on the platform refuses to start a foreground job of the data-sync kind for the app, as Android 12 and later do while the app is in the background and Android 15 does once the app's daily time for such jobs is used up; the start fails as the platform fails it (ANDROID-3). | 0 | android |
| 216 | `the browser is {text}` | The website runs in that browser engine, in the build that the web definitions pin: `Chromium` (as Chrome and Edge), `Firefox` or `WebKit` (as Safari) (SITE-1). The runner starts the engine by the scenario's device tag (2.7), so the step stands before the launch. A scenario in `Firefox` or `WebKit` uses only steps that the web definitions document as available in that engine. That the website works in the latest two major versions of the browsers themselves is a manual check (2.6). | 0 | web |
| 219 | `the device loses power while the app stores the map/elevation tile {key}` | Arms the power loss, as step 61 does: during the app's next write of that tile (KEEP-2) the device loses power, so the app's process ends and what was written but not yet on the storage medium is lost; the device then starts again, as after step 60. | 0 | apps |
| 251 | `the app's iPad window is about {n} × {n} pt` | On the iPad (the 820 × 1180 pt window of step 44, in its current orientation): the user resizes the app's window with the iPad's multitasking (APPLE-1) to the size nearest to that one that the platform gives. The step fails when that size differs from it by more than 10 % in width or in height. Later in a scenario, a change of the window (VIEW-4). The iOS definitions document the sizes that they reach and how; 7.6 names the sizes that writers use. | σ | ios |
| 252 | `the app is shown in split screen with about one-third/half/two-thirds of the screen` | The app shares the screen with another app in Android's split screen and takes about that part of it, of its height in portrait and of its width in landscape, at the size that the platform gives it (ANDROID-1). Later in a scenario, a change of the window (VIEW-4). The Android definitions document the sizes. | σ | android |
| 253 | `the app is shown in a free window of {n} × {n} pt` | The app's window is a free window of that size in dp, which does not fill the screen, as Android's desktop windowing gives one (ANDROID-1). Later in a scenario, a change of the window (VIEW-4). | σ | android |
| 254 | `the user force-stops the app` | The user stops the app in the system settings: the process ends and the platform discards the app's saved state, so the next start is a launch (ANDROID-3). | 0 | android |
| 255 | `the platform stops the app's region download in the background` | iOS ends the continued-processing task in which a region download runs while the app is in the background (APPLE-3, 4.6): the download stops, its region reads `Paused · open Sunshine to continue` (REG-6, step 260), and it goes on when the app is next opened (step 56 or 51). | 0 | ios |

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
| 69 | `the user tries to rotate/tilt the map with two fingers` | A two-finger rotation by 45°, or a two-finger vertical drag by 100 pt (VIEW-6); on the web with two touch points of the emulated touch screen. | σ | all |
| 70 | `the user starts dragging the map at {point}` | Finger down and a first move of 10 pt to the right; the finger stays down. | 0 | web, android |
| 71 | `the user moves the finger {n} pt {dir}` | While a drag of step 70 or 76 is held. | 0 | web, android |
| 72 | `the user lifts the finger` | Ends the held drag, without a fling. | σ | web, android |
| 73 | `the user scrolls the mouse wheel {n} notch/notches forward/backward over {point}` | SITE-4; forward zooms in. A mouse, also without step 47. | σ | web |
| 220 | `the user tries to rotate/tilt the map with the mouse` | The mouse gestures with which map libraries rotate or tilt a map (VIEW-6), each from the crosshair: rotate, a drag of 100 pt to the right with the right button held, then the same with the left button and Ctrl held; tilt, a drag of 100 pt up with the right button held, then the same with the left button and Ctrl held. A mouse, also without step 47. | σ | web |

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
| 80 | `the user drags {target} {n} pt {dir}` | One drag that starts at the element's centre, e.g. inside the information panel. | σ | all |
| 81 | `the user goes back` | The platform's back (VIEW-2): Android's system back (ANDROID-3), on iOS the swipe from the left edge of a page (APPLE-3), on the web the browser's back button (SITE-3). On the map screen: on Android it closes the map screen, so that the next start is a launch (ANDROID-3); on the web it leaves the page as the browser does; iOS has no back there, so the step does nothing, and a scenario of Back on the map leaves out `@ios`. | 0 | all |
| 82 | `the user taps outside the dialog` | Closes a dialog where the platform allows it; a picker that is closed so changes nothing (INFO-4). | 0 | all |
| 83 | `the user dismisses {target}` | Swipes a short notice away, as the platform offers (POS-3). | 0 | apps |
| 84 | `the user types {text}( in {target})` | Into the focused field (or the target, focused first), one character at a time, each a change of the text (FIND-2), all at the current S. | 0 | all |
| 85 | `the user replaces the text of {target} with {text}` | One change of the whole text. | 0 | all |
| 86 | `the user presses {text}( on {target})` | A key, on the focused element or on the target (focused first): `Tab`, `Shift+Tab`, `Enter`, `Space`, `Escape`, `Backspace`, `ArrowLeft`, `ArrowRight`, `ArrowUp`, `ArrowDown`, `+`, `=` or `-`. Apps: on a hardware keyboard attached to the device (iOS: with Full Keyboard Access on), as the platform delivers the key. | 0; σ on `#map` | all |
| 87 | `the user performs the accessibility action {text} on {target}` | E.g. `Zoom in` on `#map`, `Later` on `#time-tape` (LOOK-5, INFO-5), as the platform's screen reader performs it (iOS: APPLE-3); on the web, the key that SITE-4 gives the action: Left and Right on the tape, `+` and `-` on the map. | 0; σ on `#map` | all |
| 88 | `the user turns {target} on/off` | Taps the switch unless it is already in that state. | 0 | all |
| 89 | `the user moves the slider {target} to {text}` | Drags it to the stop whose value text is the text, and lets go. | 0 | all |
| 90 | `the user moves the slider {target} to {text} without letting go` | — | 0 | web, android |
| 91 | `the user lets go of the slider` | — | 0 | web, android |
| 92 | `the user picks {date} in the date dialog` | Sets the open date dialog's value with the dialog's own controls, without confirming (INFO-4; web: the website's own dialog, SITE-4). | 0 | all |
| 93 | `the user picks {clock} in the clock dialog` | Sets the open clock dialog's hour and minute with the dialog's own controls, without confirming. | 0 | all |
| 94 | `the user searches for {text}` | Taps `#coordinates-label`, types the text (step 84), then 1 s passes. | +1 s | all |
| 95 | `the user selects the date {date}` | Taps `#date-button`, picks the date, taps `#date-dialog-ok`. | 0 | all |
| 96 | `the user selects the time {clock}` | Taps `#selected-time`, picks the time (step 93), taps `#time-dialog-ok`. | 0 | all |
| 97 | `the user chooses {text} for {text}` | On the Settings page: taps the choice entry whose label is the second text, then the option that is the first (CFG-1). | 0 | all |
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
| 110 | `the search results are:` | `#search-result-1` onwards hold exactly the rows, in order. Columns, any of: `title`, `line`, `distance`, compared with the parts `-title`, `-line` and `-distance` (section 10). | 0 | all |
| 264 | `the recent entries are:` | `#search-recent-1` onwards hold exactly the rows, in order (FIND-8). Columns, any of: `title`, `line`, `distance`, compared with the parts `-title`, `-line` and `-distance` (section 10). | 0 | all |
| 111 | `the address {text} is opened outside the app` | The device's browser was asked to open it (web: in a new tab), and the app's screen stays as it was. The two addresses are compared as the URL standard (WHATWG) writes them out after parsing, which browsers and the platforms do to a link's address: so `https://opentopomap.org` and `https://opentopomap.org/` are the same address. Nothing else is normalised. | 0 | all |
| 112 | `no address has been opened outside the app` | — | 0 | all |
| 113 | `the system settings are opened at {settings-page}` | POS-2; on iOS always the app's page (APPLE-2). | 0 | apps |
| 114 | `the choice dialog {text} lists the options {text-list}, with {text} marked` | `#choice-dialog` is open, titled with the first text, with exactly these options in this order, only that one marked. | 0 | all |
| 115 | `the date dialog is open at {date}` | `#date-dialog` is open with that date selected. | 0 | all |
| 116 | `the clock dialog is open at {clock}` | `#time-dialog` is open with that hour and minute, shown as a 24-hour clock whatever the device's clock setting: its hours run from 0 to 23 and it offers no AM/PM choice (INFO-4, ANDROID-3, APPLE-3, SITE-4). | 0 | all |
| 117 | `the date dialog offers the dates from {date} to {date}` | At least that range can be picked (INFO-4). | 0 | all |
| 118 | `no dialog is shown` | No dialog of the app or the platform is open. | 0 | all |
| 119 | `the on-screen keyboard is( not) shown` | — | 0 | apps |
| 120 | `the screen holds no control other than {target-list}` | Every element that reacts to a tap or is announced as a button, link, switch, slider or text field is one of the targets or lies inside one (VIEW-1, VIEW-10). | 0 | all |
| 121 | `the browser's address is the same as at the launch` | SITE-3. | 0 | web |
| 122 | `the page's robots directive is {text}` | SITE-1, e.g. `noindex, nofollow`. | 0 | web |
| 123 | `the website's file {text} has the lines:` | The file at that path from the website's root, e.g. `robots.txt`, has exactly the rows of the column `line` (SITE-1). | 0 | web |
| 222 | `{target} shows the text noted as {label}` | Its visible text equals the text noted under that name (step 221). | 0 | all |
| 224 | `{target} is the HTML element {text}` | The element with that test id, or where the test id sits on a wrapper the one element inside it that the user operates, is that HTML element, by its lower-case tag name: e.g. `button`, `a`, `input`, `dialog` (SITE-4). | 0 | web |
| 225 | `the debug box counts {count} network/storage/memory/unavailable tile/tiles for the overlay/horizon` | The `Tiles` group of the debug box (CFG-4) gives so many tiles of that data source among the tiles read for the last overlay, or for the last horizon. The definitions read the group in the implementation's own format, which they document; a source that the group does not give counts as 0. | 0 | all |

### 6.11 Layout and drawing checks

Bounds are an element's visible bounds, shadows aside, unless a step says "to touch". The floating
elements are those of VIEW-10 that are shown: `#coordinates-label`, `#settings-button`,
`#location-button`, `#attribution-button`, `#overlay-toggle`, `#overlay-status-card`,
`#attribution`, `#first-run-hint`, `#debug-box`, `#sun-panel`, `#offline-notice` and
`#slowed-notice`. The crosshair's box is the bounds of `#crosshair`. Sizes and distances are met
within ±0.5 pt unless a tolerance is given (3.8).

| # | Pattern | Passes when | S | On |
| --- | --- | --- | --- | --- |
| 124 | `{target} lies {side} {target}( at least {n} pt apart)` | Its bounds lie entirely on that side of the other's, with at least that gap. | 0 | all |
| 125 | `{target} and {target} share their left/right/top/bottom edge` | — | 0 | all |
| 126 | `{target} is {n} × {n} pt( {tolerance})` | Width × height. | 0 | all |
| 127 | `{target} is at least {n} × {n} pt to touch` | Its touch target (LOOK-5). | 0 | all |
| 128 | `the compact/wide layout is shown` | The two layouts of VIEW-11. Compact: `#sun-panel` reaches the window's bottom edge, and `#coordinates-label` and `#overlay-toggle` lie above the crosshair's box. Wide: every shown floating element lies entirely left of or entirely right of the crosshair's box, with at least one on each side. | 0 | all |
| 129 | `the floating elements are at least {n} pt apart and do not overlap` | Every pair of shown floating elements, by visible bounds; and their touch targets do not overlap. | 0 | all |
| 130 | `every floating element lies inside the safe area, at least {n} pt from its edges` | Visible bounds; touch targets inside the safe area (VIEW-10). In the compact layout the information panel is docked to the window's bottom edge (VIEW-11), so `#sun-panel` counts there by the bounds of its content. | 0 | all |
| 131 | `no floating element lies within {n} pt of the crosshair's box` | VIEW-11: the crosshair and a margin around it are kept clear. | 0 | all |
| 132 | `no text on the screen is truncated or cut off` | Every text of the current screen is shown whole (VIEW-11, LOOK-5); debug lines that have given way (VIEW-11) do not count. | 0 | web, android |
| 133 | `the content of {target} does( not) scroll` | Its content is taller than its visible part, or fits. | 0 | all |
| 250 | `{target} can/cannot be scrolled` | A drag on it, the mouse wheel over it or the platform's scroll action moves its content; or none does, so content that does not fit stays cut off (CFG-4). | 0 | all |
| 134 | `{target} is scrolled by {n} pt( {tolerance})` | Its scroll offset from the top. | 0 | all |
| 135 | `the pixel at {point} is {colour}( {tolerance})` | The colour drawn there; exact unless a tolerance is given. | 0 | all |
| 136 | `the background/foreground of {target} is {colour}` | Background: the colour of most of the element's pixels. Foreground: the colour in which its text and icons are drawn, ±8 per channel. Antialiasing blends that colour into the background, so it is read from the other pixels, those more than 8 from the background in some channel: the seed is the most common colour among the other pixels whose RGB distance from the background is at least 0.97 of the largest; the blends are the other pixels that in every channel, counted from the background towards the seed (upwards where the two are equal), lie from 2 short of the background to 8 beyond the seed; in each channel the foreground has the value of the blends that lies farthest from the background's. Other pixels outside that range, such as those of an edge in another colour, are left out. An element without other pixels has no foreground, and the check fails. | 0 | all |
| 137 | `the contrast of the foreground of {target} against its background is at least {n}:1` | The WCAG 2 ratio of the two colours of step 136 (LOOK-5). | 0 | all |
| 138 | `the text of {target} is set in {text}( at least {n} pt)` | Its typeface family, and its size at least that (LOOK-2). | 0 | web, android |
| 139 | `{target} shows the symbol {text}` | The exposed symbol name (10.3), e.g. `my_location` (POS-1). | 0 | all |
| 140 | `{target} shows a focus indicator` | The element has the keyboard focus, and its pixels, or those within 8 pt around it, differ from the same pixels without the focus: the focus is visible (SITE-4). | 0 | all |
| 226 | `{target} has the bounds noted as {label}( {tolerance})` | Its visible bounds equal those noted under that name (step 221), each edge within ±0.5 pt or the tolerance. | 0 | all |
| 227 | `{target} is {n} pt wide/tall or more/less` | Its visible width, or height, is at least (`or more`) or at most (`or less`) that. | 0 | all |
| 228 | `{target} and {target} are equally wide/tall` | Their visible widths, or heights, are equal. | 0 | all |
| 229 | `the touch targets of {target-list} do not overlap` | No two of the elements' touch targets (LOOK-5) share a point. | 0 | all |
| 230 | `the hatching around {point} is {colour}( {tolerance}) on {colour}` | The pixels of the 16 × 16 pt square centred on the point, as far as it lies inside the element drawn there (the overlay, the tape's strip, or a legend swatch less its rounded corners; on the map without the pixels that 6.12 leaves out): each is within ±8 per channel of a mix of the first colour, the stripes', and the second, the ground's, and is a stripe pixel when it is nearer the first colour, else a ground pixel; the stripe pixels form diagonal stripes, neither level nor upright, with at least one stripe and one gap (LOOK-3). On the map both colours are written as they are drawn over the white tiles at the opacity (OVL-5). With a tolerance, every stripe pixel is within it of the first colour; without one, the pixels at a stripe's edges may be smoothed. | 0 | all |
| 232 | `the bundled typeface {text} has a glyph for every character of {text}` | The font files of that family that the implementation ships (LOOK-2) map every character of the second text to a glyph of their own, so that no fallback font draws it. | 0 | all |
| 233 | `every icon on the screen is a {text} symbol` | Every icon of the app's own surfaces on the current screen, native controls of the platform aside, exposes (4.6) that symbol set, e.g. `Material Symbols Rounded`, and the name of a symbol that the set has (LOOK-2). An icon may be drawn from the set's font or from the symbol's vector image. | 0 | web, android |

### 6.12 Map, overlay, sun line, strip and position

Overlay checks classify the map's pixels at the `Overlay opacity` chosen at the time, over the
default white map tiles: **sun** (untinted) within ±8 per channel of #FFFFFF; **shade** within ±8 of
Shade (#3A6496) drawn over white at the opacity; **unknown** each pixel a mix of Fog (#E1E6EB) and
Hatch (#66717D), both drawn over white at the opacity (±8), with at least one pixel within ±8 of
each (LOOK-3, OVL-5). Pixels within 2 pt of the crosshair, the sun line with its sun symbol, the
position dot or its accuracy circle, or under a floating element, are left out.

| # | Pattern | Passes when | S | On |
| --- | --- | --- | --- | --- |
| 141 | `the map centre is {position}( {tolerance})` | The camera's centre; default ±0.0001°. | 0 | all |
| 142 | `the map zoom is {zoom}( {tolerance})` | The camera's zoom (EARTH-4); default ±0.01. | 0 | all |
| 143 | `the map is north-up and flat` | Bearing 0° and tilt 0° (VIEW-6). | 0 | all |
| 247 | `the map centre's latitude is between {angle} and {angle}` | The camera's centre has a latitude in that range, both ends included, whatever its longitude (EARTH-2). | 0 | all |
| 144 | `the overlay shows sun/shade/unknown around {point}` | Every counted pixel of the 16 × 16 pt square centred on the point is of that class. | 0 | all |
| 145 | `the overlay shows sun/shade/unknown in the whole visible area` | Every counted pixel of the map is of that class. | 0 | all |
| 146 | `the map shows no pixel of the colour {colour}` | No counted pixel of the map is within ±8 per channel of it, e.g. Fog #E1E6EB for a blank tile (VIEW-6). | 0 | all |
| 147 | `the sun line is solid/dashed/dotted` | Its exposed style (10.3): solid in sun, dashed in shade, also at night (SKY-4), and dotted when unknown or not computed yet (INFO-10). | 0 | all |
| 148 | `the sun line points to the azimuth {angle}( {tolerance})` | Its exposed azimuth; default ±1° (INFO-10). | 0 | all |
| 149 | `the sun line is {n} pt long( {tolerance})` | Its exposed length (10.3). | 0 | all |
| 150 | `the strip step at {time} is {state}` | The exposed state of the step that holds that time (10.3, INFO-6). | 0 | all |
| 151 | `the strip steps from {time} to {time} are {state}` | Every step from the one that holds the first time to the one that holds the second. | 0 | all |
| 152 | `every/no strip step is {state}` | — | 0 | all |
| 153 | `the first/last strip step that is not {state} is between {time} and {time}` | The step's start lies in that range, both ends included (INFO-6). | 0 | all |
| 154 | `the strip has {n} steps of {duration}` | The selected day's steps (CLOCK-4). | 0 | all |
| 155 | `the time under the needle is {time}` | The exact time at the needle (INFO-5, 10.3), seconds allowed. | 0 | all |
| 156 | `the time tape's hour labels are {text}` | The labels over the whole selected day, in order, separated by one space (INFO-5, 10.3). | 0 | all |
| 157 | `the position dot is fresh/old at {position}( {tolerance})` | `#position-dot` is shown there (default ±0.0001°) with that exposed state (10.3, POS-4). | 0 | all |
| 158 | `the accuracy circle has a radius of {distance}( {tolerance})` | `#position-accuracy`, measured on the ground; default ±10 % (POS-4). | 0 | all |
| 159 | `the location button is idle/waiting/ready` | Idle: symbol `location_searching`, icon `steady`. Waiting: `location_searching`, `pulsing`, or `dimmed` under reduce motion. Ready: `my_location`, `steady` (POS-1, LOOK-4, 10.3). | 0 | all |
| 160 | `the location button's icon is pulsing/dimmed/steady` | Its exposed state (10.3). | 0 | all |
| 161 | `the app does( not) keep the screen on` | Apps: the screen timeout is held off; web: a screen wake lock is held (CFG-2). | 0 | all |
| 162 | `the app is( not) in the foreground` | Not in the foreground: the app has been left, e.g. by the platform's back on the map screen (VIEW-2), which on Android closes the map screen (ANDROID-3); web: the page is hidden or another page is shown. | 0 | all |
| 235 | `the position dot shows no direction` | `#position-dot` is shown, and what is drawn within 48 pt of its centre is the same (±8 per channel) as at the end of the last step that reported a position (step 27): a heading reported since (step 203) has changed nothing there, so no arrow, cone or compass shows it (POS-4). | 0 | all |
| 236 | `the needle is on a step` | The time under the needle (step 155) is exactly the time of one of the selected day's steps (CLOCK-4, INFO-5). | 0 | all |
| 237 | `the state badge is {state}` | The exposed state of `#sun-state` (10.3, INFO-7): `night` while the sun's upper edge is at or below 0°, whatever the terrain. | 0 | all |
| 238 | `the map has drawn no frame with another camera since the launch/return` | Every frame that the map has drawn since the app's last launch, or since the start of the map screen's last return from a page (the tap or back that left the page), shows the camera that the map shows now (centre ±0.0001°, zoom ±0.01, north-up and flat), and it has drawn at least one: no move, animated or not, led there (VIEW-5, VIEW-3, FIND-7). | 0 | all |
| 239 | `every map frame drawn since {instant} shows only sun, shade and unknown overlay pixels` | In every frame that the map has drawn while S was at or after the instant, every counted pixel (6.12) is sun, shade, or a pixel of the unknown hatching (Fog or Hatch over white at the opacity, ±8 per channel): no frame blends two overlays or smooths a cell edge (OVL-5). | 0 | all |
| 240 | `the map shows only map tiles of zoom {zooms}, each drawn {n} pt wide( {tolerance})` | Every map tile that the map draws now inside the window has a tile zoom of `{zooms}` and is drawn that wide (default ±0.5 pt), and at least one is drawn (EARTH-4). | 0 | all |
| 241 | `{count} {computation} has/have started( between {instant} and {instant})` | So many computations of that kind (3.3) have started in the scenario, across launches, or with S in that range, both ends included. | 0 | all |
| 242 | `no Sun & shade step has been computed twice` | Within each launch, no step of a `Sun & shade` day (one resting area, date and resolution, OVL-8) has been computed again after a computation of it had ended; a computation abandoned before its end does not count (OVL-7, OVL-8, APPLE-3). A day with unknown cells is computed again when it is shown while online (OVL-8): the check is for days without unknown cells. | 0 | all |
| 261 | `the sun symbol's fill is sun/empty/night/hatched/fog` | The exposed fill of `#sun-symbol` (10.3), which follows the badge (INFO-10): `sun` for `Sun`, `empty` for `Shade`, `night` for `Night`, `hatched` for `Unknown` and `fog` for `…`. | 0 | all |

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
| 169 | `the requests for the map tile {key} were sent at least {duration} apart, each gap longer than the one before` | NETW-8: a wait of at least 1 s that grows with each failure. | 0 | all |
| 170 | `every/no request to {server} carried the header {text}` | The text is `Name: value` (that value exactly), or `Name` alone (any value). | 0 | all |
| 171 | `every request to {server} carried a header {text} that starts with {text}` | E.g. `Referer` starting with `<origin>` (NETW-2). | 0 | all |
| 172 | `{request} carried the/no header {text}` | As step 170. | 0 | all |
| 173 | `no request to {server} needed a CORS preflight` | Every request to the server, as the page made it, is one for which a browser sends no preflight (Fetch standard): its method is `GET`, `HEAD` or `POST`, and the page set no header on it other than the CORS-safelisted ones (NETW-2, SRC-1). A harness sees a request before any preflight, so the web definitions check the request itself, not a preflight of the browser. | 0 | web |
| 174 | `at most {n} requests to {server} were in progress at the same time` | In the whole scenario (NETW-4, 5.4). | 0 | all |
| 175 | `at most {n} requests to {server} were sent in any {duration} window` | Within each launch (web: each page load, NETW-4). | 0 | all |
| 176 | `no request contained the coordinates of {position}` | No address, header or body holds its latitude or its longitude written with 2 or more decimals (PRIVACY-2). | 0 | all |
| 243 | `every request to the website's origin was for one of its built files` | Every request that the page sent to its own origin (4.2) was a `GET` of a file of the website's build output: none sent the page's data to the origin or asked it to compute anything (SITE-1). | 0 | web |
| 262 | `{request} had the query parameters:` | Columns `name`, `value`. The request's address carries exactly these query parameters, each once, in any order; a value is compared after percent-decoding, a number as a number. For a search these are Photon's `q` (the text), `lat` and `lon` (the bias) and `limit`. A parameter that is not in the table is not in the address: a search sends no language, so no `lang` (NETW-7). | 0 | all |

### 6.14 Stored data and the installed app

| # | Pattern | Passes when | S | On |
| --- | --- | --- | --- | --- |
| 177 | `the device has( not) stored the map/elevation tile {key}( as not published)` | REG-1, KEEP-2. | 0 | apps |
| 178 | `the stored map/elevation tiles take {n} MiB( {tolerance})` | The sum of their data (KEEP-4). | 0 | apps |
| 179 | `the app has saved {count} place/places( titled {text})` | Saved places (FIND-5), or those with that title. | 0 | all |
| 180 | `the app has( not) saved an answer to {text}` | A saved answer for that text, written as NETW-7 sends it (FIND-5). | 0 | all |
| 248 | `{count} stored map/elevation tile/tiles has/have been read( between {instant} and {instant})` | So many reads of kept tiles (REG-1) from the device's storage, each read of a tile counted, in the scenario or with S in that range, both ends included; a tile that the app holds in memory is not read from storage. | 0 | apps |
| 181 | `a progress notification shows the title {text} and the progress {text}( in the channel {text})` | The app's notification has that title, that text and a progress bar at the same share (REG-5), in that channel (ANDROID-3). | 0 | android |
| 182 | `no progress notification is shown` | Android: no notification of the app with a progress is shown, as when the user has refused the permission to notify (REG-5); iOS: the app shows no notification of its own, whatever the system shows of the task's progress (REG-5, APPLE-3). | 0 | apps |
| 183 | `the installed app's {identity} is {text}` | ANDROID-1, APPLE-1. | 0 | apps |
| 184 | `the app uses only the platform permissions:` | Column `permission`, by the platform's names: the installed app requests exactly these. A permission that the app defines for itself, as AndroidX adds one, does not count (ANDROID-2). | 0 | android |
| 244 | `the progress notification is ongoing and silent` | The progress notification of step 181 is ongoing (the user cannot swipe it away) and silent: it makes no sound or vibration and does not pop up, in a channel without sound (REG-5). | 0 | android |
| 245 | `the app runs a foreground job of the data-sync kind` | The app runs a foreground service of the type `dataSync` (ANDROID-3). | 0 | android |
| 259 | `{kept} is/are( not) part of the device's backup` | What a backup of the device, or a transfer to a new device, would hold of the app now, read from the platform (4.5): on Android by the app's backup rules for cloud backups and for device transfers, on iOS by where each file lies and whether it is excluded from backups. Part: the platform would take at least one file that holds such data into a backup. Not part: it would take none, into a backup or into a transfer (PRIVACY-3). The scenario first makes the app store such data. | 0 | apps |
| 260 | `the offline region {n} has the status {text}` | The status line of the n-th region of the list (REG-6), counted from 1 at the top, as `#region-<n>-status` shows it, or would show it while the list is not on the screen: then the definitions read it through the app (4.6). For a status that a region has while nobody sees the list, such as `Paused · open Sunshine to continue` on iOS. | 0 | apps |
| 263 | `the installed app runs on {text} and newer` | The lowest system version that the installed app declares is that one: `Android 10` (API level 29, ANDROID-1) or `iOS 26` (APPLE-1). | 0 | apps |

### 6.15 Accessibility checks

| # | Pattern | Passes when | S | On |
| --- | --- | --- | --- | --- |
| 185 | `the accessible name of {target} is {text}` | LOOK-5. | 0 | all |
| 186 | `the accessible value of {target} is {text}` | E.g. the tape's `12:00` (INFO-5). | 0 | all |
| 187 | `{target} is announced as {role}` | — | 0 | all |
| 188 | `{target} offers the accessibility actions {text-list}` | E.g. `Earlier` and `Later`; `Zoom in` and `Zoom out`. | 0 | all |
| 190 | `{target} is announced politely when it changes` | A polite status message that does not move the focus (LOOK-5; POS-3 for the website's location notice). | 0 | web, android |
| 193 | `{target} can be reached with the Tab key` | Pressing Tab from the start of the page reaches it (SITE-4). | 0 | web |

### 6.16 Timing and data volume

A timing step runs the app's own code, not through the screen, on a view that a Given step defines.
A measurement is the real time of the work, without waits for tiles: before timing, the definitions
run the work once cold, recording the tiles it reads, and as often as they need to warm up, so that
the tiles it reads are held unless they are unavailable; the measurement is the median of their
repetitions. The repetitions, warm-up and isolation are the definitions', chosen so that a timing
test gives the same verdict in every run (BUDGET-2). CI checks only budgets of 20 ms or less for
computations on data already in memory, and ratios measured in the same run (BUDGET-2); every other
time budget is a manual check on the reference device.

The works (`{work}`), each a row of BUDGET-4:
`the sun position, events and day length at the timed view's centre`;
`the altitude at the timed view's centre`; `the horizon at the timed view's centre`;
`the sun periods at the timed view's centre`, from its horizon;
`the overlay of the timed view`, one time; `a fresh day of the timed view`, the whole
`Sun & shade` day without a kept day to reuse;
`the day of the timed view after a pan by half its width to the east`, with the day before the pan
complete and kept, only the new area's day being timed (OVL-8);
`a fresh day of the timed view after a pan by half its width to the east`, the same area without a
kept day.

| # | Pattern | Meaning | S | On |
| --- | --- | --- | --- | --- |
| 194 | `the timed view is {n} × {n} pt at map zoom {zoom} centred on {position}, at {datetime}( with {text})` | The view, the instant and the shade resolution (default `Normal`) of the works. | 0 | all |
| 195 | `{work} is measured as {label}` | — | 0 | all |
| 196 | `the measurement {label} is {bound} {n} ms` | — | 0 | all |
| 197 | `the measurement {label} is at most {n} times the measurement {label}` | A ratio (BUDGET-4). | 0 | all |
| 198 | `the work measured as {label} read {count} different elevation tiles( of zoom {zooms})` | In its cold run (BUDGET-5). | 0 | all |

### 6.17 Cases

| # | Pattern | Meaning | S | On |
| --- | --- | --- | --- | --- |
| 199 | `the case {text}` | The case of that name in `spec/cases/` or `spec/extra-cases/`. | 0 | all |
| 200 | `the case runs` | The platform's case runner computes it as QA-4 and `spec/cases/README.md` say. | 0 | all |
| 201 | `the result of the case is as expected` | Every field of its `[expected]` passes (`spec/cases/README.md`). | 0 | all |

## 7 Conventions for writers

### 7.1 Requirements

- One or more requirements per rule of sections 1 to 6, apart from the rules of 4.2 (QA-1), named
  and scoped as 2.2 and 2.4 say. The rules of section 0, of 4.2 and of section 7 (GEN, DX and QA)
  get none.
- The text restates what the rule requires, in its words, with `MUST` or `SHALL`; its examples go
  into scenarios. Split a rule where the text would pass 500 characters, where a part has another
  platform scope, or where parts are tested apart.
- Most rules state what holds in the present tense, without an RFC 2119 word. They bind all the
  same (GEN-1): the requirement states it with `MUST`, e.g. CLOCK-3: the selected day MUST run from
  00:00 of the selected date up to 00:00 of the next date.
- A rule that states only `SHOULD` still needs `MUST` or `SHALL` (2.8). For a `SHOULD` that names a
  means, the requirement states with `MUST` the result that the means serves (GEN-2), e.g. SITE-3:
  the website MUST meet BUDGET-3 while heavy work runs, running it off the main thread being
  advised. For any other `SHOULD`, it keeps the `SHOULD` and states the check that the spec gives it
  with `MUST`, e.g. the whole day of BUDGET-4: it MUST be checked on the reference device
  (BUDGET-2).
- Nothing is added that the rule does not say. A gap is recorded (GEN-6), not filled.

### 7.2 Scenarios

- Each requirement has at least one scenario (QA-1): a behaviour scenario, a case scenario or a
  manual check. A requirement about a calculation has one case scenario per case that proves it (the
  `rules` field of a `case.toml` names the rules a case proves).
- Each example of a rule is the basis of at least one scenario; one scenario may cover several
  examples of a rule. Most requirements need one to three scenarios; a scenario shows one behaviour
  and rarely needs more than 15 steps.
- Expected values come from the spec: its examples and its formats. A writer never computes an
  expected value with astronomy or terrain of its own; where the spec gives no value, the scenario
  checks a property (a format with `any time`, an order, a presence, a bound) or uses a world whose
  result the spec states (an injected horizon, a plain, a night time). The cases prove the values
  (2.5).
- Tolerances are the rule's, never wider; where the rule gives none, the step's default applies
  (3.8). Where a value comes from rounding (a blended colour, a centre after a gesture, a time to
  the minute) and no rule or default fits, the writer writes the smallest tolerance that covers the
  rounding, as section 8 does.
- The spec gives no distance between floating elements, to the safe area's edges or around the
  crosshair: steps 129, 130 and 131 are written with `0 pt`, step 124 without its optional part.
- A detail left to the agent (GEN-3) is tested only through the rule's bounds. The F of POS-4 lies
  from 20 s to 60 s: a position is fresh 19 s after it arrived and old 61 s after. The pause of
  FIND-2 lies from 250 ms to 1 s: no request 0.24 s after the last change, one 1 s after. The
  distance of FIND-4 lies from 200 m to 500 m: entries 150 m apart merge, entries 600 m apart do
  not. A text of which the spec gives only the meaning (SPEC 0.2) is checked by its presence, not
  by its wording.
- A journey (2.3) crosses what only a device shows, once per kind: it is no second suite. Its
  set-ups and expected values come from existing scenarios of the same rules, since a long run
  hides the checks after its first failure. A tour of the screens in several shapes is one journey
  per shape, because the window before the first launch chooses the device (2.7). Where only one
  platform has a step that the path needs, each platform gets its own journey.

### 7.3 Choosing steps

- Address elements by the test ids of section 10 (`#…`); use a visible text only for a button, option,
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
its platforms and the rule that needs it. The steps author extends this file, and the writer then
completes the scenario. A manual check is no substitute for a missing step.

Who the steps author is depends on when the step is missed:

- **Between generations** it is the product owner: this file is an approved input, which only a
  merge into `main` changes (QA-1). A new version may add, change and remove steps, and section 9
  records each.
- **Inside a generation** it is the run's own agent (GEN-13), or the helper that it gives this
  task. The run may add only steps that the scenarios of its own platform alone use (QA-1). It adds
  each as a new row at the end of the table of its subject, with the next free number and its
  platform alone in `On`, and adds a row to the changelog (section 9). It changes and deletes no
  existing line of this file (QA-5): what a new step needs beyond the existing types and
  enumerations, it defines in the step's own row. A test id that such a step needs is added the
  same way, as a new row of its screen's table (10.2).
- **A step that another platform's scenarios need, or a change to an existing step,** is not the
  run's to make. The run writes the scenarios it can, and its generation report lists the missing
  step or the change as the writer delivered it (GEN-16). The product owner then revises this file.

### 7.6 Easy to get wrong

- **Terrain arrives as whole tiles.** A `no heights` part makes every tile that it touches
  unavailable at every zoom, so the gap that the app sees is wider than the part, and the values of
  the cases on synthetic terrain, which read no tiles (QA-4), do not hold in scenarios. Scenarios
  on synthetic terrain check results that hold wherever the tile borders lie, such as
  `Sunshine unknown`.
- **Night wins.** At an instant at which the sun's upper edge is at or below 0°, every point is in
  shade whatever the terrain, and that instant's state needs no terrain (SKY-4, LIGHT-1): the badge
  reads `Night`, the strip steps of such instants are `night`, the overlay of such a time is shade
  everywhere, and none of these is unknown where tiles are missing. The altitude, the crosshair's
  horizon, the headline and the day's other steps still read terrain and can be unknown (INFO-1,
  INFO-2, LIGHT-2). A scenario about unknown uses
  an instant at which the upper edge is above 0°, such as the default 12:00 in the Alps.
- **A 404 is a value.** An elevation tile answered with 404 is "not published": at zoom 13 or 14
  the app falls back to the next coarser zoom, and at zoom 12 or coarser the ground there is open
  sea at 0 m (TERR-2). To make terrain unavailable, use a `no heights` part or a failure, such as
  HTTP 500 (steps 8, 10 and 12).
- **The horizon is seen from the ground.** The angles of a horizon are measured from the ground
  height at the position, not from eye level (TERR-4). In step 21, a height `above the ground` and
  a height `at` an angle count from the anchor's ground.
- **Real terrain only near its sets.** On a point set such as `T-INT`, keep the crosshair at the
  set's centre (3.7); for an overlay, use the overlay set (`T-INT-O`, `T-LAU-O`) with a 400 × 850 pt
  window at map zoom 12 centred on its centre, together with the point set of that centre,
  which the crosshair's horizon needs (`T-INT` and `T-INT-O`). Any other elevation tile fails the
  scenario. On iOS the default
  window is 402 × 874 pt: `T-INT-O` covers it, `T-LAU-O` does not (zoom 14, row 5794). An overlay
  scenario on `T-LAU-O`, or on real terrain in a larger window, leaves out `@ios` (2.4).
- **The default terrain is a plain at 500 m.** The altitude is `Altitude 500 m`, and the horizon is
  just below 0° in every direction, since a plain seen from the ground only drops away (TERR-4). So
  the crosshair is in sun whenever the sun's upper edge is above 0°; when that is, is astronomy
  that a writer does not compute (7.2).
- **Launch or return.** A launch resets the selected time, the overlay, the location button and the
  attribution card (STATE-3); a return keeps them (VIEW-4). Which of the two a start is follows from
  what happened before it. Steps 54 and 254 and, on Android, steps 60 and 219 and Back on the map
  (step 81) lead to a launch, written as step 51. On iOS the spec does not say what a start after
  a device restart is (steps 60 and 219): a scenario checks nothing there that depends on it. Steps 55 and 59 lead to a return, written as step 56. On the web
  every page load is a launch (SITE-3). A scenario shows the difference by what a launch resets,
  e.g. the overlay toggle, or the selected time after S has moved.
- **A stated horizon and the strip.** A stated horizon does not reach the strip while `Sun & shade`
  is selected at map zoom 11 or more: the strip then shows overlay cells (INFO-6).
- **Back from the background.** At step 56 a changed time zone takes effect (CLOCK-1), and the last
  position is old until the device reports a new one (POS-4): report a position after the return
  before checking for a fresh dot.
- **A position needs no tap.** While access is allowed and the map screen shows, a reported
  position shows the dot and makes the location button ready, also without a tap (POS-1, POS-4).
- **Overlay scenarios cost real time.** The whole `Sun & shade` day is computed before a step ends
  (5.2). Use `Fast`, a map zoom below 11 (OVL-2) or a small window, unless
  the rule needs the reference view.
- **Stored regions cost real time too.** A region holds the map tiles of tile zooms 6 to 17 over
  its area, and about 200 elevation tiles around it (REG-4). For step 257 use a high map zoom, such
  as 17, unless the rule needs a larger area.
- **Overlay pixel checks** need the default white map tiles and points away from the floating
  elements, the crosshair and the sun line with its symbol (6.12).
- **iOS windows.** The iOS simulators of iOS 26 offer, in portrait, 375 × 667, 393 × 852, 402 × 874
  (the default), 440 × 956 and, as an iPad, 820 × 1180 pt, each with its own insets, and the same
  rotated; the iOS definitions document the simulators that they use. A scenario with another
  window size on an iPhone leaves out `@ios`, and the requirement gets an iOS scenario with one of
  these sizes or an iOS manual check (2.4).
- **iPad windows.** On the iPad the app runs in every window size that the iPad's multitasking
  gives (APPLE-1). A scenario starts from the 820 × 1180 pt iPad (step 44) and resizes the window
  with step 251. Writers use half the screen's width, about 410 × 1180 pt in portrait and about
  590 × 820 pt in landscape, and the full screen. The step takes the nearest size that the platform
  gives, so layout checks use properties (step 128), and a check that needs the size reads it from
  `#map-screen` (steps 126 and 227).
- **Android windows.** Split screen (step 252) and free windows (step 253) are in scope
  (ANDROID-1); the platform gives their sizes, so the same holds for their checks.
- **Android on the JVM.** Some steps run on the emulator only, and the JVM run models some of the
  platform's behaviour (4.8). The device tags decide where a scenario runs (2.7); a writer writes
  the same scenario either way.
- **Native dialogs** may write `OK` and `Cancel` in the platform's letter case (SPEC 0.2): a text
  target there ignores case; step 102 does not. The website's date and clock dialogs are its own
  (SITE-4) and write them as the spec does.
- **Placeholders.** Write `Sunshine <version>`, never a version number.
- **Clock readings.** The clock dialog's steps (93, 96, 116) take a `{clock}`, which may be skipped
  or repeated on the selected date; every other time is a `{time}` that names one instant.
- **Counting computations.** The `Sun & shade` day goes on in the background after each change
  (OVL-7): a count of step 241 that should be `no` starts its range after that work has ended,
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

#### Scenario: The search request carries the normalized text and the rounded map centre
@android @ios @web
- GIVEN the app is launched showing 46.6863° N, 7.8632° E at map zoom 12
- WHEN the user searches for ` Eiger  `
- THEN exactly 1 request to `photon.komoot.io` has been sent
- AND the first request for the search `eiger` had the query parameters:
  | name  | value |
  | q     | eiger |
  | lat   | 46.7  |
  | lon   | 7.9   |
  | limit | 10    |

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
- AND the app is launched showing Interlaken at map zoom 12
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

#### Scenario: A change of time zone takes effect when the app returns to the front
@android @ios @web
- GIVEN the app is launched
- WHEN the device's time zone is `America/New_York`
- THEN `#selected-time` shows `12:00`
- WHEN the app goes to the background
- AND the app returns to the foreground
- THEN `#selected-time` shows `06:00`

#### Scenario: A return after the system ended the app keeps the overlay choice
@android @ios
- GIVEN the app is launched showing Interlaken at map zoom 10
- AND the user taps `#overlay-option-sun-shade`
- WHEN the platform ends the app in the background
- AND the app returns to the foreground
- THEN `#overlay-option-sun-shade` is selected
- AND `#overlay-notice` shows `Zoom in to see sun and shade`

#### Scenario: Back on the map makes the next start a launch
@android
- GIVEN the app is launched showing Interlaken at map zoom 10
- AND the user taps `#overlay-option-sun-shade`
- WHEN the user goes back
- THEN the app is not in the foreground
- WHEN the app is launched
- THEN `#overlay-option-off` is selected

#### Scenario: An incomplete region waits for the network
@android @ios
- GIVEN the device is offline
- AND the device has stored the offline region of Interlaken at map zoom 17, incomplete at 40 %
- AND the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#region-1-status` shows `Incomplete (40 %) · waiting for network`

#### Scenario: Manual check: the overlay of one time within 500 ms at Normal
@android
- GIVEN the reference phone of BUDGET-1, the `Timings` debug switch on, the tiles of Lauterbrunnen in memory
- WHEN the user selects `Sun & shade` at map zoom 12 over Lauterbrunnen, then changes the time three times
- THEN the median of the three overlay durations in the debug box is at most 500 ms
```

## 9 Changelog

A version of this file is the product owner's, approved by merge (QA-1). This table records what
each version adds, changes and removes. A run of a generation adds steps and test ids as 7.5 says,
each with a row here that names the run, and changes no existing line (QA-1, QA-5). Step numbers
are stable: a new step gets the next free number, and the number of a removed step is retired and
never used again. Scenarios never refer to numbers, only to the patterns.

Retired numbers: 189, 191, 192, 208, 214, 215, 217, 218, 223, 231, 234, 246 and 249. The next free
number is one more than the highest number in section 6 and in this list (264 at version 1.3).

| Version | Date | Change |
| --- | --- | --- |
| 1.0 | 2026-12-10 | First version, for web generation 2: the scenario format, the simulated world and time, and 201 steps. |
| 1.1 | 2026-12-10 | The steps that the writers and the checkers missed (7.5): steps 202 to 250, in the tables of their subjects; the type `{clock}`, now taken by steps 93, 96 and 116, and the enumeration `{computation}`; steps 69, 86 and 140 on every platform and step 182 on the apps; step 105 with a tolerance; new points beside the time tape's needle (3.5); step 130 with the exception for the docked panel; the double-tap example of section 8; settled: an empty field's visible text and the joining of inline links (3.4), step 64's sub-point drags, the address comparison of step 111, the armed end of step 61, step 79's scrolling, `an adjustable control` on the web, the value and tolerance cells of step 103 and the 24-hour clock of step 116; what the definitions need (4.6, items 7 to 14); the radius of a stated horizon (4.3) and what a stored tile holds (step 37). Checked: step 230 lets smoothed stripe edges pass unless a tolerance asks for crisp stripes; step 233 reads the icons' exposed symbols, whether drawn from the font or from vector images. |
| 1.2 | 2026-12-11 | The product owner's fixes of the conflicts of approved scenarios with the spec: step 75 is as many drags as needed, each within the visible strip and without a fling, instead of one drag, which could not reach a time more than the strip's width away; step 136's foreground is the colour in which the text and icons are drawn, read from the blends that antialiasing makes, instead of the colour of most of the other pixels, which is often a pale fringe of the text. No step is added or removed. |
| 1.3 | 2026-12-14 | For spec draft 0.12, whose rule ids are new: every citation is a 0.12 id, a section of the spec (`SPEC 0.2`) or a file of `spec/`; requirement names, the platform tags (2.4) and the scope of requirements (7.1) follow the 0.12 sections. This file is an approved input (header, 7.5, section 9): step numbers are stable, and a run adds rows only. |
| 1.3 | 2026-12-14 | Added. Sections: 3.7 named positions, 3.8 comparing values, 4.8 Android on the JVM and on the emulator, 10 test ids and readable states (LOOK-6). Steps: 251 (iPad window), 252 and 253 (Android split screen and free window), 254 (force stop), 255 (iOS stops a region download), 256 (choices of the location permission dialog), 257 (a stored region), 258 (generated saved places and answers), 259 (the device's backup), 260 (a region's status), 261 (the sun symbol's fill), 262 (a request's query parameters), 263 (the lowest system version). Enumerations `{kept}` and `{region-state}`; the tolerance `(±{n})` without a unit; the device tags of the generator (2.7); what identifies a scenario (2.3); a case in the test report (2.5); captured alternatives and optional parts (3.1); answers at the same instant (4.2, 5.4); the app's own timers and the UI toolkit's clock (4.6, 5.1); what the web definitions observe for the permission prompt (4.4), a CORS preflight (step 173), the HTTP cache (4.6, step 207) and other engines (step 216); 4.6 items 15 to 17; examples in section 8 for a time zone change, a return, Android's Back and a stored region; new entries in 7.6. Test ids against the catalogue of draft 0.11: `sun-symbol`, `first-run-hint-text`, `attribution-map`, `attribution-elevation` and `about-open-source-licences` are new. |
| 1.3 | 2026-12-14 | Changed. Step 2: a new time zone takes effect when the app returns to the front (CLOCK-1). Step 21: heights `above the ground` and `at` an angle count from the anchor's ground, in place of `above the eye` (TERR-4). Steps 51, 54, 56, 58, 59, 60, 81 and 162: what is a launch and what a return (VIEW-4, VIEW-5, ANDROID-3, APPLE-3, SITE-3). Steps 7 and 8: no working internet, and a 404 as a value (STATE-2, TERR-2). Step 27: a position needs no tap (POS-1). Step 38 and 39: the low-storage conditions of KEEP-3 and APPLE-3. Step 44: on iOS the full-screen sizes of iOS 26 simulators. Steps 92 and 93: the dialog's own controls. Step 128: the layouts by VIEW-11. Step 130 and 131: the docked panel, and the crosshair's box as the bounds of `#crosshair`. Step 132: debug lines that gave way. Step 140, new pattern `{target} shows a focus indicator`: the spec gives no thickness or contrast. Step 225, new pattern for the overlay or the horizon and with `unavailable`: the spec names no line labels. Step 230: diagonal stripes, without a direction or a width. Step 233, new pattern without `of one weight and style`. Step 169, new pattern with `each gap longer than the one before` (NETW-8). Steps 181, 182 and 184: the progress bar, a refused permission, a permission that the app defines. Step 205: no Google Play services. Step 242: only days without unknown cells. Steps 211, 212 and 216: the device is picked by a tag. The unknown class of 6.12 and step 239: Hatch stripes on Fog (LOOK-3). The placeholder `<bundle id>` in place of `<bundle identifier>` (NETW-2). The search example of section 8 checks the parameters, not their order; the manual check reads the overlay's duration. 4.6: item 1 (timers), 4 (readable states), 10 (regions), 12 (storage), 13 (icons) and 14 (the cache is the definitions' own). 5.6: "after d" without a tolerance of its own. Step 33: the cell and the step of the custom resolution as values, e.g. `2 pt` and `5 min` (OVL-9). Steps 36 and 180: the text as NETW-7 sends it, and the bias. Step 55: the user leaves the app without closing it. Step 82: a picker that is closed so changes nothing (INFO-4). Step 87: the keys that the website gives the actions (SITE-4). Step 113: on iOS always the app's page (APPLE-2). Steps 147 and 237: what they read at night (SKY-4, INFO-7). Step 202: the upper edge, the sun symbol and the badge follow the synthetic sun too. Steps 139, 147, 149, 150, 155 to 157, 159, 160 and 237 read the states of 10.3. Reworded or cited anew, with the same meaning: steps 16 (one more example header), 29, 37, 40, 46, 52, 80, 83, 110, 190, 201, 210, 213 and 248; in every other step only the rule ids changed. |
| 1.3 | 2026-12-14 | Removed, each for lack of a rule in draft 0.12: step 189 (not announced), 191 (reading order), 192 (key shortcuts named), 208 (regions read late), 214 and 215 (Split View and Slide Over; step 251 takes their place), 217 (text spacing), 218 (the process ends while a region is deleted), 223 (underlined), 231 (same text size), 234 (the system bars' icons), 246 (not announced when it changes) and 249 (every step of a fling). 4.6: the selected time during a gesture, and the delayed read of the regions. Test ids against the catalogue of draft 0.11: `coordinates-search-icon`, `date-dialog-field`, `time-dialog-field`, `setting-browsed-limit-note`, `setting-reuse-searches-note` and `storage-limit-note` are gone. |
| 1.4 | 2026-12-18 | For spec draft 0.13 (the first alpha test). Added: step 264 (the recent entries, FIND-8) and the test ids `search-recent-heading` and `search-recent-<n>` with its parts. Changed: the test id `overlay-legend` is the legend in the attribution card (VIEW-13, OVL-5), no longer in the status card. |
| 1.5 | 2026-12-18 | Removed: the value `without an accuracy` of `{accuracy}` (step 27). No platform reports a position without an accuracy: Android drops one from every provider (`Location.isComplete`), iOS takes a negative accuracy as an invalid position and the web always gives one. |
| 1.6 | 2026-12-22 | Changed: 4.8 says how the emulator runs a scenario: in a driver outside the app's process, against the delivered app with an agent, so that the platform's own ends, restarts, updates and permission changes are what the steps observe; and the main models that remain (the network, a job's time and storage, the refusal of step 213, what the app opens, the ends of steps 58, 61 and 219). |
| 1.7 | 2026-12-24 | For spec draft 0.15 (DX-4: what CI runs when). Added: 4.8 names Android's device steps and defines a device scenario. Changed: 4.8, which run counts: on `main` the emulator's results of every scenario, in a pull request the emulator's results of the device scenarios and the timing scenarios and the JVM's results of the others. |
| 1.8 | 2026-12-24 | For spec draft 0.16 (QA-1, QA-3, DX-4: journeys). Added: 2.3 defines a journey, 2.7 its tag `@journey`, 7.2 what a journey is for. Changed: 4.8, which run counts: the emulator's results of the journeys and the timing scenarios, and the JVM's results of every other scenario, in a pull request and on `main` alike. Removed: 4.8's device steps and device scenarios. No step is added or removed. |
| 1.9 | 2026-12-24 | For the journeys on the iPhone (spec draft 0.16, QA-1, QA-3). Added: 4.9, what the model of the iPhone cannot run, and which run counts on iOS. Changed: 2.4, a scenario that this model cannot run leaves out `@ios`, and its requirement may then have only a journey on iOS, or nothing. No step is added or removed. |

## 10 Test ids and readable states

LOOK-6: every element that the shared tests touch or read carries a stable test id, the same on
every platform. This section lists the ids, and the states that tests read but users do not see.

### 10.1 Rules of the ids

- An id is in kebab case. A step writes it as `#<id>` (3.2). It is unique on its screen and does
  not change with the language, the state or the content (LOOK-6).
- A repeated element carries its position in display order, counted from 1, in place of `<n>`:
  `search-result-1`. Its parts append their name: `search-result-1-distance`.
- `choice-option-<option>` takes the option's text in lower case, with every run of characters
  other than letters and digits written as one `-`, and none at either end: the option
  `Degrees, minutes, seconds` has the id `choice-option-degrees-minutes-seconds`, and `512 MiB` has
  `choice-option-512-mib`.
- An entry of a page or of a list (a detail, a setting, a region, a search result) is one element:
  its visible text is its label and its value, or its lines, joined as 3.4 says.
- Links inside a line of text have no ids: a step finds a link by its text (step 79 with a second
  target).
- A dialog that the platform draws carries its ids all the same, on the dialog and on its buttons.
  What is inside a date or clock dialog is operated by steps 92 and 93, not by ids.
- The column **On** says where the element exists: `all`, `apps` or `web`.
- An implementation MAY add ids of its own by these rules. Scenarios use only the ids listed here.

A test id is, on the web, the attribute `data-testid`; on Android, the element's test tag; on iOS,
its accessibility identifier.

### 10.2 The test ids

Map screen (VIEW-1):

| Test id | Element | Rule | On |
| --- | --- | --- | --- |
| `map-screen` | The map screen | VIEW-1 | all |
| `map` | The map | VIEW-6 | all |
| `overlay-layer` | The `Sun & shade` overlay on the map | OVL-3, OVL-5 | all |
| `crosshair` | The crosshair | VIEW-7 | all |
| `sun-line` | The sun line | INFO-10 | all |
| `sun-symbol` | The sun symbol at the end of the sun line | INFO-10 | all |
| `position-dot` | The position dot | POS-4 | all |
| `position-accuracy` | The dot's accuracy circle | POS-4 | all |
| `coordinates-label` | The search pill | VIEW-10, VIEW-2 | all |
| `coordinates-text` | The coordinates in the search pill | VIEW-10, EARTH-5 | all |
| `settings-button` | The Settings button | VIEW-2, VIEW-10 | all |
| `location-button` | The location button | POS-1 | all |
| `attribution-button` | The attribution button | VIEW-13 | all |
| `overlay-toggle` | The overlay toggle | OVL-1 | all |
| `overlay-option-off` | Its segment `Off` | OVL-1 | all |
| `overlay-option-sun-shade` | Its segment `Sun & shade` | OVL-1 | all |
| `overlay-status-card` | The status card | VIEW-10, OVL-5 | all |
| `overlay-notice` | The overlay's notice in the status card | OVL-2, OVL-6 | all |
| `overlay-legend` | The legend in the attribution card | VIEW-13, OVL-5 | all |
| `legend-shade` | The legend's row `Shade` | OVL-5 | all |
| `legend-shade-swatch` | The swatch of that row | OVL-5, LOOK-1 | all |
| `legend-unknown` | The legend's row `Unknown` | OVL-5 | all |
| `legend-unknown-swatch` | The swatch of that row | OVL-5, LOOK-3 | all |
| `offline-notice` | The offline notice | STATE-2 | all |
| `slowed-notice` | The slowed notice | STATE-2 | web |
| `first-run-hint` | The first-run hint | VIEW-12 | all |
| `first-run-hint-text` | The hint's text | VIEW-12 | all |
| `first-run-hint-got-it` | The hint's button `Got it` | VIEW-12 | all |
| `attribution` | The attribution card | VIEW-13, SRC-2 | all |
| `attribution-map` | The attribution line of the map, in the attribution card or in the first-run hint, whichever shows | SRC-2 | all |
| `attribution-elevation` | The attribution line of the elevation data, in the same place | SRC-2 | all |
| `debug-box` | The debug box | CFG-4 | all |
| `location-notice` | A location notice | POS-2, POS-3 | all |
| `location-notice-action` | The notice's action `Settings` | POS-2 | apps |
| `sun-panel` | The information panel | INFO-3 | all |
| `date-button` | The date chip | INFO-4 | all |
| `selected-time` | The time chip | INFO-4 | all |
| `now-button` | `Now` | INFO-4 | all |
| `sun-state` | The state badge | INFO-7 | all |
| `sunshine-headline` | The headline | INFO-8 | all |
| `time-tape` | The time tape | INFO-5 | all |
| `time-tape-strip` | The tape's strip | INFO-5, INFO-6 | all |
| `time-tape-needle` | The tape's needle | INFO-5 | all |
| `tape-progress` | The progress in the footer | INFO-6 | all |
| `details-toggle` | The `Details` toggle | INFO-3, INFO-9 | all |
| `details` | The details | INFO-9 | all |
| `details-altitude` | The detail `Altitude` | INFO-1, INFO-9 | all |
| `details-day-length` | The detail `Day length` | INFO-9 | all |
| `details-azimuth` | The detail `Azimuth` | INFO-9 | all |
| `details-elevation` | The detail `Elevation` | INFO-9 | all |
| `details-sunrise` | The detail `Sunrise` | INFO-9 | all |
| `details-sunset` | The detail `Sunset` | INFO-9 | all |
| `details-civil-dawn` | The detail `Civil dawn` | INFO-9 | all |
| `details-civil-dusk` | The detail `Civil dusk` | INFO-9 | all |
| `details-whole-day` | The line `Sun above the horizon all day` or `Sun below the horizon all day` | INFO-9 | all |
| `details-time-zone` | The detail `Time zone` | INFO-9 | all |
| `date-dialog` | The date dialog | INFO-4, SITE-4 | all |
| `date-dialog-ok` | Its `OK` | INFO-4 | all |
| `date-dialog-cancel` | Its `Cancel` | INFO-4 | all |
| `time-dialog` | The clock dialog | INFO-4, SITE-4 | all |
| `time-dialog-ok` | Its `OK` | INFO-4 | all |
| `time-dialog-cancel` | Its `Cancel` | INFO-4 | all |

`Settings` page (CFG-1):

| Test id | Element | Rule | On |
| --- | --- | --- | --- |
| `settings-page` | The page | VIEW-1 | all |
| `settings-back` | Its back arrow | VIEW-2 | all |
| `settings-title` | Its title | VIEW-1 | all |
| `settings-offline-maps` | The entry `Offline maps` with its line | REG-2 | apps |
| `settings-section-display` | The heading of the section Display | CFG-1 | all |
| `settings-section-map` | The heading of the section Map | CFG-1 | all |
| `settings-section-calculation` | The heading of the section Calculation | CFG-1 | all |
| `settings-section-storage` | The heading of the section Storage | CFG-1 | all |
| `settings-section-debug` | The heading of the section Debug | CFG-1 | all |
| `settings-section-about` | The heading of the section About | CFG-1 | all |
| `setting-coordinates` | The entry `Coordinates` | CFG-1, CFG-2 | all |
| `setting-keep-screen-on` | The switch `Keep screen on` | CFG-2 | all |
| `setting-start-at` | The entry `Start at` | VIEW-9 | all |
| `setting-start-at-note` | Its note while location access is missing | POS-2 | all |
| `setting-overlay-opacity` | The slider `Overlay opacity` | CFG-1, OVL-5 | all |
| `setting-overlay-opacity-value` | The slider's value | CFG-1 | all |
| `setting-shade-resolution` | The entry `Shade resolution` | OVL-9 | all |
| `setting-custom-resolution` | The entry `Custom resolution` | CFG-1, OVL-9 | all |
| `setting-browsed-limit` | The entry `Browsed tiles limit` | REG-7 | apps |
| `clear-browsed-button` | The button `Clear browsed tiles` | REG-7 | apps |
| `clear-browsed-message` | Its line: the result, or the reason why it is disabled | REG-7 | apps |
| `setting-reuse-searches` | The entry `Reuse searches for` | FIND-5 | all |
| `clear-saved-button` | The button `Clear saved places` | CFG-2 | all |
| `clear-saved-message` | Its line: the result | CFG-2 | all |
| `debug-switch-timings` | The switch `Timings` | CFG-4 | all |
| `debug-switch-tiles` | The switch `Tiles` | CFG-4 | all |
| `debug-switch-day-state` | The switch `Day state` | CFG-4 | all |
| `debug-switch-agreement` | The switch `Agreement check` | CFG-4 | all |
| `about-version` | The About line `Sunshine <version>` | CFG-3 | all |
| `about-licence` | The About line of the licence | CFG-3 | all |
| `about-map-attribution` | The About line of the map's attribution | CFG-3, SRC-2 | all |
| `about-elevation-attribution` | The About line of the elevation data's attribution | CFG-3, SRC-2 | all |
| `about-search-attribution` | The About line of the search's attribution | CFG-3, SRC-2 | all |
| `about-icons` | The About line of the icons | CFG-3 | all |
| `about-font` | The About line of the font | CFG-3 | all |
| `about-open-source-licences` | The entry `Open-source licences` | CFG-3 | all |
| `choice-dialog` | The single-choice dialog of an entry | CFG-1 | all |
| `choice-option-<option>` | One of its options (10.1) | CFG-1 | all |
| `choice-dialog-cancel` | Its `Cancel` | CFG-1 | all |

`Custom resolution` page (OVL-9):

| Test id | Element | Rule | On |
| --- | --- | --- | --- |
| `custom-resolution-page` | The page | VIEW-1 | all |
| `custom-resolution-back` | Its back arrow | VIEW-2 | all |
| `custom-resolution-title` | Its title | VIEW-1 | all |
| `custom-sun-shade-cell` | The slider of the cell size | OVL-9 | all |
| `custom-sun-shade-cell-value` | That slider's value | OVL-9 | all |
| `custom-sun-shade-step` | The slider of the time step | OVL-9 | all |
| `custom-sun-shade-step-value` | That slider's value | OVL-9 | all |

`Offline maps` page (REG-2):

| Test id | Element | Rule | On |
| --- | --- | --- | --- |
| `offline-page` | The page | VIEW-1, REG-2 | apps |
| `offline-back` | Its back arrow | VIEW-2 | apps |
| `offline-title` | Its title | VIEW-1 | apps |
| `download-button` | The button `Download visible area` | REG-3 | apps |
| `download-info` | The button's information line | REG-3 | apps |
| `regions-heading` | The heading `Regions` | REG-2 | apps |
| `no-regions` | `No offline regions yet` | REG-2 | apps |
| `region-<n>` | The n-th region of the list | REG-6 | apps |
| `region-<n>-name` | Its name | REG-6 | apps |
| `region-<n>-status` | Its status line | REG-6 | apps |
| `region-<n>-delete` | Its delete button | REG-6 | apps |
| `delete-dialog` | The confirmation of a deletion | REG-6 | apps |
| `delete-dialog-text` | Its question | REG-6 | apps |
| `delete-dialog-confirm` | Its `Delete` | REG-6 | apps |
| `delete-dialog-cancel` | Its `Cancel` | REG-6 | apps |
| `storage-map` | The storage line of the map tiles | REG-2, KEEP-4 | apps |
| `storage-elevation` | The storage line of the elevation tiles | REG-2, KEEP-4 | apps |

`Search` page (FIND-1):

| Test id | Element | Rule | On |
| --- | --- | --- | --- |
| `search-page` | The page | VIEW-1 | all |
| `search-back` | Its back arrow | VIEW-2 | all |
| `search-field` | The search field | FIND-1 | all |
| `search-clear` | The field's clear button | FIND-1 | all |
| `search-notice` | The notice line | FIND-3 | all |
| `search-none-found` | `No places found` | FIND-3 | all |
| `search-results` | The list of entries | FIND-4 | all |
| `search-result-<n>` | The n-th entry | FIND-4 | all |
| `search-result-<n>-title` | Its title | FIND-4 | all |
| `search-result-<n>-line` | Its second line | FIND-4 | all |
| `search-result-<n>-distance` | Its distance | FIND-4 | all |
| `search-recent-heading` | The heading `Recent` | FIND-8 | all |
| `search-recent-<n>` | The n-th recent entry | FIND-8 | all |
| `search-recent-<n>-title` | Its title | FIND-8 | all |
| `search-recent-<n>-line` | Its second line | FIND-8 | all |
| `search-recent-<n>-distance` | Its distance | FIND-8 | all |
| `search-attribution` | The search attribution at the end of the list | FIND-1, SRC-2 | all |

### 10.3 Readable states

For tests only, each implementation exposes these states under the elements' test ids, without
showing them to the user. The names and the values are the same on every platform.

| Element | State | Values | Rule |
| --- | --- | --- | --- |
| `#time-tape-strip` | `steps` | One entry for each step of the selected day, in order: the step's start as an instant, and its state: `sun`, `shade`, `night`, `unknown` or `not computed`. A step is `night` while the sun's upper edge is at or below 0°, whatever else is known. | INFO-6, CLOCK-4 |
| `#time-tape` | `needle-time` | The exact time under the needle, as an instant with its seconds. | INFO-5 |
| `#time-tape` | `hour-labels` | The hour labels over the whole selected day, in order. | INFO-5 |
| `#sun-line` | `style` | `solid` in sun; `dashed` in shade, at night too; `dotted` when unknown or not computed yet. | INFO-10 |
| `#sun-line` | `azimuth` | The direction in which the line points, in degrees from north, clockwise. | INFO-10 |
| `#sun-line` | `length` | Its length on the screen in pt, from the crosshair to its end. | INFO-10 |
| `#sun-symbol` | `fill` | `sun` (filled Sun) where the badge reads `Sun`; `empty` for `Shade`; `night` (filled Night) for `Night`; `hatched` for `Unknown`; `fog` (filled Fog) for `…`. | INFO-10 |
| `#sun-state` | `state` | The state that the badge's text shows: `sun`, `shade`, `night`, `unknown` or `not computed` for `Sun`, `Shade`, `Night`, `Unknown` or `…`. | INFO-7 |
| `#position-dot` | `age` | `fresh` or `old`. | POS-4 |
| `#location-button` | `symbol` | The name of the symbol shown: `location_searching` or `my_location`. | POS-1 |
| `#location-button` | `icon` | `pulsing` while waiting; `dimmed` while waiting with reduced motion on; `steady` otherwise. | POS-1, LOOK-4 |
| Every icon of the app's own surfaces | `symbol`, `symbol-set` | The name of the symbol shown and its set, `Material Symbols Rounded`. | LOOK-2 |

The location button's state follows from its two states (step 159): idle is `location_searching`
and `steady`, waiting is `location_searching` and `pulsing` or `dimmed`, ready is `my_location` and
`steady`.

How a platform exposes a state, unless its definitions document another form that their test
tooling reads:

| Platform | Form |
| --- | --- |
| Web | The attribute `data-<state>` on the element that carries the test id, e.g. `data-style="dashed"` on the sun line; the `steps` as a JSON list. |
| Android | A semantics property named as the state, on the node that carries the test tag. |
| iOS | In test builds only, an element inside the one that carries the identifier, with the identifier `<test id>.<state>` and the state as its value, which VoiceOver does not read. |

A state that the platform's accessibility already carries for every user (a segment or an option
that is selected, a switch that is on, a control that is disabled, an accessible name or value) is
not listed here: steps 106 to 108 and 185 to 188 read it from the platform.
