# Sunshine — Product Specification

Draft 0.11. What Sunshine does, and how AI agents build its three implementations from this text.

## 0 How to use this spec

From this spec, kept as `spec/SPEC.md`, AI agents generate an Android app, an iOS app and a static website, in one unattended run per platform (PROJ-1, PROJ-7). Q is the product owner. Section 0 says what is binding and gives the project rules; section 9 says how a generation runs and when it is done.

### 0.1 What is binding

| Part | Status |
| --- | --- |
| Sections 0–9, with the examples inside their requirements; Appendices A and B, apart from the informative B.9, with the tables in `spec/testdata/` that Appendix B refers to | Hard requirements |
| The approved cases in `spec/cases/` (TEST-4) | Tests that decide (PROJ-2) |
| Appendix C: implementation notes (approaches that worked, their measured costs, rejected approaches, pitfalls) and a recommended way of working (C.8) | Informative, never a requirement |

An item belongs in Appendix C if replacing it leaves the app's outside behaviour the same. This test applies to every section, 0, 4, 5 and 9 included; for the process of sections 0 and 9, replacing the item must also leave the product owner's control points, the tests that decide and the safety of the unattended run the same. Where a platform section (6–8) differs from the common sections, it applies on its platform. Where a requirement's text and one of its examples disagree, the example applies, and the disagreement is reported as a contradiction (PROJ-6). Where section 9 seems to differ from sections 0–8, sections 0–8 decide.

### 0.2 Conventions

- **Requirement ids.** A requirement starts with a bold id and title, such as **HOR-6 Incomplete horizon: lower bound.**, and is cited by its id, such as (HOR-6). Ids are stable; a removed requirement's id is retired and never reused.
- **Keywords.** MUST, MUST NOT, SHOULD and MAY are used as in RFC 2119.
- **Platform scope.** "(apps only)" marks a requirement that applies to Android and iOS but not to the website, and "(website only)" one that applies to the website alone. A sentence starting "Web:" states what the website does instead.
- **Texts.** Text shown to the user is written in backticks and is shown exactly as written, punctuation included (DOM-34); a native dialog of the platform may show it in the platform's letter case (UI-36).
- **Test ids.** UI-49 lists every test id.
- **Units, formats and tolerances.** As DOM-31 to DOM-35 define.

### 0.3 Project rules

**PROJ-1 Spec first.** This spec is the source of truth. It stands alone: complete, consistent, and without reference to any implementation. Everything else in the repository follows from it.

**PROJ-2 Tests decide.** The scenarios (TEST-1) and the cases (TEST-4) decide whether an implementation is correct. The product owner approves the cases before a generation by merging them into `main`, and approves scenarios, and cases that a generation adds, by merging the pull request that adds them. Where an OpenSpec requirement, a scenario or a case disagrees with this spec, the spec applies and the code follows it. An approved test then fails, the generation report names the conflict, quoting the rule and giving the computed and the expected values, and the generation ends with that check red.

**PROJ-3 Review scope.** The product owner reviews this spec, the scenarios, the cases and the trust-critical files, and does not deeply review other code. The trust-critical files are the CI configuration; the local check script and every check script; whatever produces the runnable copies of the scenarios (TEST-1); the scenario check, the rule check, the lock and the report check (TEST-1, TEST-2, TEST-5, TEST-7); `openspec/STEPS.md` and each platform's step definitions; each platform's case runner with its comparison of values and tolerances; the code that writes the test report; the permissions of agents (`.claude/settings.json` and the session hook); and the build files that pin tools and dependencies. `docs/trust-critical-files.md` names their paths (PROJ-12).

**PROJ-4 Ownership.** Agents own the code and its internal design and maintain it long term. They choose each implementation's languages, frameworks, libraries and architecture freely, as long as it meets every hard requirement; the data sources of Appendix A are fixed product decisions, not technology choices. The product owner can overrule any design choice.

**PROJ-5 Merge.** Only the product owner merges into `main`. Agents push branches, never `main`, open pull requests, and never merge a pull request.

**PROJ-6 Gaps.** Agents never change this spec, `spec/testdata/` or an approved case. Where the spec lacks something, is unclear or contradicts itself, the agent takes the reading that best fits the rest of the spec and the spirit of the app (section 1), and goes on; a detail that the spec leaves to the agent (PROJ-14) is no gap. Where the spec says nothing about a detail within a rule's bounds, or where a gap is rare and no contradiction, the agent decides it itself and records the decision as PROJ-14 and 9.5 say; it is then a detail left to the agent. Only a contradiction and an everyday gap, one that a user in the product's area (section 1) meets in normal use, go to the product owner: the agent records each, with the reading and every test that pins the reading, in the generation report, or in the pull request of a later change. The product owner decides them and changes the spec.

**PROJ-7 One platform per generation.** Each implementation is generated on its own, in one run (section 9), which does not read the code of another platform; it may read another platform's documents (PROJ-12). The platforms share this spec, the cases, the scenarios with their step vocabulary, and the checks. Decisions that a user could notice, recorded by an earlier generation in `docs/implementation-overview.md` (PROJ-14), bind the generations of the other platforms unless this spec says otherwise; a later generation's report lists any that it could not follow.

**PROJ-8 Rebuild.** This spec, the pinned test data and the approved cases are the full spec of the three implementations: an agent can rebuild any of them from these alone, with the approved scenarios and the decisions that PROJ-7 makes binding as further input. A rebuild, of one platform or all three, happens only when the product owner asks, at any time (9.8).

**PROJ-9 Later revisions.** After a generation, a revision of this spec reaches each implementation through one OpenSpec change per platform, made without supervision: the product owner's merge of the revision is the approval. The change's proposal names the commit of `spec/SPEC.md` that it implements. Its first step, before any code, updates the requirements and scenarios of the new and changed rules as TEST-3 says; a rebuild after such a revision starts with the same step.

**PROJ-10 Language.** This spec, the scenarios, documents, code and comments are in English, and so is the interface (UI-48).

**PROJ-11 Pull request after a local check.** CI runs at least on every pull request and on `main`; further triggers, such as pushes to the agent's branches, are the agent's (GitHub starts a job by hand only from a workflow that the default branch holds), within the CI minutes that the budget of the run allows (9.9). One script runs locally every check that CI runs. An agent opens a pull request, or pushes to a branch that has one, only when that script passes for the platforms the change touches. A branch without a pull request can be pushed at any time, and should be pushed often. In a generation, the agent opens the pull request only at the end; a spec probe opens none (9.3).

**PROJ-12 Documents for the product owner.** Each generation writes or updates, in `docs/`, documents that tell the product owner how to build, install, run and test each implementation, read the test report and run the manual checks. Three of them have fixed names:

- `implementation-overview.md`: the parts of each implementation, how data flows through them, where each part is in the repository, and the delegated details that a user could notice (PROJ-14), with a heading for each platform;
- `trust-critical-files.md`: the paths of the trust-critical files (PROJ-3);
- `manual-checks.md`: the manual checks (TEST-8).

The agent chooses the other files and their layout, and links them all from one index. A change that alters the behaviour or the structure of an implementation updates them in the same pull request.

**PROJ-13 Outcomes, not means.** Where a requirement states a result, a bound, a budget or a property, how the implementation reaches it is the agent's choice (PROJ-4): algorithms, data structures, caches and their eviction, scheduling and threads, tuning constants, layout arithmetic and styling. A SHOULD that names a means is advice; the result it serves is the requirement. Appendix C describes means that worked.

**PROJ-14 Delegated details.** A detail that this spec leaves to the agent, within the bounds a requirement states, is the agent's decision: it is kept consistent within the implementation and, where a user could notice it, described in `docs/implementation-overview.md`. It is not a gap (PROJ-6) and no reason to generate again (9.1). Scenarios and cases test it only through the requirement's bounds and properties, never through a value the agent chose.

### 0.4 Tests

**TEST-1 Scenarios.** Behaviour is tested by scenarios in Gherkin (Given, When, Then), in English, in the OpenSpec specs under `openspec/specs/`. They use one fixed vocabulary of steps, `openspec/STEPS.md`, which all three platforms implement. The scenarios that run are exactly those in `openspec/specs/`: the scenario check fails when a runnable copy of a scenario is missing, extra or different. Whatever produces the runnable copies is trust-critical (PROJ-3).

**TEST-2 Every rule has a requirement.** Each rule of sections 1–8 and of Appendix A has at least one requirement in `openspec/specs/` whose name starts with the rule's id, such as `### Requirement: HOR-6 Incomplete horizon: lower bound`; a long rule becomes several. The specs pass OpenSpec's strict validation. Each requirement has at least one scenario (a behaviour scenario, a case scenario of TEST-4 or a manual check of TEST-8), and each example of a rule is the basis of at least one scenario. A scenario tests a detail that the rule leaves to the agent only through the rule's bounds and properties (PROJ-14). A check fails when a rule has no requirement, or when a requirement's name starts with an id that this spec does not have. The rules of sections 0 and 9 are checked by the checks they define and by the product owner's review, not by requirements.

**TEST-3 Who writes the scenarios.** The requirements and scenarios are written from this spec alone, by an agent that has not seen any implementation, before any code is written; the first generation writes them for all three platforms. Each scenario states the platforms it runs on, following its requirement's platform scope: `@android`, `@ios`, `@web`, in the form that `openspec/STEPS.md` defines; the rule check fails a scenario without platforms. Later generations take the approved scenarios as input and do not change them, except that the scenarios of rules changed since their approval are updated first (PROJ-9) and approved again (PROJ-2). A generation can add scenarios of its own.

**TEST-4 Cases.** Calculations are tested by cases, not by behaviour scenarios. A case is a folder of `spec/cases/` in the format that `spec/cases/README.md` defines, with the kinds and the fields of their input, expected values and tolerances. A case's `NOTES.md` says where its oracle comes from. Before the first generation, an agent that takes no part in a generation writes, from Appendix B and the rules alone, `spec/cases/README.md` and one or more cases for each reference value of Appendix B except the informative B.9; a second agent checks them. B.9 runs as a smoke test whose results the generation report lists (9.5). A requirement about a calculation names the cases that prove it, with one case scenario for each:

```gherkin
Given the case `ref-60`
When the case runs
Then the result of the case is as expected
```

Each platform's case runner reads every case of its platform in `spec/cases/` and `spec/extra-cases/`, computes the kind's result with the same code that the app uses, not with a copy, and compares each value within the tolerance that the case gives, and no other. A runner MAY replace the elevation source, the sun position, the horizon profile and the device's time zone with those that the case's input gives. Each case starts with empty tile caches. A case of a kind that the runner does not know fails. A generation can add cases in `spec/extra-cases/`, in the format that `spec/cases/README.md` defines, with one of its kinds and a name that cannot clash with an approved case; a new kind is proposed in the generation report instead. A second agent that did not write an added case checks it against this spec. After the merge, a small follow-up change moves the added cases unchanged into `spec/cases/`.

**TEST-5 Expected results are locked.** CI never updates a case or this spec. A CI job compares each pull request with its base branch (`main`, or the branch that the product owner names for a generation), and fails and names the files when:

- `spec/SPEC.md` changes, or a file in `spec/testdata/` or `spec/cases/` is added, changed or deleted;
- a file in `spec/extra-cases/` is changed or deleted, or is added to a case that exists.

A new case in `spec/extra-cases/` does not fail the job. A case that moves unchanged from `spec/extra-cases/<name>/` to `spec/cases/<name>/` (same name, same set of files, same content of every file) is no change; the job passes it and names it. The job has no way to accept a change and is not a required status check: a change of the spec or a case by the product owner fails it too, and the product owner merges knowing it. Expected values inside scenarios are not locked by this job; the product owner sees them in the diff of the specs.

**TEST-6 Hermetic tests.** Tests make no request to a live server. Network, clock, the device's location and time zone, and terrain data are simulated as the scenario states, and so is the horizon profile of every location where a scenario states it. A scenario's simulated terrain reaches the app as elevation tiles: a tile that holds a position without a height is unavailable as a whole. The simulated clock drives every wait, age, window and timeout of the app; the durations of the app's own work, which the timing tests (PERF-1) and `Timings` (DEBUG-4) measure, are real time. `openspec/STEPS.md` defines how each step that waits moves the simulated clock, also while a request limit (WEB-22) or a server's pause (NET-11) holds a request back, and when a request sent during a jump of the clock counts as sent. Tests on real terrain read the pinned tiles in `spec/testdata/` and never the network.

**TEST-7 Every test runs.** On each platform, every scenario and every case of that platform runs as an automated test, apart from the manual checks. Steps, values and tolerances are used exactly as written; a test MUST NOT loosen a tolerance, change an expected value or skip a step. Each run writes a report that lists every scenario and case of its platform with its result. A report check compares each report with the platform's scenarios in `openspec/specs/` and its cases in `spec/cases/` and `spec/extra-cases/`, and fails on any entry that is missing, extra, skipped, pending or marked as expected to fail. Every test program of an implementation is run by a check that CI runs; a test that no check runs does not count.

**TEST-8 Manual checks.** A scenario whose name starts with `Manual check:` is a manual check: it states its steps and its expected result, for the product owner to run on a device. The device budgets of PERF-1 are manual checks. `docs/manual-checks.md` lists every manual check with the requirement it covers; a check fails when the list does not match the specs.

### 0.5 Where things live

One repository holds all three implementations:

| Path | Holds | Who changes it |
| --- | --- | --- |
| `spec/SPEC.md` | This spec | The product owner |
| `spec/testdata/` | The pinned elevation tiles of Appendix B with their `ATTRIBUTION.md`, and the tables that Appendix B refers to | The product owner |
| `spec/cases/` | The approved cases and their `README.md` (TEST-4) | The product owner, by merge |
| `spec/extra-cases/` | Cases that a generation adds, until they move to `spec/cases/` | A generation adds; nobody changes |
| `openspec/` | The specs with requirements and scenarios, `STEPS.md` and the changes | Agents (approval: PROJ-2) |
| `android/`, `ios/`, `web/` | One implementation each, with its build, tests, case runner and test report | Agents |
| `docs/` | The documents of PROJ-12 and the generation reports | Agents |

The agent chooses where the checks, run locally and in CI, and the progress record of a run (9.9) live; `docs/trust-critical-files.md` names the checks (PROJ-3).

CI builds and tests each implementation it can build and runs the checks of section 0 on every pull request. The iOS app needs a macOS build machine; where CI has none, the iOS build and tests run on the product owner's Mac.

## 1 Product

Sunshine shows where and when the sun actually shines, with mountains and valleys taken into account. Most sun apps give the astronomical sunrise, which assumes a flat horizon; in an Alpine valley the sun may appear hours later. Sunshine traces the real terrain horizon from elevation data and tells the user when the sun clears it.

### 1.1 Users and core value

The users are hikers planning trips in the Alps. The app works wherever its data sources have coverage, but is designed and tested for the Alps.

### 1.2 Principles

**PROD-6 Clear sky, bare ground.** "Sun" means the sun's direct light under a clear sky, blocked only by terrain. Clouds, weather, buildings and trees are not considered.

### 1.3 Non-goals

- Sharing.
- Routes, tracks, waypoints, bookmarks.
- Notifications other than the progress of a region download.

## 2 Domain and definitions

This section defines the terms, quantities and conventions that the other sections use. They may add detail to a term, never another meaning; where one seems to differ, this section applies, and the difference is a contradiction (PROJ-6).

### 2.1 Positions and the earth model

**DOM-1 Coordinates.** Every position the app takes, stores, computes with, shows or sends MUST be a WGS84 latitude φ and longitude λ in decimal degrees, north and east positive, latitude from −90° to 90°, longitude from −180° to 180°. Swiss grid LV95 is only a display and input format: it MUST be converted with swisstopo's approximate formulas (WGS84 → LV95 in MAP-10, LV95 → WGS84 in SRCH-24) and exists only within its area of use, 45.81° to 47.81° N and 5.95° to 10.50° E, bounds included (REF-72 to REF-79). Heights are metres above sea level as the elevation data gives them (DOM-8).

**DOM-2 Web-Mercator latitude limit.** The map, every tile and every computation on tiles MUST be limited to latitudes from −85.0511287798° to 85.0511287798°, where Web Mercator's square world ends. Beyond it, no elevation tile is requested, and ELEV-6, SRCH-11, SRCH-23, OFF-9 and OFF-10 apply. The map's centre MUST stay within the limit: a centre beyond it, such as a stored last view's (DOM-14), is moved to the nearest latitude within it, at the same zoom. The view's edges MAY reach beyond the limit, where no tile is shown.

**DOM-3 Earth model.** Every distance, direction and curvature computation MUST use a sphere of radius R = 6371 km:

- ground distance between two positions: the great-circle distance (haversine formula; SRCH-15; REF-80);
- the line from a position in azimuth A: the great circle that leaves it with initial bearing A (HOR-3);
- the drop of the terrain line of sight over ground distance d: d² · (1 − k) / (2R), with the terrain refraction coefficient k = 0.13, so (1 − k) / (2R) = 0.87 / (2R) ≈ 6.83 × 10⁻⁸ m⁻¹ (HOR-3). This k concerns lines of sight to terrain only; the sun's refraction is DOM-21.

**DOM-4 Default location.** The default location, the Alps overview, MUST be the map centre 46.8182° N, 8.2275° E at map zoom 10. The map shows it as MAP-5 specifies.

Places used in examples (informative; the device's time zone is Europe/Zurich unless the table or the example names another):

| Place | Latitude | Longitude | Zone in examples |
| --- | --- | --- | --- |
| Interlaken (Höhematte) | 46.6863° N | 7.8632° E | Europe/Zurich |
| Lauterbrunnen | 46.5935° N | 7.9091° E | Europe/Zurich |
| Grindelwald | 46.6242° N | 8.0414° E | Europe/Zurich |
| Mürren | 46.5590° N | 7.8920° E | Europe/Zurich |
| Kleine Scheidegg | 46.5853° N | 7.9610° E | Europe/Zurich |
| Bern | 46.9480° N | 7.4474° E | Europe/Zurich |
| Eiger (OpenStreetMap node) | 46.57763° N | 8.00547° E | Europe/Zurich |
| Viganella church | 46.0519° N | 8.1939° E | Europe/Rome |
| Bristen | 46.76943° N | 8.69181° E | Europe/Zurich |
| Vicosoprano | 46.35074° N | 9.62165° E | Europe/Zurich |
| Rattenberg centre | 47.43988° N | 11.89411° E | Europe/Vienna |
| Rjukan | 59.8787° N | 8.5942° E | Europe/Oslo |
| Longyearbyen | 78.2232° N | 15.6267° E | Europe/Oslo |
| Tromsø | 69.6492° N | 18.9553° E | Europe/Oslo |

### 2.2 Map zoom, tiles and elevation data

**DOM-5 Map zoom.** The map zoom z MUST be defined by the width of the world: at map zoom z the whole Web-Mercator world map is 512 · 2^z pt wide. It ranges from 5 to 17 inclusive, fractional values allowed (MAP-1). Every map zoom in this specification (limits, thresholds such as "zoom 11 or more", stored views, examples, reference values) MUST use this definition. At map zoom z and latitude φ, 1 pt is 360° / (512 · 2^z) of longitude and 2π · R · cos φ / (512 · 2^z) on the ground (REF-57).

Example:

- Map zoom 12: 100 pt along a parallel are 360° / (512 · 2^12) · 100 = 0.01717° of longitude.

**DOM-6 Tiles and tile keys.** A tile MUST be addressed by its key n/x/y: at tile zoom n the Web-Mercator world is divided into 2^n × 2^n square tiles; column x counts eastwards from 0 at 180° W, row y southwards from 0 at the northern latitude limit, both up to 2^n − 1. The tile that contains a position has

- x = ⌊(λ + 180°) / 360° · 2^n⌋ and
- y = ⌊(1 − ln(tan φ + 1 / cos φ) / π) / 2 · 2^n⌋,

so a position on a tile border belongs to the tile east or south of it. Columns wrap around the 180° meridian: column 2^n is column 0 (REF-27). Map tiles (DOM-7) and elevation tiles (DEM tiles, DOM-8) share these keys; their servers, requests and sizes are in Appendix A.

**DOM-7 Map tile zoom.** At map zoom z the map MUST show OpenTopoMap tiles of tile zoom min(17, round(z + 1)), rounded half up (DOM-33), so tile zooms 6 to 17: a 256 px tile of tile zoom n is drawn 256 pt wide at map zoom n − 1, and from map zoom 16.5 up the zoom-17 tiles are drawn enlarged. While a tile of that tile zoom loads, an enlarged tile of a lower tile zoom MAY stand in for it (MAP-11). Map zoom, map tile zoom and DEM zoom (DOM-8) are three different numbers; the DEM zoom does not follow the map zoom, except for the overlay's near field (z\_v, DOM-9).

Example:

- Map zoom 10 → tile zoom 11; 12.4 → 13; 5 → 6; 17 → the zoom-17 tiles at twice their size.

**DOM-8 Elevation data (DEM).** Ground heights MUST come only from Mapterhorn's Terrarium-encoded elevation tiles (Appendix A, ELEV-1), at DEM zooms 10 to 14:

- the height of a pixel, in metres, is R × 256 + G + B / 256 − 32768, from the pixel's exact colour values (ELEV-2);
- each pixel holds the height at its centre. At DEM zoom n, with N = S · 2^n and S the tile's width in px (512; 2 for REF-26's synthetic tile), a position lies at the global pixel coordinates x = (λ + 180) / 360 · N − 0.5 and y = (1 − ln(tan φ + 1 / cos φ) / π) / 2 · N − 0.5 (φ and λ in degrees, radians inside tan and cos). Its height is the bilinear interpolation of the four pixel centres around it, the columns ⌊x⌋ and ⌊x⌋ + 1 and the rows ⌊y⌋ and ⌊y⌋ + 1, weighted by the fractional parts of x and y; they can lie in up to four tiles, and columns wrap around the 180° meridian (ELEV-5).

A 404 answer means the tile is not published (DOM-10, ELEV-4). Which DEM zoom serves which use is in ELEV-5 (the altitude), HOR-2 (the eye), HOR-4 (terrain by distance) and SHADE-3 (cells), with the fallback of ELEV-4. Reference values: REF-25 to REF-27, REF-42.

**DOM-9 Ground heights.** Three ground heights MUST be kept apart; on slopes they differ by metres:

| Name | Where | DEM zoom | Defined in |
| --- | --- | --- | --- |
| altitude | the crosshair; shown in the details | 12 | ELEV-5, ELEV-7 |
| eye height | an observer of the point horizon: the ground + 1.7 m | 14, with the fallback of ELEV-4 | HOR-2 |
| sample-point ground | an overlay cell's sample point; its eye is 1.7 m above it | z\_v = min(14, ⌊map zoom⌋ + 2) of the computed area | SHADE-3 |

A ground height that cannot be determined is unknown (ELEV-6).

**DOM-10 Tile states.** For one need, a tile MUST be in exactly one of these states:

| State | Meaning |
| --- | --- |
| held | already read and decoded by the running app |
| stored | kept on the device but not held (apps only; on the web, in the browser's cache) |
| cold | only on the network |
| not published | the server answered 404; at DEM zoom 13 or 14 the coarser zoom replaces it, at 12 or coarser the tile is unavailable |
| unavailable | cannot be obtained now: not stored and no network, a failed request (NET-9), an undecodable file, or a 404 at DEM zoom 12 or coarser |

### 2.3 Map view and selected location

**DOM-11 Selected location.** The selected location MUST be the geographic centre of the map view: the camera's centre, at the centre of the whole map including the parts behind system bars and cutouts, not of the safe area (UI-10). The crosshair marks it. Every value "at the crosshair" or "of the selected location" refers to it, including the search's bias, distances and order. It changes only when the camera moves: drag, pinch, double tap (MAP-1), tap to centre (MAP-8), centring on the position (LOC-13), the start view (MAP-5) and a chosen search result (SRCH-27).

**DOM-12 Camera at rest.** The camera MUST count as at rest once no gesture, fling or animation moves it any more, at the latest 300 ms after its last move (e.g. at the map component's signal that the camera has stopped; a signal that also waits for tiles to load can come later than 300 ms). The coordinates, the sun's position and events, the sun line and the altitude follow every camera move without waiting for the camera to rest; each displayed frame shows their latest computed values (MAP-9, SUN-10, ELEV-7). The horizon and the sun periods (HOR-10), the strip's source (TIME-16) and the overlay (SHADE-11) are computed only for a camera at rest: while the camera moves, none of them starts and no elevation tile is requested for them.

**DOM-13 Visible area.** The visible area MUST be the whole map view at the current centre, map zoom and size W × H pt, including the parts under the panel, the buttons, the labels and the cards (SHADE-1, OFF-6). As a geographic rectangle, its south and north edges are the smallest and the largest latitude of the view's four corners, its west and east edges the smallest and the largest longitude, counted continuously from the centre's longitude, not wrapped at the 180° meridian. The computed area is the visible area a `Sun & shade` day was computed for; its centre is the reference point whose sun position decides that day's cells (SHADE-2). Two visible areas are the same only when their centre, map zoom and size are identical (SHADE-13).

Example:

- A 400 × 850 pt view at map zoom 11 centred on Lauterbrunnen → 46.4931–46.6937° N, 7.8404–7.9778° E (±0.0001°).

**DOM-14 Last view.** The last view MUST be the map centre and map zoom, and nothing else, stored as MAP-6 specifies. A stored last view counts as missing when it is incomplete or has a latitude outside −90° to 90°, a longitude outside −180° to 180° or a map zoom outside 5 to 17 (SET-19).

### 2.4 Time

**DOM-15 Time zone.** Every time the app shows and every time the user enters MUST be a wall-clock time of the device's time zone as it is when the app starts, i.e. when the map screen is first created; a later change of the device's zone takes effect at the next launch. Times MUST NOT be converted to the zone of the selected location. On the web, the device's zone is the browser's. The zone's IANA identifier, e.g. `Europe/Zurich`, MUST be shown in the panel's details (SUN-7).

**DOM-16 Selected time and date.** The selected time MUST be one instant, shown as a wall-clock date and time to the minute in the device's zone; the selected date is its wall-clock date. At launch it is the current time truncated to the minute; it is kept while the app runs and never across launches (TIME-4). A wall-clock time that the zone skips (spring-forward gap) moves forward by the length of the gap; one that occurs twice (fall-back day) means its first occurrence, before the clocks go back (TIME-5, TIME-7). Confirming the clock dialog unchanged with `OK` sets no wall-clock time: it keeps the selected instant, also a second occurrence (TIME-7).

**DOM-17 Selected day.** The selected day MUST be the interval from 00:00 of the selected date in the device's zone up to, but not including, 00:00 of the next date, on the real timeline: 24 h long, 23 h or 25 h on a daylight-saving transition day, other lengths where a zone's transitions differ (REF-22). A 00:00 that the zone skips is resolved as DOM-16 says. Every per-day result uses exactly this window: the sun events and the day length (SUN-4, SUN-5), the sun periods (PSUN-6) and the steps (DOM-19).

**DOM-18 UTC offsets in texts.** An offset MUST be written `UTC` when it is zero, else `UTC+H`, `UTC-H`, `UTC+H:MM` or `UTC-H:MM`, hours without a leading zero and minutes as two digits. An offset with seconds, as some zones had before 1972, is rounded to whole minutes, half away from zero (DOM-33): −0:44:30 → `UTC-0:45`. An offset is shown only where TIME-2, SUN-8 and PSUN-9 specify.

**DOM-19 Steps of a day.** A step size s MUST be one of 5, 10, 15, 20 or 30 min. Step k of the selected day is the instant k · s after the day's start on the real timeline, for every whole k ≥ 0 with k · s below the day's length; on days of 23, 24 or 25 h, as every allowed s divides each of these lengths, the last step is one step before the next midnight (REF-22).

Two step sizes exist side by side: the time tape's (TIME-8) and the `Sun & shade` step of the shade resolution (SHADE-15). A time is rounded to a step by real time elapsed since the day's start: to the nearest step, a time exactly halfway to the later step, a time after the last step to the last step (TIME-13).

Example:

- Europe/Zurich, 2025-03-30, step 10 min: after 01:50 UTC+1 comes 03:00 UTC+2; 03:04 UTC+2 rounds to 03:00 UTC+2.

### 2.5 The sun

**DOM-20 Sun position.** For a position and an instant, the sun position MUST consist of

- the azimuth: the compass direction of the sun's centre, 0° = north, clockwise, in \[0°, 360°);
- the geometric elevation h: the angle of the sun's centre above the astronomical horizon, without refraction;

for an observer at sea level, ignoring terrain, within ±0.2° in azimuth and ±0.1° in elevation of the NOAA solar position algorithm (SUN-1; REF-1 to REF-5). It needs no data and no network.

**DOM-21 Apparent elevation.** The apparent elevation MUST be h + R(h) while h is above 0°, and exactly h while h is at or below 0°, with Sæmundsson's refraction in degrees R(h) = 1.02 / tan(h + 10.3 / (h + 5.11)) / 60, h and the tangent's argument in degrees; tolerance ±0.1° (REF-1 to REF-5). The elevation shown, and the elevation every terrain comparison uses (PSUN-2, SHADE-4), MUST be the apparent elevation. It jumps by R(0°) = 0.483° (±0.001°) where h crosses 0°, a decided limitation (PSUN-5).

**DOM-22 Upper edge.** The sun's upper edge MUST have the elevation apparent elevation + 0.266° (the sun's angular radius) and the azimuth of the sun's centre. Sunshine MUST be decided by the upper edge everywhere: at the crosshair (PSUN-2), in overlay cells (SHADE-2) and for night (DOM-23).

**DOM-23 Sun thresholds.** Four thresholds MUST be applied as defined here, each under its own name, and MUST NOT be confused:

| Name | Holds when | Used by |
| --- | --- | --- |
| above the horizon (below: otherwise) | the geometric elevation of the centre is at or above −0.833° (the upper edge on a sea-level mathematical horizon, with standard refraction) | the criterion of sunrise and sunset, so it changes exactly at them (SUN-4); day length (SUN-5) |
| civil twilight | the centre crosses −6° geometric | civil dawn and civil dusk (SUN-4) |
| night | the upper edge is at or below 0°, i.e. the apparent elevation of the centre is at or below −0.266° | the strip (TIME-14), PSUN-7, the state badge's `Night` (SUN-6) |
| overlay night step | the upper edge at the computed area's reference point is below −3.5° | SHADE-5, DEBUG-4; the dashed sun line and the `Night` badge while the crosshair's state is unknown or not computed yet (SUN-9, SUN-6) |

Shade at an instant that is not night is terrain shade. Where the app tells them apart (the strip, TIME-14), night takes precedence over the sunshine state. Where the terrain horizon lies below 0°, e.g. on a summit, the upper edge can be above the horizon and at or below 0°: such an instant is night on the strip while its sunshine state is sun, and a sun period of the headline (PSUN-6, PSUN-9) can include it. This is accepted. Reference values: REF-4 to REF-7, REF-58, REF-64.

Example:

- Interlaken, 2025-12-21, a complete horizon of −1.0° in every direction; an instant with the upper edge at −0.5° → night on the strip; sunshine state sun, inside the headline's sun period.

### 2.6 Horizon and sunshine

**DOM-24 Horizon angle.** The horizon angle at azimuth A MUST be the largest elevation angle α = atan((h − h\_eye − d² · (1 − k) / (2R)) / d) of the terrain along the great circle that leaves the observer in azimuth A, from 5 m to 150 km, h taken from the DEM zoom for its distance d and h\_eye being the eye height (HOR-1 to HOR-4). The point horizon (the horizon profile) holds it on HOR-1's azimuth grid. A cell's horizon is the same angle in the one direction of the sun, with the data zooms of SHADE-3. The horizon depends on the place only, never on the date or time. Reference values: REF-43 to REF-45.

**DOM-25 Complete and incomplete horizons.** Where terrain data along a direction is unavailable, the horizon MUST carry bounds instead of a default (HOR-6, HOR-7, SHADE-4):

- lower bound: the largest α of the available terrain, including terrain beyond the gap;
- upper bound: the largest angle at which terrain rising to the height bound H could appear at the distance of the nearest gap or beyond, with H = 4810 m where the observer lies at latitudes 35° N to 72° N and longitudes 25° W to 35° E, bounds included, and H = 8849 m elsewhere;
- complete: no gap, or an upper bound at or below the lower bound; then angle, lower and upper bound are equal.

Between two neighbouring grid azimuths of a profile (HOR-1; the last and 0° are neighbours), the angle and the lower bound are interpolated linearly, the horizon is complete only if both neighbours are, and the upper bound is the larger of the two neighbours' upper bounds; at a grid azimuth only its own values count. Reference values: REF-47 to REF-52.

**DOM-26 Sunshine state.** At an instant, a place's sunshine state MUST be

- sun: the upper edge is above the horizon angle where the horizon is complete, or above the upper bound;
- shade: the upper edge is at or below the horizon angle, or at or below the lower bound where the horizon is incomplete;
- unknown: the horizon is incomplete and the upper edge is above its lower bound and at or below its upper bound; and at every instant when the place's ground height is unknown.

This one rule decides the crosshair (PSUN-2) and every cell (SHADE-4). "Not computed yet" and `…` are display states: the value is not known yet, which differs from unknown. Night (DOM-23) is the only state known without terrain. Reference values: REF-50, REF-51.

### 2.7 Cells

**DOM-28 Cells and shade resolution.** A cell MUST be a square of the map whose side is a number of pt on screen, so that its size on the ground depends on the map zoom and the latitude (DOM-5). Its state is decided at one sample point and applies to the whole cell. The shade resolution sets the cell side and the step of the overlay (SHADE-15, SET-11); the cells of `Sun & shade` are those of SHADE-1.

### 2.8 Network, storage and sessions

**DOM-29 Online and offline.** The device MUST count as online while it has a working internet connection; a connected network without internet access counts as offline. On the web, online and offline are what the browser reports. "The network returns" is the change from offline to online. These meanings apply in every section, also to resuming downloads (OFF-16).

**DOM-30 Kept values and launches.**

- Kept while the app runs: kept across screen rotation, visits to pages and returns from the background, but not across launches.
- Kept (stored): kept in the app's persistent storage across restarts, updates and device restarts, and not removed when the cache is cleared (STORE-1); on the web, in the browser's storage for the site until the user clears the site's data.
- A launch: a start of the app by the user that is not a restoration by the platform (UI-7, UI-8); on the web, every page load.
- Going to the background: the app leaving the screen (home, another app, screen off); on the web, the page becoming hidden or being closed.

### 2.9 Units, formats and rounding

**DOM-31 Units.**

| Quantity | Unit |
| --- | --- |
| sizes on screen | pt, independent of pixel density: dp on Android, pt on iOS, CSS px on the web; a text that shows a size says `pt` on every platform |
| text sizes | pt at the default text size (UI-47) |
| angles | degrees; azimuth 0° = north, clockwise |
| distances and heights | m, km |
| durations | ms, s, min, h |
| data sizes | MiB = 1 048 576 bytes (STORE-3); tile sizes as KiB or MB where stated |
| colours | #RRGGBB opaque; #AARRGGBB with the alpha first |

These are the units of the spec's quantities. A text in backticks carries its own units and is shown as written (0.2), for example `7 days`.

**DOM-32 Locale-independent formats.** Every number, date and time the app shows MUST look the same whatever the device's language and region, except inside the platform's own pickers and dialogs (UI-48):

- ASCII digits and a dot as decimal separator;
- no thousands separator, except the apostrophe `'` (U+0027) between groups of LV95 metres;
- a hyphen-minus `-` before negative values, and never `-0`: a value that rounds to zero is shown without sign, and a hemisphere letter comes from the rounded value;
- a space between a number and its unit, `%` included (`568 m`, `25 %`), except `°`, `′` and `″`, which follow the number directly;
- times as 24-hour `HH:mm` with leading zeros; dates as each section specifies.

**DOM-33 Rounding.** Each section names one of these rules, which MUST be applied as defined:

| Rule | Definition |
| --- | --- |
| half up | ⌊x + 0.5⌋ at the given precision: halves go towards +∞ |
| half away from zero | halves go away from 0 |
| nearest minute | 30 s and more round up, applied to the exact instant, never to a time first rounded to the second |
| down | ⌊x⌋ (truncation) |
| up | ⌈x⌉ |

Where a rule rounds or selects to the nearest value without naming a direction for halves, an exact tie of a continuous value MAY go either way; no example or test depends on such a tie. A number is rounded as the decimal it stands for, as typed or as the shortest decimal that reads back as the same binary value, so that a decimal tie goes the way the rule names. Times are rounded or truncated, as their rule says, to minutes of the wall clock in the device's zone, also where its offset has seconds.

**DOM-34 Special characters.** Texts MUST use exactly these characters where the sections show them:

| Character | Code point | Used in |
| --- | --- | --- |
| `°` | U+00B0 | angles, coordinates |
| `′`, `″` | U+2032, U+2033 | DMS coordinates (accepted input: SRCH-22) |
| `'` | U+0027 | LV95 thousands separator |
| `·` | U+00B7, with a space on each side | search notices and second lines, region status lines |
| `–` | U+2013 | sun periods; a debug value not yet known |
| `…` | U+2026 | a value or result being computed or requested |
| `×` | U+00D7 | the download estimate, debug areas |

**DOM-35 Examples, tolerances and budgets.** A number followed by (±x), in a rule or an example, MUST be met within x. In an example, a number or a text without a tolerance MUST match exactly, with two exceptions: a value that depends on a detail left to the agent is met within that detail's bounds (PROJ-14); and in drawn output, unless a tolerance is stated, a position or a size MUST be met within ±0.5 pt and the colour of an anti-aliased, blurred or translucent pixel within ±8 per channel. Tests of drawn output check properties (order, inside or outside, no overlap) where they can. "(verified: `oracle`)" marks a value checked against an independent source (Appendix B). Performance budgets are met on the reference setup of PERF-1. "A mid-range phone" and "the reference phone" in a feature section mean the platform's reference device of PERF-1.

## 3 Features

### 3.1 Map

**MAP-1 Base map.** The app MUST open to a full-screen interactive map of OpenTopoMap tiles (DOM-6, DOM-7). The user MUST be able to pan by dragging and to zoom by pinching and by double-tapping. A double tap MUST zoom in by one level about the tapped point: the geographic point under the tap keeps its place on the screen. It is animated as UI-52 specifies. The map zoom MUST stay between 5 and 17 inclusive: a gesture that would pass a limit stops there (±0.01). Fractional zooms between the limits are allowed.

Example:

- The map shows 46.6863° N, 7.8632° E at zoom 12; the user double-taps the point 100 pt right of the crosshair (46.6863° N, 7.8804° E) → the zoom is 13 (±0.01), that point is still 100 pt right of the crosshair, and the centre is 46.6863° N, 7.8718° E (±0.0001°).

**MAP-4 Map orientation.** The map MUST always be shown north-up and flat (bearing 0°, no tilt). Rotation and tilt gestures MUST have no effect.

**MAP-5 Start view.** At launch the map MUST show the view chosen with `Start at` (SET-8), its centre within ±0.0001° and its zoom within ±0.01, also after the move of `My location`:

- `Last view` (default): the last view (DOM-14, MAP-6); while none is stored, the Alps overview.
- `Alps overview`: the Alps overview (DOM-4).
- `My location`: first the last view, as for `Last view`. Then the map MUST move once, keeping the zoom, so that its centre is the first fresh position (LOC-12) received after launch, unless the user has moved the map before that position arrives: any map gesture, a tap to centre or a chosen search result. A tap of the location button that only starts waiting (LOC-14) is no such move. Without location access, with location switched off on the device, or while no fresh position arrives, the map MUST stay at the last view, without a notice and without a permission dialog. The move happens at most once per launch; a screen rotation neither repeats nor prevents it.

**MAP-6 View kept while the app runs.** The last view (DOM-14) MUST be stored at the latest when the app goes to the background and when the map is left for a page, and kept across restarts and updates (STORE-1). While the app runs, the map MUST keep its centre and zoom as UI-3, UI-6 and UI-7 specify; a chosen search result sets the view (SRCH-27).

**MAP-8 Tap to centre.** A single tap on the map MUST move the camera so that the tapped point becomes the map centre, with the zoom unchanged, animated as UI-52 specifies. It counts as a move by the user for `My location` (MAP-5). A double tap MUST NOT centre; it zooms (MAP-1).

**MAP-9 Search pill with the coordinates.** The search pill MUST show the selected location's coordinates after the search icon (SRCH-1), in the format chosen with `Coordinates` (MAP-10), and MUST update them continuously, at every displayed frame, while the map moves. A tap on it opens the search page (SRCH-1). Its place, wrapping and look are in UI-12, UI-14 and UI-17.

**MAP-10 Coordinate formats.** The coordinates MUST be written as follows, with the locale-independent rules of DOM-32:

- `Decimal` (default): latitude, then longitude, separated by a comma and a space (`, `). Each is the absolute value rounded half away from zero to 4 decimals, all 4 shown, then `°`, a space and the hemisphere letter `N`/`S` (latitude) or `E`/`W` (longitude), e.g. `46.6863° N, 7.8632° E`. The letter comes from the rounded value; a value that rounds to zero gets `N` or `E`.
- `Degrees, minutes, seconds`: each value rounded half away from zero to whole tenths of an arcsecond, written as whole degrees, `°`, minutes as two digits, `′`, seconds as two digits, a dot and one decimal, `″`, a space and the hemisphere letter, e.g. `46°49′05.5″ N, 8°13′39.0″ E` for the Alps overview (DOM-4), and Interlaken's in REF-77. Seconds that round to 60.0 carry into the minutes, and minutes that reach 60 into the degrees. A value that rounds to zero gets `N` or `E`.
- `Swiss grid LV95`: easting E and northing N in whole metres, rounded half up, each with `'` as thousands separator, written `E, N`, e.g. `2'632'479, 1'170'652` (REF-73). They MUST be computed with swisstopo's approximate formulas for WGS84 → LV95 (REF-72), with φ, λ the latitude and longitude in decimal degrees:
  - φ′ = (3600 · φ − 169 028.66) / 10 000 and λ′ = (3600 · λ − 26 782.5) / 10 000;
  - E = 2 600 072.37 + 211 455.93 λ′ − 10 938.51 λ′φ′ − 0.36 λ′φ′² − 44.54 λ′³;
  - N = 1 200 147.07 + 308 807.95 φ′ + 3 745.25 λ′² + 76.63 φ′² − 194.56 λ′²φ′ + 119.79 φ′³.

  LV95 MUST be shown only within its area of use (DOM-1, REF-76); outside it the coordinates MUST be shown in the `Decimal` format.

**MAP-11 Missing map tiles.** A map tile that is neither stored on the device (apps only; OFF-1) nor loadable (no network, a server error or a timeout) MUST leave its area blank, in the map background colour (UI-34), and so MUST a tile that is not stored and has failed (NET-9), also while it is requested again (NET-10). While a tile loads and has not failed, the map MAY show an enlarged tile of a lower tile zoom in its place; apart from that, the app MUST NOT show substitute imagery that could be mistaken for map data. Stored tiles MUST be shown without network (apps only). The crosshair, the coordinates, the buttons and the panel MUST keep working, and every computation that needs no network goes on. Web: as WEB-3 specifies.

**MAP-12 Offline notice.** While the device is offline (DOM-29), the map screen MUST show the non-blocking notice `You are offline. Map tiles may be missing.`, placed and styled as UI-44 specifies. When the connection returns, the notice MUST disappear within 5 s, and within the same 5 s, without any user action, the tiles of the visible area that could not be loaded MUST be requested again, unless a request limit or a server's pause holds them back (NET-5, WEB-22, NET-11). Web: in the same place and style the website shows the notice `Loading slowed to spare the free map servers.` while its own request limits have held a needed request back for 2 s or longer (WEB-22). The two notices are never shown together: the offline notice wins.

**MAP-14 First-run hint.** From the first launch after installing until it is dismissed, the map screen MUST show the first-run hint at every launch, as the top card in place of the attribution card (ABOUT-1), laid out as UI-20 specifies. It holds the text `Drag the map or tap a point to place the crosshair. Drag the timeline to change the time.`, the two attribution lines of ABOUT-1 with their links, and the button `Got it`. It is not modal: the map, the toggle and the panel MUST stay usable while it is shown, and map gestures do not hide it. While `Sun & shade` is selected, the hint MUST be hidden and the attribution follows ABOUT-1; the hint MUST be shown again when `Off` is selected, until `Got it` is tapped. `Got it` MUST dismiss it for good: it MUST NOT be shown again, also after restarts and updates (STORE-1).

Example:

- The hint is shown; the user pans the map and then selects `Sun & shade` → the hint is hidden, and the attribution button is shown instead of the card. The user then selects `Off` → the hint is shown again.

### 3.2 Time selection

**TIME-2 Date and time chips.** The panel MUST show the selected time (DOM-16) in two chips: the date chip reads `<weekday> <day> <month>[ <year>]` and the time chip reads `<HH:mm>[ <offset>]`:

- date chip: the weekday's full English name (`Monday` `Tuesday` `Wednesday` `Thursday` `Friday` `Saturday` `Sunday`); the day of the month without a leading zero; the month's English three-letter name (`Jan` `Feb` `Mar` `Apr` `May` `Jun` `Jul` `Aug` `Sep` `Oct` `Nov` `Dec`); the year (four digits) only when it differs from the current year in the device's time zone;
- time chip: the time as `HH:mm` (DOM-32); the UTC offset valid at the selected instant, written as DOM-18 specifies, only on a day whose UTC offset changes, i.e. when the offset at the day's start differs from the offset at the next day's start.

**TIME-3 The date/time row.** The panel's first row holds the date chip, the time chip and the button `Now` (UI-18). A tap on the date chip MUST open the date dialog (TIME-5); a tap on the time chip MUST open the clock dialog (TIME-7). There is no separate `Date` button.

**TIME-4 Initial selected time.** When the app starts, the selected time MUST be the current time, truncated to the minute. It MUST NOT follow the clock afterwards. While the app runs it MUST be kept as UI-3, UI-6 and UI-7 specify; it MUST NOT be kept across launches (UI-8).

**TIME-5 Choose the date.** The date dialog (TIME-3) MUST be a date picker that follows the platform's conventions, opened with the selected date selected and offering at least the dates from 1 January 2000 to 31 December 2100; it MAY offer more. Confirming a date with `OK` MUST select exactly that date, whatever the device's time zone, and keep the selected wall-clock time of day, resolved as DOM-16 says where that date skips or repeats it. `Cancel` and every other way of closing the dialog MUST leave the selected time unchanged.

**TIME-6 Return to now.** `Now` MUST set the selected time to the current time, truncated to the minute, also when another date was selected; while `Sun & shade` is shown it is then rounded (TIME-13).

**TIME-7 Exact time.** The clock dialog (TIME-3) MUST be a 24-hour time picker that follows the platform's conventions, opened with the selected hour and minute. Confirming a changed time with `OK` MUST set the selected time to that wall-clock time on the selected date, resolved as DOM-16 says, and rounded while `Sun & shade` is shown (TIME-13). Confirming the time unchanged with `OK` MUST keep the selected instant, also when it is the second occurrence of a repeated time. `Cancel` and every other way of closing the dialog MUST leave the selected time unchanged.

**TIME-8 Time tape steps.** The time of day MUST be chosen on a time tape: a horizontal scale of the selected day that moves under a fixed needle at its horizontal centre; the selected time is the time under the needle, except during a drag (TIME-10) and after the day's last step (TIME-11). The tape MUST cover the selected day (DOM-17) in the day's steps (DOM-19, REF-22) of size s: while `Sun & shade` is selected, at any zoom, the `Sun & shade` step of the shade resolution (SHADE-15); while `Off` is selected, 5 min.

**TIME-9 Time tape appearance.** The tape MUST be drawn as UI-19 specifies and show:

- the strip (TIME-14), each step drawn from its own time to the next step's time, without gaps;
- at the start of every hour of the day (every 60 minutes on the real timeline from the day's start), a tick labelled with the wall-clock hour at that instant, `0` … `23` without a leading zero; so on a spring-forward day one hour label is missing, and on a fall-back day one appears twice;
- the needle.

**TIME-10 Time tape gestures.** The tape MUST be operated like this:

- Drag: the scale follows the finger; dragging to the left moves to later times. During the drag the selected time MUST always be the step nearest to the needle (a needle exactly halfway between two steps selects the later one), so it changes at every step the needle passes.
- Fling: the scale keeps moving and slows down like the platform's scrolling lists, and stops with the needle on a step; the selected time follows every step passed.
- Tap: a tap MUST select the step nearest to the time under the tapped point; the scale moves there.
- Edges: the needle MUST reach the day's first and last step and stop there, whatever the drag or fling.
- Changes from elsewhere (`Now`, the date, the clock dialog, rounding in TIME-13) MUST move the scale to the new selected time while no gesture is running.

During drags and flings the overlay SHOULD follow each step passed (budgets: PERF-2).

**TIME-11 Exact times on the tape.** A selected time between two steps (from `Now`, a date change or the clock dialog) MUST be shown at its exact position on the tape; the next drag moves it onto the steps. A selected time after the day's last step MUST be shown at the last step's position.

**TIME-12 Time tape accessibility.** The tape MUST be one adjustable control in the platform's accessibility model, named `Timeline`, whose value is the selected time as `HH:mm` and whose two adjustments are `Earlier` and `Later`, offered the platform's way (UI-46). `Earlier` MUST select the latest step before the selected time, and `Later` the earliest step after it. Both stay within the day: `Earlier` at the day's first step selects the first step, and `Later` at or after the day's last step selects the last step.

**TIME-13 Selected time on a step while `Sun & shade` is shown.** While the overlay toggle is set to `Sun & shade` (at any zoom), the selected time MUST always be one of the tape's steps. It MUST be rounded to a step of its day as DOM-19 specifies whenever `Sun & shade` becomes selected, the shade resolution's `Sun & shade` step changes while it is selected, or the time is set by `Now`, a date change or the clock dialog while it is selected. Leaving `Sun & shade` MUST keep the rounded time.

**TIME-14 Strip states.** The strip MUST show one state per step of the tape, for the rested crosshair (TIME-16) on the selected date, drawn as UI-34 and UI-35 specify. A step is **night** when it is night at the crosshair (DOM-23); night is known at once, whatever the source, and overrides the source. Every other step takes the state of the source (TIME-15): **sun**, **shade**, **unknown**, or **not computed yet** while the source has no state for the step.

Example:

- Interlaken, 2025-12-21, Europe/Zurich, 5-minute steps → the first step that is not night is between 08:05 and 08:15, the last between 16:35 and 16:45.

**TIME-15 Strip source.** The source of the strip's states MUST be:

| Overlay toggle and map zoom | Source |
| --- | --- |
| `Sun & shade`, zoom 11 or more | the `Sun & shade` day of the visible area (SHADE-12): at each step, the state of the cell under the crosshair; a step the day has not computed yet is not computed yet |
| otherwise (`Off`, or zoom below 11) | the sunshine state at an instant (PSUN-2) at the crosshair, from its horizon (REF-58 to REF-60): every step is not computed yet while the horizon is being computed, and every step that is not night is unknown when the ground height at the crosshair is unknown |

**TIME-16 Strip updates.** While the camera moves, the strip MUST keep its states. Once the camera has rested (DOM-12), they MUST be those of the new crosshair and its day; until the new source has a state for a step, the step is not computed yet. A change of the selected date or of the tape's step MUST update the strip at once; each step takes its colour within PERF-8's budget.

**TIME-17 Strip progress.** The panel MUST always show the strip's progress as `<p> %` (UI-18). While the strip comes from a day (TIME-15), p is the share of that day's steps that are ready to be shown, the step of the selected time and the night steps (SHADE-12) included, rounded down, so that `100 %` means the whole day. Otherwise it is `0 %` while the crosshair's horizon is being computed and `100 %` once it is, also when the ground height is unknown.

### 3.3 Sun position

**SUN-1 Sun position.** For the selected location and the selected instant, the app MUST compute the sun position of DOM-20, offline, for any location, at once. Its reference is the NOAA solar position algorithm (NOAA Global Monitoring Laboratory, Solar Calculator, gml.noaa.gov/grad/solcalc), within the tolerances of DOM-20 (REF-1 to REF-5).

**SUN-4 Sun events of the selected day.** For the selected location and date, the app MUST determine the first occurrence within the selected day (DOM-17) of:

- civil dawn: the sun's centre rising through −6° geometric elevation;
- sunrise: the centre rising through −0.833°;
- sunset: the centre setting through −0.833°;
- civil dusk: the centre setting through −6°.

Events are astronomical (DOM-23): sea-level observer, no terrain. Tolerance: ±2 minutes (REF-8 to REF-14; at high latitudes REF-17 to REF-20). An event that does not occur within the selected day MUST be reported as absent; it MUST NOT be replaced by an event of another day or by an estimate. When neither sunrise nor sunset occurs, the day MUST be classed as "above the horizon all day" or "below the horizon all day".

**SUN-5 Day length.** The day length MUST be the total time within the selected day during which the sun is above the horizon (DOM-23; REF-6, REF-7), counting every interval, also on a day with two sunrises or two sunsets (above about 65° N or S), for which the details show the first occurrence of each event (SUN-4). Above the horizon all day it MUST equal the day's actual length (DOM-17); below all day it MUST be 0. Tolerance: ±2 minutes (REF-15 to REF-18).

Example:

- Tromsø, 69.6492° N, 18.9553° E, Europe/Oslo, 2025-07-27, a 24-hour day: a sunset at 00:09:34, a sunrise at 01:32:47 and a second sunset at 23:56:16 UTC+2 (NOAA's formulas, SUN-1) → day length 22 h 33 min (±2 min) (9 min 34 s + 22 h 23 min 29 s); the details show sunrise `01:33` and sunset `00:10` (each ±2 min, SUN-4).

**SUN-6 Information panel.** The map screen MUST always show the information panel for the selected location and time, with the parts of UI-18, placed as UI-14 and UI-17 specify.

The state badge (UI-51) MUST show the crosshair's sunshine state at the selected time (PSUN-2) with exactly one of these texts:

| Sunshine state at the selected time | Badge text |
| --- | --- |
| sun | `Sun` |
| shade, at night (DOM-23: the sun's upper edge at or below 0°) | `Night` |
| shade, with the upper edge above 0° | `Shade` |
| unknown or not computed yet, with the upper edge below −3.5° | `Night` |
| unknown, with the upper edge at or above −3.5° | `Unknown` |
| not computed yet, with the upper edge at or above −3.5° | `…` |

**SUN-7 Details.** The details toggle (UI-18) MUST expand and collapse the details below the footer row, the panel's height changing as UI-52 specifies. Its accessible name MUST be `Show details` while collapsed and `Hide details` while expanded. The details MUST be collapsed at the first launch after installing and MUST keep the state the user last chose across rotation, restarts and updates (SET-17). Expanded, they show the cells of UI-18 with the texts of ELEV-7 and SUN-8.

**SUN-8 Detail texts.** The values in the details MUST be written as follows:

- Azimuth: rounded to whole degrees, half up (360 is shown as 0), then `°`, a space and the 8-point compass direction of the rounded value:

  | Rounded azimuth | Direction |
  | --- | --- |
  | 338–359 and 0–22 | `N` |
  | 23–67 | `NE` |
  | 68–112 | `E` |
  | 113–157 | `SE` |
  | 158–202 | `S` |
  | 203–247 | `SW` |
  | 248–292 | `W` |
  | 293–337 | `NW` |
- Elevation: the apparent elevation (DOM-21) with one decimal, rounded half away from zero, then `°`.
- Civil dawn, sunrise, sunset, civil dusk: `HH:mm`, rounded to the nearest minute. When the rounded event's UTC offset differs from the selected time's offset, a space and the offset follow (DOM-18). An absent event is shown as `none this day`.
- Day length: `<hours> h <minutes> min`, rounded to the nearest minute, hours without a leading zero.
- Time zone: the IANA identifier of the device's time zone (DOM-15).
- Whole-day text, only when the sun is on one side of the horizon all day (SUN-4): `Sun above the horizon all day` or `Sun below the horizon all day`.

**SUN-9 Sun direction line.** Once the sun's position for the selected location and time is known, the map MUST show the sun line from the crosshair's centre towards the sun's azimuth (±1°), sized and drawn as UI-16 specifies. Its style MUST follow the sunshine state at the selected location and time (PSUN-2):

- solid while it is sun;
- dashed while it is shade;
- dotted while it is unknown or not computed yet, e.g. while the map moves and until the horizon of the new crosshair is computed;
- but dashed, also while the state is unknown or not computed yet, whenever the sun's upper edge is below −3.5° (the overlay night step's threshold, DOM-23).

**SUN-10 Updates and performance.** The panel's sun values and the sun line MUST follow the map centre continuously while the map moves, and every change of the selected time, without waiting for the camera to rest (DOM-12), within the budget of PERF-3. When inputs arrive faster than they are computed, intermediate ones MAY be skipped, but the values shown once the inputs stop MUST be those of the last location and time.

### 3.4 Elevation

**ELEV-1 Elevation source.** Ground heights MUST come only from Mapterhorn's elevation tiles (Appendix A), addressed by tile key (DOM-6): 512 × 512 px lossless WebP images without alpha channel, Terrarium-encoded as DOM-8 specifies, a resolution of 1/256 m (REF-25).

**ELEV-2 Exact decoding.** Decoding a tile MUST reproduce the R, G and B values stored in the file exactly: no colour management, gamma correction or alpha handling may change them. A tile is undecodable when its file cannot be decoded, when its image is not 512 × 512 px, or when any of its pixels holds a height below −1000 m or above 15 383.5 m. An undecodable tile is unavailable (DOM-10). Every pixel of a decodable tile is a known height, including areas where Mapterhorn fills gaps of the national terrain models with a global surface model.

**ELEV-3 Zooms and resolution.** The app uses DEM zooms 10 to 14 (DOM-8) for the uses that ELEV-4, ELEV-5, HOR-2 and HOR-4 give them; in sections 3.4 to 3.6, zoom 13 serves only as fallback for zoom 14 (ELEV-4). These zooms define the resolution of every correct result of the app in sections 3.4 to 3.6: finer or coarser data gives a different result. The reference data of PSUN-8 is the one exception: it gives the reference result that the app's sun periods are compared with, not a result of the app. At DEM zoom n and latitude φ a pixel is 2π × R × cos φ / (2^n × 512) wide, with R of DOM-3.

**ELEV-4 Zooms not published.** Mapterhorn publishes zooms 0–12 wherever it has data, and zooms 13 and finer only where its source data is fine enough; it answers HTTP 404 for a tile it does not publish.

- A 404 at zoom 13 or 14 means "not published at this zoom": the data of the next coarser zoom MUST be used there instead, down to zoom 12 (zoom 14 → 13 → 12), interpolated bilinearly to the finer tile's pixel centres. A coarser pixel that this interpolation needs and that lies in a neighbouring coarser tile comes from that tile, as in ELEV-5; when that tile is unavailable, so is the finer tile.
- A 404 at zoom 12 or coarser means that there is no elevation data there (e.g. open sea): the tile is unavailable, also for rays over it (HOR-6).
- Any other failure at zoom 13 or 14 (no network, server error, undecodable file) makes that tile unavailable, without falling back to a coarser zoom.

**ELEV-5 Elevation at a location.** For a location within the Web-Mercator latitude limit (DOM-2), the elevation MUST be the bilinear interpolation of DOM-8 at DEM zoom 12; a sample outside the location's tile comes from the neighbouring tile, so 1, 2 or 4 tiles are needed. Tolerance against swissALTI3D 2 m interpolated bilinearly: within ±1 m on gentle terrain (B.5 gives the tolerance of steeper slopes); on summits, where the data reads low, between 10 m below and 1 m above the reference. Reference values: REF-26 to REF-42.

**ELEV-6 Unknown elevation.** The elevation of a location MUST be unknown when any tile it needs is unavailable (DOM-10), and beyond the Web-Mercator latitude limit, where no tile is requested (DOM-2). The app MUST NOT substitute a default height (such as 0 m), the nearest available sample, or a value from another location. Tiles that did load are kept for later use even when a neighbouring tile fails.

**ELEV-7 Altitude in the information panel.** The details (SUN-7) MUST show the crosshair's elevation in the altitude cell, whose text is:

- `Altitude <m> m` when it is known, rounded half away from zero to whole metres (DOM-33) and formatted as DOM-32 specifies;
- `Altitude …` while it is being determined; a value from a previous location MUST NOT be shown instead;
- `Altitude unknown` when it is unknown (ELEV-6).

The value MUST follow the crosshair while the map moves, without waiting for the camera to rest. When the tiles it needs are held (DOM-10), it MUST update in the same frame as the crosshair, without `Altitude …`.

**ELEV-8 Fetching on demand.** DEM tiles MUST be requested only as NET-4 specifies, with no prefetching around the crosshair, and within the limits of NET-5. When the crosshair moves on before its altitude is known, the previous location's tiles MUST NOT delay the new location's altitude, and the previous location's altitude MUST NOT be shown.

**ELEV-11 Determined again.** The altitude MUST be determined again when the crosshair moves to another location (not on a zoom alone) and when the network returns (DOM-29). An unknown altitude MUST become known within 5 s of the network returning, without the user moving the map, when its tiles can now be fetched. A failed tile MUST NOT be retried in a loop: a location's altitude is evaluated once, and again only after the crosshair moves or the network returns; a tile that failed is requested again only as NET-10 allows.

### 3.5 Terrain horizon

**HOR-1 Horizon profile.** For a location, the horizon profile MUST give, for every azimuth on a 0.25° grid (0°, 0.25°, …, 359.75°; 1440 azimuths), the horizon angle: the largest elevation angle (HOR-3) of the terrain (HOR-4) seen from the observer's eye (HOR-2). Between grid azimuths it is taken as DOM-25 says.

**HOR-2 Observer's eye.** The eye MUST be 1.7 m above the ground elevation at the location, interpolated bilinearly at zoom 14 as in ELEV-5, with the fallback of ELEV-4 (REF-46).

**HOR-3 Elevation angle of terrain.** A terrain point of height h at ground distance d from the observer, along the great circle that leaves the observer in azimuth A (DOM-3), MUST appear at the elevation angle α of DOM-24, with h\_eye the eye's height (HOR-2), and R and k of the earth model (DOM-3). Reference values: REF-43 to REF-45.

**HOR-4 Terrain considered and its resolution.** The terrain MUST be considered from 5 m to 150 km from the observer. At distance d, the terrain height is the bilinear interpolation, at pixel centres as in ELEV-5, of zoom 14 for 5 m ≤ d < 1.5 km, zoom 12 for 1.5 km ≤ d < 6 km, zoom 11 for 6 km ≤ d < 25 km and zoom 10 for 25 km ≤ d ≤ 150 km, with the fallback of ELEV-4. Evaluating α at points along the ray at most half a pixel apart (of the zoom in use there, at the observer's latitude; ELEV-3) is the accepted approximation of the maximum.

**HOR-5 Accuracy of the profile.** Any method that meets HOR-1 to HOR-8 and their tolerances is correct. Where all terrain data is available, each grid azimuth's angle MUST be within ±0.05° of the value defined by HOR-1 to HOR-4 (REF-43 to REF-45). The profile MUST be exact wherever it can decide the sun's visibility on some day of the year. At azimuths the sun never reaches, or at angles the sun never reaches at an azimuth, a profile MAY stop early and record only that the sun is always blocked there, or that terrain cannot block it there; the sunshine (section 3.6) MUST then be the same as with the full profile, also where terrain data is unavailable (REF-83).

**HOR-6 Incomplete horizon: lower bound.** A point of a ray is missing when a height its value needs lies in an unavailable tile (ELEV-4, ELEV-6). At an azimuth whose ray has missing points, the horizon MUST be incomplete unless HOR-7 makes it complete. Its angle is then a lower bound: the largest α of all available points of the ray up to 150 km, including those beyond the missing points; the ray MUST continue past missing data. The app MUST NOT assume flat terrain, a height of 0 m or any other default height in place of missing data.

**HOR-7 Incomplete horizon: upper bound.** An incomplete azimuth MUST also have an upper bound: the largest angle at which terrain could appear at the distance of the ray's nearest missing point, d\_gap, or beyond, if it rose to the height bound H there:

upper = atan(max over d\_gap ≤ d ≤ 150 km of (H − h\_eye − d² × (1 − k) / (2R)) / d)

with h\_eye, R and k as in HOR-3, and H the height bound of DOM-25.

- When the upper bound is at or below the lower bound, the azimuth is complete, and its angle is exact.
- A complete azimuth's upper bound equals its angle. The upper bound is never below the lower bound.

Reference values: REF-47 to REF-52.

**HOR-8 Unknown ground height.** When the ground height at the location (HOR-2) cannot be obtained, there MUST be no profile; the sunshine at every instant and the sun periods of every day at that location are then unknown (DOM-26, PSUN-7).

**HOR-9 Horizon limits.** The horizon MUST be derived from the elevation data alone, a height field of the bare ground (PROD-6): overhangs, holes and arches in rock, trees and buildings are not part of it.

**HOR-10 When the horizon is computed.** The horizon of the crosshair MUST be computed once the camera is at rest at a location (DOM-12; budget: PERF-5). It MUST be computed again when:

- the crosshair rests at another location, unless a complete profile of that location is still kept (which profiles are kept is the agent's);
- the network returns (DOM-29), and the current profile is incomplete at some azimuth or the ground height was unknown.

It MUST NOT be computed again when only the map zoom, the date or the time changes, when the network is lost, or when the network returns and the current profile is complete. When only the date or time changes, the existing profile MUST be used: no terrain data is read again (no DEM request and no stored tile read), and the sunshine for the new date or time is derived from the profile.

### 3.6 Sunshine at a point

**PSUN-2 Sunshine state at an instant.** For the crosshair and an instant, the sunshine state MUST be sun, shade or unknown as DOM-26 defines, by the sun's upper edge (DOM-22) against the horizon at the sun's azimuth, taken between grid azimuths as DOM-25 says. Reference values: REF-50, REF-51, REF-58, REF-59, REF-83.

**PSUN-5 Known limitation near 0°.** As the apparent elevation has no refraction at or below 0° geometric elevation (DOM-21), sun begins 3–5 min too late and ends 3–5 min too early where the terrain horizon lies at or below 0°, e.g. on summits. This is accepted: every feature MUST use the sun model of DOM-21 and DOM-22 unchanged, so that the features agree.

**PSUN-6 Sun periods of the selected day.** For the crosshair and the selected date, the app MUST determine every sun period: every maximal interval within the selected day (DOM-17) in which the sunshine state (PSUN-2) is sun.

- Each period boundary MUST lie within 10 s of the instant at which the state changes, and every period of 1 min or more MUST be found.
- A period shorter than 1 min MUST be omitted.
- A day may have several periods, one, or none; they are listed in chronological order.

Reference values: REF-21, REF-22.

**PSUN-7 Unknown sun periods.** When the sunshine state is unknown at any instant of the day at which the sun's upper edge is above 0° (not night, DOM-23), the sun periods of that day MUST be unknown as a whole. Unknown instants with the upper edge at or below 0° do not make the day unknown and count as no sun. Without a profile (HOR-8), the periods are unknown. Otherwise the periods are known, even when some horizon data is missing.

**PSUN-8 Accuracy of the sun periods.** Each period boundary MUST be within 5 min of the reference result. The reference result uses the same definitions (HOR-1 to HOR-7, PSUN-2, PSUN-5 to PSUN-7, DOM-23, DOM-25) and the sun model of DOM-21 and DOM-22, with the sun position computed exactly by the formulas of the NOAA algorithm that SUN-1 names, in UTC without ΔT, not by any model within the tolerance of DOM-20. It is evaluated on reference data: zoom 14 from 5 m up to 3 km, zoom 13 up to 10 km, zoom 12 up to 30 km, zoom 11 up to 80 km and zoom 10 up to 150 km, each band including its start and excluding its end; the last band ends with a point at 150 km. In each band the points lie half a pixel of the band's zoom apart, at the observer's latitude (ELEV-3), starting at the band's start. The profile has 3600 azimuths, k × 0.1° for k = 0 to 3599, and is taken between them as DOM-25 says. The app's result differs from it only in the data resolution, the azimuth grid and, within the tolerance of DOM-20, the sun position. The two results MUST have the same periods, except that a period shorter than 5 min in either result MAY be absent from the other, and a gap of shade shorter than 5 min in either result MAY be absent from the other (one period of one result then matches two of the other). Reference values: REF-60 to REF-63, REF-67 to REF-71, REF-81, REF-82.

**PSUN-9 Sunshine headline.** The information panel MUST show the sun periods of the crosshair on the selected day as its headline (UI-18): `Sunshine` and a space, followed by

- all periods in chronological order, each as `<start>–<end>`, separated by a comma and a space (`, `), e.g. `Sunshine 10:09–14:51, 15:11–15:52`;
- `all day` when one period covers the whole selected day, from its start to its end (also on a day whose UTC offset changes);
- `none this day` when there is no period;
- `…` while the horizon is being computed;
- `unknown` when the periods are unknown (PSUN-7).

Each time is `HH:mm` (DOM-32), rounded to the nearest minute (DOM-33), followed by a space and its UTC offset (DOM-18) only when that offset differs from the selected time's offset. A period ending at the end of the day ends at `00:00`.

Example:

- Interlaken, 46.6863° N, 7.8632° E, seen from a device in America/New_York on 2025-03-09, the day its clocks go forward at 02:00 UTC-5, with a complete horizon of 0° in every direction: one period, from 00:56:09 UTC-5 to 13:22:37 UTC-4 (NOAA's formulas, SUN-1); selected time 12:00 UTC-4 → `Sunshine 00:56 UTC-5–13:23` (each time ±1 min: DOM-20 and PSUN-6 let a boundary move by about 45 s).

**PSUN-10 Headline updates.** The headline MUST update when the crosshair rests at a new location, when the selected date changes, and when the network returns after an unknown or incomplete result (HOR-10). As soon as the crosshair moves, the headline MUST show `Sunshine …` until the horizon of the new location is computed; the periods of a previous location MUST NOT be shown for the new one. A change of the date or time alone MUST NOT show `Sunshine …` (HOR-10).

### 3.7 Sun & shade overlay

The overlay shows on the map, for the whole visible area, where the sun shines and where terrain casts shade at the selected time.

**SHADE-1 Cells.** While the overlay shows `Sun & shade` and the map zoom is 11 or more, the app MUST divide the visible map area (DOM-13) into cells and give every cell one state: sun, shade or unknown (SHADE-4). Each cell MUST be a square whose side is at most the `Sun & shade` cell size c of the shade resolution (SHADE-15), measured at the map scale (DOM-5; REF-57) of the area's centre. Cells MAY be rotated against north. The cells MUST cover every point of the visible area; they MAY reach at most one cell beyond its edges. Each cell has one sample point inside it; the cell's state is decided at that point (SHADE-2 to SHADE-5) and applies to the whole cell.

**SHADE-2 Sun position used for a cell.** A cell's state MUST be decided with the sun's azimuth and upper edge (DOM-21, DOM-22) at the selected instant at one reference point: the centre of the area the cell was computed for (DOM-13), normally the visible area whose overlay is shown, i.e. the map centre when its computation started. Where results of earlier areas are reused (SHADE-14), each cell uses the centre of the area it was computed for. All cells computed for one area use the same reference point. At map zoom 11 or more, the sun position used for any cell equals the sun position at the map centre at an instant at most 2 min away from the selected instant.

**SHADE-3 Terrain horizon of a sample point.** The horizon that decides a cell is the horizon angle (DOM-24) of its sample point in the one direction of the sun's azimuth used (SHADE-2), defined as for the selected location: the eye (HOR-2), the elevation angle with curvature and refraction (HOR-3), and the terrain up to 150 km away, sampled at most half a pixel of the elevation data used there apart (HOR-4); missing data as in SHADE-4. Only the data resolution differs. It depends on the distance from the computed area, measured towards the sun from where that direction leaves the area:

| Where along the direction towards the sun | Mapterhorn elevation tile zoom |
| --- | --- |
| inside the computed area, and up to 1.5 km beyond its edge | z\_v = min(14, ⌊map zoom⌋ + 2), with the map zoom the area was computed for (DOM-9) |
| 1.5 km to 6 km beyond the edge | 12 |
| 6 km to 25 km beyond the edge | 11 |
| 25 km to 150 km beyond the edge | 10 |

Where a zoom is not published for a place, the next coarser published zoom is used there (ELEV-4). The ground height at the sample point comes from zoom z\_v. Terrain more than 6 km beyond the edge MAY be taken from a line offset sideways by at most d · tan(0.125°), where d is its distance from the sample point.

**SHADE-4 State of a cell.** A cell's state MUST be the sunshine state (DOM-26; PSUN-2) at its sample point, with the sun of SHADE-2 and the horizon of SHADE-3. The horizon is incomplete where a tile it needs is unavailable (DOM-10); its lower bound, upper bound and height bound are those of HOR-6 and HOR-7. A cell whose sample-point ground height cannot be obtained MUST be unknown. Reference values: REF-50, REF-51, REF-53 to REF-55.

**SHADE-5 Night.** When the sun's upper edge at the reference point is below −3.5°, every cell whose sample point lies where DOM-25's height bound H is 4810 m MUST be shade if its ground height is known, and unknown if it is not; this is exact, as no eye there is higher than 4812 m (REF-56). Every other cell is decided as SHADE-4 says. For the cells that this rule decides, the app MUST NOT request elevation tiles other than those of zoom z\_v (SHADE-3) that cover the computed area grown on every side by one cell side, as far as cells may reach (SHADE-1), and by one pixel of zoom z\_v, which bilinear interpolation needs (DOM-8), or the coarser tiles that ELEV-4 reads in its place. Reference value: REF-64.

**SHADE-6 Agreement with the point's sunshine.** For at least 99.5 % of the cells at map zoom 12 or more, and for at least 99 % of the cells at map zoom 11 to 12 (12 excluded), the state MUST equal the point sunshine state (PSUN-2) at the cell's sample point, evaluated with the sun position of SHADE-2, also when elevation tiles are unavailable; then only the cells whose state and point state read the same available elevation data count. At the crosshair, the overlay and the information panel are separate results; they agree except within one cell of a shadow edge, and the panel is authoritative for the crosshair point. Reference values: REF-58, REF-59, REF-65.

**SHADE-7 Coverage and zoom range.** While `Sun & shade` is selected and the map zoom is 11 or more, the app MUST show every cell of the visible map area once it is computed. It MUST NOT limit the number of cells or leave any part of the visible area out because of the amount of work. Below map zoom 11, while `Sun & shade` is selected, the app MUST NOT draw an overlay, the status card MUST show the notice `Zoom in to see sun and shade`, and no overlay computation and no elevation tile request for one takes place.

**SHADE-8 Appearance.** The overlay MUST be drawn on the map at its place in the stacking order (UI-11), fixed to the terrain (it moves and scales with the map), at a resolution of at least one pixel per pt. In `Sun & shade`, shade cells are tinted, sun cells are not tinted, and unknown cells carry the unknown hatching, in the colours of UI-34 and UI-35. The tint and the hatching MUST be drawn at the chosen `Overlay opacity` (SET-9; ±1 %), the legend opaque (UI-34). Cell edges and stripes MUST stay crisp: no smoothing between cells, no fade when one overlay replaces another. A change of `Overlay opacity` MUST NOT start any computation.

**SHADE-9 Overlay toggle.** A two-way toggle MUST select what the overlay shows, from left to right: `Off`, then `Sun & shade` (the overlay of the selected time, 3.7). Its place, look, labels and accessibility are those of UI-14, UI-17, UI-24, UI-38 and UI-46.

- `Off` MUST be selected at every launch (UI-8). The selection MUST be kept while the app runs, as UI-3, UI-6 and UI-7 specify.
- While `Off` is selected, no overlay and no status card are shown, and the app MUST NOT compute any overlay or request elevation tiles for one.

**SHADE-10 Status card.** While `Sun & shade` is selected, a status card MUST be shown directly below the toggle, placed and sized as UI-12, UI-14, UI-17 and UI-23 specify. From top to bottom it holds:

1. the notice, if any (SHADE-7, SHADE-11);
2. the legend: the swatch and label `Shade`, then the swatch and label `Unknown`.

The card does not name `Sun & shade` and MUST NOT show a progress bar; the progress of the `Sun & shade` day is shown in the panel's footer row (TIME-17). The notices MUST appear only in the status card.

**SHADE-11 Updates.** In `Sun & shade`, the overlay of the visible area at the selected time MUST be computed again:

- when the camera comes to rest after a move (DOM-12), including a new map size (UI-6);
- at once when the selected time or date changes, unless that time's overlay is already computed (SHADE-12);
- at once when the shade resolution changes (SHADE-15);
- without any user action when the network returns (DOM-29) while some cell of the shown overlay is unknown.

A newer trigger MUST replace a computation still running. While the time tape is dragged, intermediate positions MAY be skipped; the overlay drawn when the drag ends MUST be the one of the final position.

Until the visible area's own overlay of the selected time is shown, the map MAY show any computed overlay, preferably of the selected time, each on its own terrain, moved and scaled with the map; parts that no overlay covers stay untinted. A shown overlay MUST NOT be removed before its replacement is ready, except when `Off` is selected or the map zoom falls below 11 (SHADE-7). At map zoom 11 or more, the notice `Computing sun and shade …` MUST be shown exactly while some part of the visible area is not covered by a shown overlay of the selected time and the current shade resolution, the visible area's own or a kept day's (SHADE-13), on its own terrain.

**SHADE-12 The whole day in the background.** The overlay has a day, the `Sun & shade` day: its cells of the visible area at every step of the selected day (DOM-19), with the `Sun & shade` cell size and step of the shade resolution (SHADE-15). Its steps are the time tape's steps (TIME-8, TIME-13). Once the overlay of the selected time is shown, the app MUST compute the rest of the `Sun & shade` day in the background, without blocking the user interface (UI-39).

- **Order:** steps nearer the selected time SHOULD be ready first, also after the selected time changes within the day; such a change MUST NOT restart the day.
- **Scrubbing:** moving the time tape to a computed step MUST show its overlay without `Computing sun and shade …` (PERF-8).
- **Priority:** the background computation MUST NOT make the map, the time tape or the overlay of the selected time miss PERF-2, PERF-7 or PERF-8, and SHOULD run at the platform's background priority.
- **Night steps** (SHADE-5) need no terrain computation where SHADE-5 decides every cell, and are then ready at once.
- **Stop:** only the day of the selected date and the visible area is computed. A day's computation MUST stop when the overlay is switched off, another date or shade resolution is selected, or the camera rests on another area. Stopped days keep their computed steps (SHADE-13).
- **Leaving the app** MUST NOT discard computed steps. The computation continues in the background as far as the platform allows, and on return it resumes with the steps not computed yet (AND-8, IOS-7, WEB-8).
- **Progress:** the time tape's strip and its percentage show which steps are ready (TIME-14, TIME-17).

**SHADE-13 Computed days kept.** The app MUST keep computed days, also partly computed ones, while it runs, each for its visible area, date and resolution (cell size and step). A visible area is the same only as DOM-13 defines; after a camera move SHADE-14 applies. When a kept day is selected again, its computed steps MUST be shown without being computed again (PERF-11), and only its missing steps are computed, the selected time first. Beyond PERF-11's minimum, which days are kept is the agent's, but the day being shown MUST NOT be dropped. A kept day with unknown cells MUST be computed anew when it is selected while the network is available, and after a reconnect while it is shown; a tile that failed for it is requested again only as NET-10 allows. Kept days need not survive an app restart.

**SHADE-14 Reusing results after a camera move.** To meet PERF-10, when the camera rests on a new visible area, the app MAY show cells of kept days (SHADE-13) of the same date and resolution in the new area instead of computing them again. Reused cells MUST meet every requirement of 3.7 for the new area, with two allowances: their sun position is that of their own computed area (SHADE-2), and their data resolution is that of the map zoom they were computed for. Results computed at a lower map zoom (before the user zoomed in) MUST NOT be reused, nor, while the network is available, results with unknown cells. Every step of the new day MUST cover the whole new visible area, without gaps or doubled tint where reused and new parts meet; a shadow edge crossing that seam stays continuous to within one cell. The debug box shows the share of the area taken from an earlier day (DEBUG-6, `Reused`).

**SHADE-15 Shade resolution.** The overlay MUST use the cell size and step of the `Shade resolution` selected at the time (SET-5):

| `Shade resolution` | `Sun & shade` cell | `Sun & shade` step |
| --- | --- | --- |
| `Fast` | 4 pt | 10 min |
| `Normal` (default) | 2 pt | 5 min |
| `Detailed` | 1 pt | 5 min |
| `Custom` | the values of `Custom resolution` (SET-11) |  |

When the shade resolution changes while the overlay is on, the `Sun & shade` day MUST be computed anew with the new values, the selected time first, as after a date change; the previous overlay stays until the new one is ready (SHADE-11).

### 3.8 Offline regions (apps only)

Web: none of this section applies (WEB-3, STORE-6).

#### Kept tiles

**OFF-1 Kept tiles (apps only).** Every map and elevation tile the app fetches for the map, the altitude, the horizon or the overlay MUST be kept in persistent storage (STORE-1), used without a request while fresh (NET-7), and used without network. An elevation tile answered with HTTP 404 MUST be kept as a record that it is not published; offline, the next coarser published zoom MUST then be used there, as online (ELEV-4). Kept tiles that no region uses are browsed tiles. A tile that cannot be written for lack of space is used without being kept (STORE-7).

#### Offline maps entry and page

**OFF-4 Offline maps entry (apps only).** The Settings page's first entry, above the `Display` section and without a section heading, MUST be the link entry `Offline maps` with the line `Download areas to use without a connection` (UI-27). Tapping it MUST open the Offline page. The map screen has no Offline button.

**OFF-5 Offline page (apps only).** The Offline page (UI-26, UI-30) MUST show, in this order: the button `Download visible area`; below it one line, which holds the estimate (OFF-8), the reason the area cannot be downloaded (OFF-7) or `Added to the list below.` (OFF-12); the heading `Regions`; the region entries (OFF-17), or `No offline regions yet` when there is no region; the storage lines and the limit sentence (OFF-22). Leaving the page (UI-2) MUST NOT stop or pause a download.

#### Downloading the visible area

**OFF-6 The area to download (apps only).** The area of a download MUST be the page's area (UI-4) as the latitude/longitude rectangle of DOM-13. It is taken again each time the Offline page is opened and does not change while the page is shown.

**OFF-7 Areas that cannot be downloaded (apps only).** With z the map zoom of the page's area (UI-4), the page MUST decide, in this order:

- z below 11: `Download visible area` MUST be disabled and the line below it MUST read `Zoom in to map zoom 11 or more to download an area`.
- Else, when the area crosses the 180° meridian: the button MUST be disabled and the line MUST read `Areas across the 180° meridian cannot be downloaded`.
- Otherwise the button MUST be enabled and the line MUST show the estimate (OFF-8).

**OFF-8 Download estimate (apps only).** For an area that can be downloaded, the line below the button MUST read `<w> × <h> km, <m> map tiles and <d> elevation tiles, about <t> min`, where:

- `<w>` is the area's width at its middle latitude and `<h>` its height, on the sphere of DOM-3, each in km with one decimal, within ±1 % or ±0.05 km, whichever is larger;
- `<m>` and `<d>` are the numbers of map tiles (OFF-9) and elevation tiles (OFF-10) of the region, stored or not, each within the ±2 % of OFF-9;
- `<t>` is the larger of the shown `<m>` and `<d>` divided by 5 requests per second (NET-5), in minutes, rounded up.

Appendix C.4 gives the first implementation's values for a 400 × 850 pt view at zoom 11 around Lauterbrunnen.

**OFF-9 Region contents: map tiles (apps only).** A region MUST contain every OpenTopoMap tile at tile zooms 6 to 17 that intersects the area's rectangle: at tile zoom n, the columns and rows (DOM-6) from the tile of the north-west corner to the tile of the south-east corner, inclusive, with latitudes clamped to the limit of DOM-2 and columns and rows to 0 … 2^n − 1. The tiles actually downloaded MAY differ in number from this set by ±2 %, for tiles touching the area's edges. Appendix C.4 gives the first implementation's counts for a fixed area.

**OFF-10 Region contents: elevation tiles (apps only).** A region MUST contain every Mapterhorn tile that intersects the area's rectangle extended north and south by the margin of its zoom, and east and west by the smallest extension that keeps at least that margin, measured along the parallel, at every latitude of the extended rectangle (on the sphere of DOM-3; clamped to the limit of DOM-2 and to ±180°). The margin is 1.5 km at zooms 14 and 13, 6 km at 12, 25 km at 11 and 150 km at 10. Tiles are counted as in OFF-9, with the same ±2 % allowance.

**OFF-11 Complete region (apps only).** A region is complete when every one of its tiles, map and elevation, is stored or known not to be published (HTTP 404, NET-9). A region MUST NOT be shown or used as complete while any of its tiles could not be obtained for another reason.

**OFF-12 Starting a download (apps only).** Tapping the enabled `Download visible area` MUST add a region for the area to the top of the region list and start its download. The button MUST then be disabled, with the line `Added to the list below.`, until the Offline page is opened again; after that the same area can be added again as a new region. Only one region MUST download at a time; a region added while another one downloads MUST wait, and regions download in the order they were added. A tile already stored MUST become part of the region without a request, whatever its age; it is revalidated when it is used online (OFF-21). Apart from OFF-7, the size of an area MUST NOT be limited, and a download MUST start without checking the free storage; low storage pauses it (OFF-16).

**OFF-14 Background download (apps only).** A region download MUST continue while the app is in the background or the screen is off (iOS: as far as the platform allows, IOS-5), and MUST use any network connection, mobile data included, without asking. While any region downloads, and only then, an ongoing, silent progress notification of the platform MUST show the title `Downloading offline map` and the progress `<p> %` of the region being downloaded (OFF-15). Where the platform requires a permission for this notification, the app MUST ask for it when the user starts a download while it is not granted; after a refusal the download MUST still run, without a notification. Exception: the iOS app shows no notification during a download and asks for no permission for it (IOS-5).

**OFF-15 Progress (apps only).** A region's progress is the number of its tiles that are stored or known missing, divided by the number of its tiles, map and elevation together, in percent, rounded down; 0 % before the number of tiles is known. It MUST show 100 % only when the region is complete. The region list and the notification show the same progress.

**OFF-16 Interrupted download (apps only).** A download interrupted by the device going offline (DOM-29), by low device storage (STORE-4, IOS-6), by the end of the app's process or by a device restart MUST resume by itself, without user action, once the device is online and the storage is no longer low (iOS: at the latest when the app is next in the foreground, IOS-5). Tiles already stored MUST NOT be fetched again. A tile that fails for any reason other than HTTP 404 MUST be tried again later (NET-10); meanwhile it stays unobtained and the region incomplete.

#### Regions

**OFF-17 Region list (apps only).** The Offline page MUST list the regions newest first, by when they were added. Each entry (UI-30) MUST show the region's name, its status line (OFF-18) and a delete button with the accessible name `Delete region` (OFF-19). The name is the coordinates of the map centre when the Settings page was opened (UI-4), not the middle of the area's rectangle, in the format chosen with `Coordinates` (MAP-10), following a change of that setting. Regions cannot be renamed and are not outlined on the map.

**OFF-18 Region status lines (apps only).** The status line of a region MUST read, and MUST update while the page is shown:

- `<date> · <size> MiB` when the region is complete: `<date>` is the day the download completed, in the device's time zone, as `yyyy-MM-dd`; `<size>` is the size of all its tiles, map and elevation (STORE-3), counting tiles it shares with other regions or with browsing in full.
- `Downloading <p> %` for the region being downloaded while the download runs, also while only a failed tile waits for its retry (NET-10).
- `Waiting` for a region waiting for another region to finish first, and for the next region while its download is about to start.
- `Incomplete (<p> %) · waiting for network` for the next region to download (the oldest one not complete) while the device is offline (DOM-29), also before its download has started.
- `Incomplete (<p> %) · waiting for storage` for the next region to download while its download is paused, or cannot start, because the device's storage is low, also before its download has started.

**OFF-19 Delete a region (apps only).** Tapping a region's delete button MUST open a confirmation dialog reading `Delete the offline region <name>?`, with `<name>` as in the entry, and the buttons `Delete` and `Cancel`. Every way of closing it other than `Delete` MUST leave the region unchanged. `Delete` MUST remove the region from the list at once (in the next frame) and stop its download if it runs; no further request MUST be made for it, and the next waiting region then starts. A deletion interrupted by the end of the app's process MUST be completed at the next start; the region does not come back.

**OFF-20 Shared tiles survive (apps only).** Deleting a region MUST NOT remove any tile that another region uses; such tiles stay in that region. The deleted region's other tiles MUST become browsed tiles with their last use unchanged, which the browsed limit then trims, least recently used first (STORE-2).

#### Freshness and storage

**OFF-21 Freshness of stored tiles (apps only).** A stored tile or 404 record, browsed or of a region, MUST be used and revalidated as NET-7 specifies. A changed tile (HTTP 200) MUST replace the stored one and keep its region memberships. Without network, or when the revalidation fails for any reason, the stored tile or record MUST be used whatever its age.

**OFF-22 Storage usage (apps only).** The Offline page MUST show the size of all stored tiles, regions and browsed together, per kind, as `Map tiles: <n> MiB` and `Elevation tiles: <n> MiB` (STORE-3), measured again each time the page is shown; a removal of tiles (browsed tiles trimmed or cleared, tiles of a deleted region removed) MUST show in the number of their kind within 10 s (±1 MiB). Below them it MUST show `Browsed tiles are kept up to <n> MiB each for map and elevation; the least recently used are removed first.`, where `<n>` is the chosen `Browsed tiles limit`.

**OFF-23 Offline use of a region (apps only).** Without network, inside the area of a complete region, the app MUST work as online: the map MUST show no blank tile at map zooms 5 to 17; the altitude MUST be known wherever it is known online; horizon profiles MUST be complete wherever they are complete online; the overlay MUST show the same state for every cell as online, at map zoom 11 or more.

**OFF-24 Clear browsed tiles (apps only).** The button `Clear browsed tiles` in the Settings page's Storage section MUST remove, without asking for confirmation, every browsed map and elevation tile, including the records of unpublished browsed elevation tiles. Region tiles MUST be kept. The line below the button MUST then read `Browsed tiles cleared`, or, when some browsed tiles could not be removed, `Browsed tiles could not be cleared`; the other browsed tiles are removed all the same and stay removed. The line MUST stay until the user leaves the Settings page.

**OFF-25 No clearing while regions download (apps only).** While any region is not complete (downloading, waiting or incomplete), `Clear browsed tiles` MUST be disabled and the line below it MUST read `Not available while a region is downloading`; the button is enabled once every region is complete, also while the page is shown. When the Settings page opens, until the regions' state is known, the button MUST be disabled without that line.

### 3.9 My location

**LOC-1 Location button.** The map screen MUST show a location button, online and offline, also when no map tile of the visible area is available. It is placed, styled and kept uncovered as UI-12, UI-14, UI-17 and UI-23 specify.

**LOC-2 Button states.** The button MUST show which of three states it is in, with the icons of UI-37:

- **idle**: no fresh position (LOC-12) is known and the user is not waiting for one, or a tap found location switched off on the device, or location access was found withdrawn (LOC-3). The idle icon, fully opaque. The button is idle at launch.
- **waiting**: the user tapped the button while no fresh position was known (LOC-14). The idle icon, pulsing as UI-37 and UI-52 specify.
- **ready**: a fresh position is known, and since it arrived no tap found location switched off and access was not found withdrawn (LOC-3). The ready icon, fully opaque.

**LOC-3 State changes.** The button's state MUST change only as in this table; the actions happen in the order listed. "Access allowed" means precise or approximate access.

| Event | From idle | From waiting | From ready |
| --- | --- | --- | --- |
| Tap, access not allowed | ask for access (LOC-4); stays idle | ask; idle (access withdrawn) | ask; idle (access withdrawn) |
| Tap, access allowed, location switched off on the device | switched-off notice (LOC-10); idle | switched-off notice; idle | switched-off notice; idle |
| Tap, access allowed, location on | waiting | idle | centre the map (LOC-13); stays ready |
| A fresh position arrives | ready | ready | ready |
| The position turns old (LOC-12) | idle | stays waiting | idle |
| Access found withdrawn, when it is read (LOC-7) | the dot removed (LOC-11), no notice; stays idle | the dot removed, no notice; idle | the dot removed, no notice; idle |

LOC-5 handles the answer to an access request; LOC-9 adds a notice to taps under approximate access.

**LOC-4 Asking for location access.** The app MUST ask for location access only when access is not allowed yet and the user either taps the location button or selects `My location` for `Start at` (LOC-6); it MUST NOT ask at launch or at any other moment. It MUST ask for access while the app is in use only, offering precise and approximate location where the platform offers that choice, and MUST NOT ask for access in the background.

**LOC-5 Answer to a request from the button.** After the user answers the dialog that a tap asked for:

- precise or approximate access allowed: the tap MUST be handled as a tap with that access (LOC-3): centring when ready, otherwise waiting;
- access refused, and the platform would show the dialog again: nothing else MUST happen; the button keeps its state, and the next tap asks again;
- access refused, and the platform no longer shows the dialog (refused for good): the notice `Location access is off for Sunshine.` MUST be shown, whose `Settings` opens the app's page in the system settings, and the button MUST turn idle.

While access is refused for good, every tap MUST show that notice again (the platform answers without a dialog), and the button MUST stay idle.

**LOC-6 Asking from the Settings page.** When the user selects `My location` for `Start at` (SET-8) while access is not allowed, the app MUST ask for access whenever the platform would still show the dialog, also when `My location` is selected again. `My location` MUST stay selected whatever the answer, and the map MUST NOT move then. The Settings page shows the note of SET-8 and none of the notices of LOC-8.

**LOC-7 Access changed outside the app.** The app MUST read the current location access at each tap of the location button and each time it returns to the foreground. When the user allowed access in the system settings meanwhile, the position dot MUST appear once a position arrives, without a further tap, and the note of SET-8 MUST disappear.

**LOC-8 Notices.** The notices of this section MUST be transient, non-blocking messages that follow the platform's conventions, shown as UI-22 specifies, each with one text and the action `Settings`. A notice MUST stay at least 8 s unless the user uses its action or dismisses it, or another notice replaces it; while a screen reader is on, where the platform can tell, it MUST stay until one of these happens (WCAG 2.2.1). A new notice MUST replace the one shown instead of waiting behind it. Web: the notices have no action (WEB-13) and are announced as status messages (UI-46).

**LOC-9 Approximate location.** When only approximate access is allowed, the dot and its accuracy circle MUST be drawn as for any position, with the accuracy the device reports. Each tap of the location button with location on MUST then also show the notice `Approximate location only. Allow precise location for your exact position.`, after the centring when the button is ready; its `Settings` opens the app's page in the system settings.

**LOC-10 Location switched off.** When access is allowed, location is switched off on the device and the user taps the location button, the app MUST show the notice `Location is switched off.`, whose `Settings` opens the device's location settings. The button MUST turn or stay idle, and the map MUST NOT move. A dot already shown stays and turns old (LOC-12), as no fresh position arrives.

**LOC-11 Position dot.** While location access is allowed and the map screen is visible, the map MUST show the device's latest position as a dot at that position (±0.0001°), with a translucent circle around it whose radius is the position's reported horizontal accuracy (±10 %). A position whose accuracy is not reported MUST be drawn without a circle (apps only: browsers always report an accuracy). Before any position is known, no dot MUST be drawn. A fresh position MUST be drawn in red, an old one in grey (LOC-12), in the colours of UI-34 and the stacking order of UI-11. The dot MUST NOT show a direction (no heading arrow, no compass).

**LOC-12 Fresh and old positions.** A position is **fresh** when it was received while the map screen was visible, at most F ago, F being a time from 20 s to 60 s that the agent chooses (PROJ-14). Any other position is **old**: the device's last known position from before the map screen was shown (app launch, or return from a page), or a position received more than F ago. The next fresh position MUST turn the dot back to red, at the new position. Time in the background MUST NOT make a position old: a position that was fresh when the app went to the background is still fresh when the map screen returns, and turns old at the latest F after the return unless a new position arrives first.

**LOC-13 Centre on the position.** A tap of the location button in the ready state MUST move the map so that its centre is the latest fresh position (±0.0001°), keeping the zoom level (±0.01). The move happens at once (UI-52). Apart from such a tap, the map MUST move to the position only once after launch when `Start at` is `My location` (MAP-5); a new position MUST never move the map by itself.

**LOC-14 Wait for a position.** The waiting state (LOC-3) MUST last without a time limit and without a timeout message until a fresh position arrives; the button then shows ready, and the map MUST NOT move (a second tap centres it), apart from the start move of MAP-5. A tap that ends the waiting MUST NOT move the map; position updates continue and the dot is still drawn. Location access found withdrawn also ends it (LOC-3). The waiting state MUST survive rotations and page visits (UI-3, UI-6).

**LOC-15 Updates only while visible.** The app MUST receive position updates only while the map screen is visible, at most one per second (it takes at most one position per second, however often the platform reports one), requested at the platform's highest accuracy (satellite positioning, plus network-based positions when available). It MUST stop them when the app goes to the background, when the screen turns off and when a page (Settings, Offline, Search) replaces the map, and MUST resume them when the map screen is visible again. Positions MUST also be received without any network connection (satellite positioning alone).

Platform differences: AND-4, AND-5, IOS-4, WEB-2 and WEB-13.

### 3.10 Place search

**SRCH-1 Search entry.** The search pill (MAP-9) MUST show a search icon to the left of the coordinates (place in UI-12, UI-14 and UI-17, symbol in UI-37). Icon and coordinates together MUST be one touch target; a tap anywhere on it MUST open the search page, online and offline.

**SRCH-3 Search page.** The search page MUST fill the window as UI-26 specifies, with the elements and layout of UI-31. The search field's placeholder MUST be `Search places or coordinates`; its clear button, shown while the field is not empty, empties it. While the list shows at least one entry, it MUST end with the attribution line `Search: Photon by komoot, © OpenStreetMap contributors`, in which `Photon` links to https://photon.komoot.io/ and `OpenStreetMap` to https://www.openstreetmap.org/copyright. The About section credits Photon as ABOUT-2 specifies.

**SRCH-4 Opening and leaving the page.** Each time the search page opens, the field MUST be empty and focused, with the keyboard shown. Leaving the page and rotating the device follow UI-2, UI-3 and UI-6. In this section, the crosshair is the centre of the page's area (UI-4): every search on the page uses it for the location bias, the distances and the order.

**SRCH-5 Handling the text.** After every change of the text, and after every change between online and offline (DOM-29) while the page is shown, the page MUST handle the current text as follows:

1. Field empty or only spaces: no entries.
2. Text recognised as coordinates (SRCH-22): the coordinates entry only (SRCH-25), no request.
3. Otherwise, at once: the saved matches (SRCH-19).
4. Then, only while online and when the normalized text (SRCH-8) has at least 3 characters (spaces between words count): once the text has not changed for a pause from 250 ms to 1 s that the agent chooses (PROJ-14), the entries of a reusable saved answer (SRCH-21), or else a request to Photon, whose answer's entries replace the saved matches (SRCH-17).

Each change MUST cancel the handling of the previous one, including a request in progress, whose answer MUST NOT be shown; so at most one request is in progress (NET-5). A failed request MUST NOT be retried (NET-10).

**SRCH-6 Notices and the empty result.** The notice line and `No places found` MUST follow this table; the notice line is empty in every other situation:

| Situation | Entries | Notice line | `No places found` |
| --- | --- | --- | --- |
| Field empty or only spaces | none | `Offline · showing saved places` when offline, else none | no |
| Coordinates | the coordinates entry | `Offline · showing saved places` when offline, else none | no |
| Name text, right after the change | saved matches | `Offline · showing saved places` when offline, else none | only when offline and there is no saved match |
| Online, 3 characters or more, after the pause of SRCH-5, reusable saved answer | the saved answer's entries | none | when the answer has no entries (no result left after SRCH-11) |
| Online, request in progress | saved matches | `Searching…` | no |
| Request answered | the answer's entries | none | when the answer has no entries (no result left after SRCH-11) |
| Request failed (NET-6, NET-9) | saved matches | `Search unavailable · showing saved places` | when there is no saved match |

**SRCH-8 Request form.** A request MUST be an HTTPS GET of `https://photon.komoot.io/api/?q=<text>&lat=<lat>&lon=<lon>&limit=10`, with no other parameters (no language):

- `<text>` is the normalized text: trimmed, every run of whitespace replaced by one space, lower case (independent of the device language), percent-encoded as UTF-8, a space as `%20`;
- `<lat>` and `<lon>` are the crosshair's latitude and longitude rounded half up (DOM-33) to one decimal, written with one decimal and a dot: the rounded crosshair. The exact crosshair MUST NOT be sent.

Examples:

- ` Eiger  ` with the crosshair at 46.6863° N, 7.8632° E → `https://photon.komoot.io/api/?q=eiger&lat=46.7&lon=7.9&limit=10`.
- `Blüemlisalp  Hütte` → the decoded `q` is `blüemlisalp hütte`; the URL holds `q=bl%C3%BCemlisalp%20h%C3%BCtte`.
- Crosshair at 32.68° S, 70.62° W → `lat=-32.7&lon=-70.6`.

**SRCH-11 Results of an answer.** The app MUST read Photon's results in their order. From each it uses: `name`, `street`, `housenumber`, `osm_type` with `osm_id` (together the place's key, e.g. `N31664302`), `osm_key`, `osm_value`, `type`, `city`, `county`, `state`, `countrycode`, the position (longitude, latitude) and, when present, `extent` (west, north, east, south). Empty or blank values count as missing. A result MUST be left out when it has neither a name nor a street, or when its latitude is beyond the Web-Mercator limit (DOM-2). Every kind of place is listed (peaks, huts, lakes, settlements, stations, streets, addresses and any other).

**SRCH-12 Entry title.** An entry's title MUST be the result's name; without a name, its street, a space and its house number, or the street alone when there is no house number.

**SRCH-13 Type label.** An entry's type label MUST be, the first rule that applies:

- `address` for a result without a name but with a house number;
- `street` when `osm_key` is `highway` and `type` is `street`;
- `osm_key` with `_` replaced by spaces when `osm_value` is `yes`;
- `osm_value` with `_` replaced by spaces.

**SRCH-14 Second line.** An entry's second line MUST be its type label, then `·` and its place, region and country code joined by a comma and a space (`, `), each left out when missing; the label alone when all three are missing. The place is the result's `city`, else its `county`; the region is its `state`; the country code is its `countrycode` (two letters, as Photon gives it).

Example: the Eiger (`natural=peak`, city Grindelwald, state Bern/Berne, country code CH) → `peak · Grindelwald, Bern/Berne, CH`.

**SRCH-15 Distance.** An entry's distance MUST be the great-circle distance (DOM-3) from the crosshair to the entry's position, written as DOM-32 specifies and rounded half up (DOM-33):

- when it rounds to less than 1000 m in tens of metres: whole tens of metres;
- else when it rounds to less than 10.0 km in tenths of a kilometre: kilometres with one decimal;
- else whole kilometres.

Examples: 4 m → `0 m`; 168.7 m → `170 m`; 996 m → `1.0 km`; 1497 m (REF-80) → `1.5 km`; 9960 m → `10 km`; 16 249 m (REF-80) → `16 km`.

**SRCH-16 Merged duplicates.** Going through the entries in the order SRCH-17 or SRCH-19 gives, an entry MUST be left out when an entry already kept has the same name, ignoring case and accents as SRCH-18 compares, and lies within a radius from 200 m to 500 m of it that the agent chooses (PROJ-14; great-circle distance, DOM-3). The kept entry keeps its own label, position and distance.

**SRCH-17 Entries of an answer.** When the answer for the current text arrives, or its saved answer is reused, the list MUST show that answer's entries instead of the saved matches: merged going through them in Photon's order (so that the duplicate kept is Photon's first), at most 10, then sorted by distance from the crosshair (the distance itself, not its rounded text), nearest first; entries at equal distance keep Photon's order.

Example: crosshair at 46.6863° N, 7.8632° E; Photon answers `eig` with these 10 results, in this order, all with state Bern/Berne and country code CH:

| # | Name | Tag (Photon type) | City | Position | Distance |
| --- | --- | --- | --- | --- | --- |
| 1 | Eiger | `natural=peak` | Grindelwald | 46.5776321° N, 8.0054694° E | 16 249 m |
| 2 | Eigergletscher | `railway=station` | Grindelwald | 46.574801° N, 7.9748643° E | 15 047 m |
| 3 | Eigergletscher | `natural=glacier` | Lauterbrunnen | 46.5684555° N, 7.9882042° E | 16 212 m; 1240 m from #2 |
| 4 | Eigerstrasse | `highway=residential` (street) | Unterseen | 46.6837746° N, 7.8439329° E | 1497 m |
| 5 | Eigerstrasse | `highway=service` (street) | Unterseen | 46.6837633° N, 7.8441848° E | 1478 m; 19 m from #4 |
| 6 | Eiget | `place=locality` | Sigriswil | 46.7095691° N, 7.7293438° E | 10 531 m |
| 7 | Eigergletscher | `place=locality` | Grindelwald | 46.5759874° N, 7.9755618° E | 14 969 m; 142 m from #2 |
| 8 | Eiger Mushroom | `natural=cliff` | Lauterbrunnen | 46.5781448° N, 7.9935324° E | 15 610 m |
| 9 | Eiger Nordwand | `place=locality` | Grindelwald | 46.5798674° N, 8.0036078° E | 15 969 m |
| 10 | Eigen | `place=locality` | Spiez | 46.6720798° N, 7.6960974° E | 12 846 m |

→ #5 and #7 are left out; the list reads, from top to bottom: `Eigerstrasse` / `street · Unterseen, Bern/Berne, CH` / `1.5 km`; `Eiget` / `locality · Sigriswil, Bern/Berne, CH` / `11 km`; `Eigen` / `locality · Spiez, Bern/Berne, CH` / `13 km`; `Eigergletscher` / `station · Grindelwald, Bern/Berne, CH` / `15 km`; `Eiger Mushroom` / `cliff · Lauterbrunnen, Bern/Berne, CH` / `16 km`; `Eiger Nordwand` / `locality · Grindelwald, Bern/Berne, CH` / `16 km`; `Eigergletscher` / `glacier · Lauterbrunnen, Bern/Berne, CH` / `16 km`; `Eiger` / `peak · Grindelwald, Bern/Berne, CH` / `16 km`.

**SRCH-18 Name matching.** A saved place MUST match the text when every word of the text begins a word of the place's title. Both are compared in lower case without diacritical marks (each letter is decomposed and its marks such as diaeresis, acute, grave, circumflex and tilde are removed; after lower-casing, `ß` becomes `ss`, `æ` becomes `ae` and `ø` becomes `o`, which folds `Æ` and `Ø` too). Words are runs of letters and digits; any other character separates words. The words of the text may come in any order. A text without any word matches nothing.

**SRCH-19 Saved matches while typing.** The saved matches of a text that is not coordinates MUST be the saved places (SRCH-20) of any age whose title matches it (SRCH-18): sorted by distance from the crosshair, nearest first, then merged (SRCH-16), at most 10. They are listed at once after every change of the text (SRCH-5).

**SRCH-20 Saved places and saved answers.** Every result Photon returns that SRCH-11 does not leave out MUST be saved on the device as a saved place, and every answer as a saved answer, empty answers included and whether or not it is shown, with what SRCH-17, SRCH-19, SRCH-21 and SRCH-28 need to show them later, also offline, and nothing more. A place Photon returns again MUST replace its saved copy, so that each OpenStreetMap object is saved once. Saved places and saved answers are stored (STORE-1) until the user clears them (SRCH-29). Typed coordinates MUST NOT be saved.

**SRCH-21 Reuse of saved answers.** While online, a saved answer MUST be reused when its normalized text and its rounded crosshair equal those of the current search and it arrived less than the `Reuse searches for` period ago (SET-15, NET-8): its entries are shown as for an answer (SRCH-17), at the time step 4 of SRCH-5 gives, without a request. A saved answer of that age or older MUST NOT be shown; a new request is sent instead, and its answer replaces the saved one. Offline, no saved answer is used.

**SRCH-22 Coordinates as search text.** Text in one of these formats MUST be recognised as coordinates (REF-78, REF-79), offline and online, without a request, when its values are in range (SRCH-23). Leading and trailing spaces are ignored.

- **Decimal degrees:** two numbers, whole or with a dot and decimals, with an optional `+` or `-`, separated by a comma, spaces or both, each optionally followed by `°` and then optionally by a hemisphere letter (`N` or `S` for the latitude, `E` or `W` for the longitude, upper or lower case), with optional spaces in between. Either both numbers have a hemisphere letter, one a latitude letter and the other a longitude letter, in either order, and neither has a minus sign; `S` and `W` make the value negative. Or neither has a letter; then the latitude comes first, and south and west are negative.
- **Degrees, minutes, seconds:** two values, each of 1 to 3 digits of whole degrees with `°`, 1 or 2 digits of whole minutes with `′` (U+2032), `'` (U+0027), `’` (U+2019) or `‘` (U+2018), 1 or 2 digits of seconds with an optional decimal part and `″` (U+2033), `"` (U+0022), `”` (U+201D) or `“` (U+201C), and a hemisphere letter as above (required for both values); spaces between the parts and an optional comma between the values are allowed.
- **Swiss grid LV95:** two numbers of 7 digits with an optional decimal part, the digits optionally grouped as 1, 3 and 3 digits by `'` or `’`, separated by a comma, spaces or both. The one starting with `2` is the easting, the one starting with `1` the northing, in either order. They are converted to WGS84 by SRCH-24.

Other spellings of coordinates MAY be recognised too, within the ranges of SRCH-23.

**SRCH-23 Coordinate ranges.** Coordinates MUST be accepted only with latitudes within the Web-Mercator limit (DOM-2), longitudes from −180° to 180°, minutes and seconds below 60 and, for LV95, a converted position inside LV95's area of use (DOM-1). Text not recognised as coordinates, including text in these formats with values out of range, MUST be searched as a name (SRCH-5).

**SRCH-24 LV95 to WGS84.** Typed LV95 coordinates (easting E, northing N, in metres) MUST be converted to WGS84 with swisstopo's approximate formulas for LV95 → WGS84:

```
y = (E − 2 600 000) / 1 000 000          x = (N − 1 200 000) / 1 000 000
λ' = 2.6779094 + 4.728982·y + 0.791484·y·x + 0.1306·y·x² − 0.0436·y³
φ' = 16.9023892 + 3.238272·x − 0.270978·y² − 0.002528·x² − 0.0447·y²·x − 0.0140·x³
longitude = λ' · 100 / 36,  latitude = φ' · 100 / 36   (degrees)
```

Examples (±0.000001°; see also REF-74, REF-75):

- E 2 700 000, N 1 100 000 → 46.044127° N, 8.730499° E.
- E 2 632 479, N 1 170 652 (Interlaken) → 46.686295° N, 7.863194° E.
- E 2 600 000, N 1 200 000 → 46.951081° N, 7.438637° E.

**SRCH-25 Coordinates entry.** Recognised coordinates MUST be the list's only entry. Its title MUST be the typed values in the map's format for their kind, whatever the `Coordinates` setting: decimal degrees in the `Decimal` format and degrees, minutes, seconds in the `Degrees, minutes, seconds` format of MAP-10; LV95 as the typed easting and northing, not converted back from the position, in the `Swiss grid LV95` format of MAP-10 (whole metres rounded half up, easting first). Its second line MUST be `coordinates`, and its distance is from the crosshair (SRCH-15).

Example: `1170652 2632479` → `2'632'479, 1'170'652` (not `2'632'479, 1'170'651`, which converting back from the position would give).

**SRCH-27 Choosing a result.** A tap anywhere on an entry MUST return to the map with the entry's position as the map centre (±0.0001°), at the zoom of SRCH-28. The map MUST be shown already there: no animated move from the previous view. The selected time and the overlay MUST stay as they were, and the search text MUST NOT be kept. Choosing counts as the user moving the map: when `Start at` is `My location` and no fresh position has arrived yet since launch, the map MUST NOT move to the first position later (MAP-5).

**SRCH-28 Zoom on choosing.** The zoom after choosing MUST be:

- for an entry with an area (Photon's extent) that does not fit into the map at zoom 13 when the map is centred on the entry's position: the largest zoom at which it fits, but at least 5;
- for every other entry, coordinates included: the current zoom, but at least 13 and at most 17.

The area fits at zoom z when, in Web Mercator with a world 512 · 2^z pt wide, the area's edge farthest from the entry's position in each direction lies within the map's half width and half height: z\_fit = min(log₂(W / 2 / (512 · dx)), log₂(H / 2 / (512 · dy))). Here W × H is the map's size in pt when the search page was opened (UI-4), dx is the larger distance in normalized Mercator x (world width 1) from the entry's position to the area's west and east edges, and dy likewise to its north and south edges.

Example:

- Map 400 × 800 pt at zoom 12; the user chooses an entry at 46.0° N, 8.0° E whose area is 45.5° to 46.5° N and 7.5° to 8.5° E → centre 46.0° N, 8.0° E (±0.0001°), zoom 8.14 (±0.01).

**SRCH-29 Clear saved places.** The button `Clear saved places` on the Settings page (its place in SET-2) MUST remove every saved place and every saved answer, without asking for confirmation, and the Settings page MUST then show `Saved places cleared` below the button. When the removal fails, the page MUST show `Saved places could not be cleared. Try again.` in the same place instead, and the button stays enabled. Map and elevation tiles, regions and settings MUST be kept. The line MUST stay until the user leaves the Settings page.

Platform differences: AND-9, IOS-8, NET-2, WEB-9, WEB-10, WEB-14 and WEB-22.

### 3.11 Settings, About and debug info

#### Settings button and page

**SET-1 Settings button.** The map screen MUST show a Settings button with the `settings` gear icon and the accessible label `Settings`, placed as UI-14 and UI-17 specify. Tapping it MUST open the Settings page. Leaving the Settings page MUST return to the map as UI-2 and UI-3 specify.

**SET-2 Settings page.** The Settings page (UI-26, UI-27) MUST show, in the apps, first the entry `Offline maps` (OFF-4), then the sections `Display`, `Map`, `Calculation`, `Storage`, `Debug` and `About`, in this order, each with the entries of the table under SET-5, in their order. Every entry MUST show its current value. The page MUST keep its scroll position when it is shown again after the `Custom resolution` page or the Offline page (across a rotation: UI-6).

**SET-3 Choice entries.** `Coordinates`, `Start at`, `Shade resolution`, `Browsed tiles limit` and `Reuse searches for` are choice entries (UI-27) that show the selected option's text. Tapping one MUST open its choice dialog (UI-28), a single choice that follows the platform's conventions, listing every option in the order of the table under SET-5, with the selected one marked. Choosing an option MUST select it and apply it at once, with no further confirmation; every other way of leaving the choice MUST change nothing.

**SET-4 Switch entries.** `Keep screen on` and the four debug switches are switch entries (UI-27).

**SET-5 Changes take effect at once.** A change of any setting MUST take effect as soon as it is made (`Overlay opacity` at the latest when the user lets go of the slider, SET-9; `Custom resolution` when its page is left, SET-12), without restarting the app and without leaving the Settings page.

The Settings page's entries, in order, with the settings' allowed values and defaults:

| Section | Entry | Allowed values, in order | Default | Rule |
| --- | --- | --- | --- | --- |
| `Display` | `Coordinates` | `Decimal`, `Degrees, minutes, seconds`, `Swiss grid LV95` | `Decimal` | SET-6 |
| `Display` | `Keep screen on` | off, on | off | SET-7 |
| `Map` | `Start at`, with its note when shown | `Last view`, `My location`, `Alps overview` | `Last view` | SET-8 |
| `Map` | `Overlay opacity` | 20 % to 90 % in steps of 10 % | 60 % | SET-9 |
| `Calculation` | `Shade resolution` | `Fast`, `Normal`, `Detailed`, `Custom` | `Normal` | SHADE-15 |
| `Calculation` | `Custom resolution`, only while `Custom` is selected | two values (SET-11) | the values of `Normal` | SET-11 |
| `Storage` | `Browsed tiles limit` and its note (apps only) | `128 MiB`, `256 MiB`, `512 MiB`, `1024 MiB`, `2048 MiB` | `512 MiB` | SET-13 |
| `Storage` | the button `Clear browsed tiles` and its status line (apps only) | – | – | OFF-24, OFF-25 |
| `Storage` | `Reuse searches for` and its note | `1 hour`, `1 day`, `7 days`, `30 days`, `365 days` | `30 days` | SET-15 |
| `Storage` | the button `Clear saved places` and its status line | – | – | SRCH-29 |
| `Debug` | the switches `Timings`, `Tiles`, `Day state`, `Agreement check` | off, on (each) | off | DEBUG-1 |
| `About` | the version, the licence, the attributions and the credits | – | – | ABOUT-2 |

#### Display

**SET-6 Coordinates.** `Coordinates` MUST set the format (MAP-10) of the selected location's coordinates on the map and of every other position the app shows in that format, such as region names (OFF-17).

**SET-7 Keep screen on.** While `Keep screen on` is on and the map screen is in front, the device's screen timeout MUST NOT turn the screen off. On every page, while the app is in the background and while the switch is off, the screen timeout MUST apply. The user can always turn the screen off by hand. Web: the website MUST hold the browser's screen wake lock while the map screen is visible and the switch is on, and request it again when the page becomes visible again; where the browser cannot keep the screen on, the entry MUST NOT be shown.

#### Map

**SET-8 Start at.** `Start at` MUST set the view the map shows at launch (MAP-5). Selecting `My location` while location access is not allowed MUST ask for access as LOC-6 specifies. While `My location` is selected and access is not allowed, the page MUST show below `Start at` the note `Location access is off: the map opens at the last view.`; access MUST be checked again whenever the Settings page returns to the foreground (LOC-7).

**SET-9 Overlay opacity.** `Overlay opacity` is a slider entry (UI-27) with one position per allowed value, its value shown as `<n> %`. While the user drags, the value text MUST follow the slider; the new opacity MUST be stored and shown on the map at the latest when the user lets go. Its effect is specified in SHADE-8 and UI-34.

#### Calculation

**SET-11 Custom resolution page.** While `Custom` is selected, the link entry `Custom resolution` MUST be shown directly below `Shade resolution`, and tapping it MUST open the `Custom resolution` page (UI-26, UI-29); while another preset is selected, the entry MUST NOT be shown. The page MUST show these two values:

| Label | Allowed values | Default |
| --- | --- | --- |
| `Sun & shade cell` | 1 to 8 pt, whole numbers | `2 pt` |
| `Sun & shade step` | 5, 10, 15, 20, 30 min | `5 min` |

Until the user changes them, the values MUST be the defaults, those of `Normal`. They MUST be kept when another preset is selected and apply again when `Custom` is selected again.

**SET-12 Custom values apply when the page is left.** Changes on the `Custom resolution` page MUST be stored and take effect when the user leaves the page (UI-2); adjusting a slider MUST NOT start a computation. When the values are unchanged on leaving, nothing is recomputed. Across a rotation or a recreation by the platform, values being edited behave as UI-6 and UI-7 say.

#### Storage

**SET-13 Browsed tiles limit (apps only).** `Browsed tiles limit` MUST limit the browsed tiles (OFF-1) as STORE-2 specifies. Below the entry the page MUST show the note `Lowering the limit removes the least recently used browsed tiles now.`

**SET-15 Reuse searches for.** `Reuse searches for` MUST set how long a saved search answer is reused (NET-8, SRCH-21). Below the entry the page MUST show the note `A search repeated within this time is answered without a request.`

#### Stored settings

**SET-17 Settings kept.** Every setting, the two `Custom resolution` values and the four debug switches, also when changed in quick succession, MUST be kept (STORE-1), together with the last view (MAP-6), whether the panel's details are expanded and whether the first-run hint has been dismissed. They MUST be read before the map is first shown, so that the first map already follows them. Web: the website MUST keep them in the browser's storage for the site, across reloads and later visits in the same browser; clearing the site's data restores every default. When the browser refuses that storage, the website MUST keep working without saving: a change takes effect as usual, and every default applies at the next page load (WEB-10).

**SET-18 Defaults.** When no value is stored for a setting, its default (table under SET-5) MUST apply; the details are then collapsed, the hint is not dismissed, and there is no last view (DOM-4).

**SET-19 Unreadable or disallowed values.** When a stored value cannot be read (e.g. stored as another type) or is not one of its setting's allowed values, that setting alone MUST use its default, and the Settings page MUST show that default; every other setting MUST keep its stored value. Each of the two `Custom resolution` values falls back on its own, to its default. A last view that DOM-14 counts as missing is no last view. When the stored settings as a whole cannot be read, every default MUST apply. The app MUST NOT fail to start because of stored values.

#### About

**ABOUT-1 Attribution on the map.** The map screen MUST credit its data sources in the attribution card with exactly these two lines and links:

- `Map data: © OpenStreetMap contributors, SRTM | Map style: © OpenTopoMap (CC-BY-SA)`: `OpenStreetMap` links to https://www.openstreetmap.org/copyright, `OpenTopoMap` to https://opentopomap.org and `CC-BY-SA` to https://creativecommons.org/licenses/by-sa/3.0/;
- `Elevation: © Mapterhorn and its sources`: `Mapterhorn` links to https://mapterhorn.com/attribution/.

At every launch the card MUST be shown expanded as the top card, and MUST collapse to the attribution button at the first map gesture, at the first tap on the map, or 5 s after it was shown, whichever comes first; the gesture or tap acts on the map as usual. The button has the accessible description `Map attribution`; a tap on it MUST show the card again, expanded, with the same rule for collapsing. While the first-run hint is shown, it holds the two lines in place of the card (MAP-14). Layout: UI-14, UI-17, UI-50.

Example: the map is shown at any zoom → either the card or the attribution button is visible, except while the first-run hint holds the two lines (MAP-14).

**ABOUT-2 About section.** The About section MUST show exactly these lines, in this order (UI-27); tapping a line MUST open the address given for it, and the other lines are not links:

| Line | Text | Address |
| --- | --- | --- |
| Version | `Sunshine <version name>` (AND-2, IOS-2, WEB-2) | – |
| Licence | `Licence: Apache-2.0` (ABOUT-4) | `https://www.apache.org/licenses/LICENSE-2.0` |
| Map attribution | the map data line of ABOUT-1 | `https://www.openstreetmap.org/copyright` |
| Elevation attribution | the elevation line of ABOUT-1 | `https://mapterhorn.com/attribution/` (Appendix A) |
| Search attribution | `Search: Photon by komoot, © OpenStreetMap contributors` | `https://photon.komoot.io/` |
| Icon credit | `Icons: Material Symbols (Apache License 2.0)` | – |
| Font credit | `Font: Atkinson Hyperlegible Next and Mono (SIL Open Font License 1.1)` | – |

**ABOUT-4 Licence.** The code of each of the three implementations (the Android app, the iOS app and the website) MUST be licensed under the Apache License, version 2.0 (SPDX `Apache-2.0`). The map, elevation and search data, the icons and the fonts keep their own licences, credited in the About section.

#### Debug info

**DEBUG-1 Debug switches.** The `Debug` section MUST hold the switches `Timings`, `Tiles`, `Day state` and `Agreement check` in every build of the app, including the release build and the published website. Each switch MUST show one group of lines in the debug box. While `Agreement check` is off, the agreement check (DEBUG-7) MUST NOT run.

**DEBUG-2 Debug box.** While at least one debug switch is on, the map screen MUST show the debug box (UI-21); while every switch is off, it MUST NOT be shown. It MUST show the lines of the groups switched on, in the order `Timings`, `Tiles`, `Day state`, `Agreement check`, and within each group in the order of DEBUG-4 to DEBUG-7, one value per line.

**DEBUG-3 Values and formats.** Each line MUST show the value of the most recent computation of its kind since launch; before the first, it shows its label, the text before its first value, then a space and `–`, such as `Grid –`. Values MUST be recorded whether or not the box is shown, so that switching a group on shows the latest values at once; they are not kept across restarts. Durations are shown in ms or s, readable at a glance.

**DEBUG-4 Timings group.** `Timings` MUST show these four lines:

- `Horizon <t> (tiles <t>)`: the last horizon profile of the selected location, its total duration and the part spent loading its elevation tiles;
- `Sun periods <t>`: the last computation of the day's sun periods from a horizon profile;
- `Grid <t>, image <t>`: the last `Sun & shade` overlay computed for the selected time: the sun/shade grid and drawing its image;
- `Day <n> steps (<m> night) <t>`: the last `Sun & shade` day computed to its end: its number of steps, how many of them are overlay night steps (SHADE-5), and its duration.

**DEBUG-5 Tiles group.** `Tiles` MUST show these lines about elevation tiles, as far as the implementation can tell:

- `Grid tiles`, then the number of elevation tiles of the last `Sun & shade` grid (all parts of one step together) and how many of them came from the network, from storage on the device (apps only) and from memory, and how many were unavailable (missing, offline or failed);
- `Horizon tiles`, then the same for the last horizon profile of the selected location;
- `Memory`, then the memory that the elevation tiles kept in memory take now, if the implementation keeps tiles in memory between uses.

**DEBUG-6 Day state group.** `Day state` MUST show these lines about the `Sun & shade` day:

- `Day <c>/<n> steps, <cell> pt / <step> min`: its steps ready to be shown (TIME-17) of all its steps, its cell size and its step;
- `Area <w>×<h> pt, zoom <z>`: its area's width and height in whole pt, and its map zoom with one decimal, each rounded half up;
- `Reused <p> %`: the share of its area covered by cells reused from earlier days (SHADE-14), in whole percent, rounded half up; `Reused 0 %` when nothing is reused;
- `Cache`, then the number of computed days kept (SHADE-13) and, as far as the implementation can tell, the memory they take.

**DEBUG-7 Agreement check.** While `Agreement check` is on, the app MUST check every shown `Sun & shade` overlay one time, after it has stopped changing: at least 50 of its cells, chosen at random over its area, against the point tracer. An overlay that has already stopped changing when the check is switched on is checked at once. For each cell, the sunshine at an instant (sun, shade or unknown) at its sample point, at the overlay's time, with the sun position of the centre of the area that cell was computed for, is compared with the cell's state; a cell whose horizon profile cannot be computed is skipped. The line MUST read `Agreement …` while checking, then, until the next check starts, `Agreement <a> of <n> cells (<p> %)`, where `<n>` is the number of cells compared, `<a>` how many agree, and `<p>` = a × 100 / n rounded down (`0 %` when n = 0). A check MUST be abandoned, and never reported, when its overlay is no longer shown or the check is switched off; the line then reads `Agreement –`. The check MUST run in the background. Its horizon profiles MUST NOT change the `Horizon` lines nor the selected location's values.

Example: 49 of 50 cells agree → `Agreement 49 of 50 cells (98 %)`.

## 4 User interface

This section fixes what the user sees and can do on every platform: the screens, their elements and each element's content, order, conditions and place relative to the others, what gives way when room is short, every text, the palette and the colours that carry meaning, and the accessibility minimums. The layout is stated as properties (UI-10, UI-23), not as coordinates. Sizes and spacing beyond the stated minimums, corner radii, strokes, shadows, paddings, type sizes above the floor of UI-36, the drawing of each element and the durations of motion are the agent's design within the bounds stated (PROJ-13, PROJ-14); controls, pickers and dialogs follow the platform's conventions (UI-38). Appendix C.7 shows a reference layout, from draft 0.7, and where it falls short of this section.

Conventions: sizes are in pt at the default text size (UI-47): Android font scale 100 %, iOS Dynamic Type size Large, web 16 px text at 100 % zoom. A window is w × h pt; T, B, L and R are its safe area's top, bottom, left and right insets (UI-10). Colours are the tokens of UI-33 and UI-34, written as #RRGGBB, or #AARRGGBB where an opacity is part of the colour.

### 4.1 Screens and navigation

**UI-1 Screens.** The app MUST consist of exactly these screens: the map screen, shown at every launch; the Settings page; the Offline page (apps only) and the Custom resolution page, both sub-pages of the Settings page; the Search page.

Each page fills the whole window and replaces the map screen while it is shown; it is not a sheet, popup or side panel. Besides these screens the app shows only dialogs (the date and clock dialogs, the Settings choice dialogs, the region delete confirmation and the platform's permission dialogs) and transient notices (UI-22); the attribution card (UI-50) and the first-run hint (UI-20) are cards on the map screen. A link opens the device's browser outside the app (Web: another browser tab, WEB-16) and leaves the app's screen as it is. There is no splash screen, onboarding page, menu, tab bar or navigation drawer.

**UI-2 Moving between screens.** The user MUST move between screens only as listed. On every page the back arrow of its top bar and the platform's back navigation ("back" below) MUST do the same thing.

| From | Action | Result |
| --- | --- | --- |
| Map screen | tap the Settings button | Settings page |
| Map screen | tap the search pill | Search page |
| Map screen | platform back | the app is left as the platform leaves an app (Android: it goes to the background) |
| Settings page | tap `Offline maps` (apps only) | Offline page |
| Settings page | tap `Custom resolution` (SET-11) | Custom resolution page |
| Settings page | back | map screen |
| Custom resolution page | back | the page's values are stored and take effect (SET-12), then the Settings page |
| Offline page | back | Settings page |
| Search page | back | map screen; the search field is emptied |
| Search page | choose a result | map screen at the chosen place (SRCH-27); the search field is emptied |

**UI-3 Map state kept across page visits.** When the map screen is shown again after a page, it MUST show the state it was left in, apart from what a changed setting or a chosen search result changes: the camera (centre ±0.0001°, zoom ±0.01), the selected time, the overlay selection, the location button's state (waiting included), the details' state, the first-run hint's state, and the attribution card's state (a collapsed card stays collapsed; an expanded card collapses 5 s after it was shown, time spent on pages included). An overlay that was complete when the map screen was left MUST be shown again without being computed again, and without a computing notice in the status card (SHADE-10).

**UI-4 The area a page works on.** The Offline page MUST work on the map area visible when the Settings page was opened, and the Search page on the map area visible when the search pill was tapped: its centre (the crosshair), its zoom and the map's width and height in pt. The page MUST NOT follow later changes of the map; a rotation while the Search, Settings or Offline page is open does not change the area. The Offline page's estimate and download (OFF-6, OFF-8) and the Search page's ranking, distances and fitted zoom use this area.

**UI-6 Rotation and window size changes.** A rotation of the device or a change of the window's size MUST NOT change the screen shown, the camera's centre and zoom, the selected time, the overlay selection, the location button's state, the states of the details, the hint and the attribution card, the area of an open Offline or Search page, the search field's text and the results shown for it, values on the Custom resolution page not yet stored, an open dialog (date, clock, Settings choice, region delete confirmation) with what is selected in it, a status line shown on a page (OFF-12, OFF-24, SRCH-29), or the scroll position of the page shown (its offset is kept as far as the new size allows, and a rotation back shows the same view again). The layout MUST follow the window's size at once, choosing the compact or the wide layout again (UI-13), and the overlay MUST follow the visible area as after any other camera change (SHADE-11).

**UI-7 Recreation after the platform ended the app (apps only).** When the platform ends the app in the background and recreates it at the user's return, the app MUST show the screen that was shown, with the camera, the selected time and the overlay selection as they were, an open Offline or Search page with the area it was opened with (UI-4), and an open choice dialog of the Settings page. After recreation the search field MUST be empty, focused and shown with the keyboard; the Custom resolution page MUST show the stored values, and values not yet stored are lost; the location button MUST be idle; overlays MAY be computed again. This is not a launch: the camera does not follow `Start at`, the selected time is not reset to the current time, and the attribution card is not shown again.

**UI-8 Launch.** Every launch by the user MUST start on the map screen and MUST NOT open a page, also after the user closed the app or the platform ended it without restoring it. At launch the camera follows `Start at` (MAP-5), the selected time is the current time (TIME-4), the overlay toggle shows `Off` (SHADE-9), the details' and the hint's states are as stored (SUN-7, MAP-14, SET-17), the attribution card is shown expanded (UI-50) or, while it is not dismissed, the first-run hint, which holds the attribution lines (MAP-14), and no animation runs (UI-52).

**UI-9 Page transitions.** Opening a page and returning to the map screen SHOULD each be complete within 100 ms of the tap, measured on a mid-range phone with the map at zoom 12. Page transitions use the platform's default style, shortened where needed to end within this budget (UI-52). On return the map SHOULD already be at its previous camera. A return MUST NOT wait for any computation: the first map frame shows the previous camera and the tiles already loaded, and computations continue behind it.

### 4.2 Map screen layout

**UI-10 Edge to edge and safe area.** The map MUST fill the whole window, including the areas behind the status bar, the navigation bar or home indicator, and display cutouts. Every floating element (UI-12) MUST lie inside the safe area (the window minus the system bars, cutouts and an on-screen keyboard), its visible bounds at least 8 pt from the safe area's edges and its touch box inside it. One exception: in the compact layout the information panel's background reaches the window's bottom and side edges, behind the system bars, while its content stays inside the safe area. The crosshair MUST sit at the centre of the whole map, which is the camera's centre, not at the centre of the safe area.

**UI-11 Stacking order.** From bottom to top, the map screen MUST draw: the map tiles; the sun-and-shade overlay; the position dot with its accuracy circle; the sun line; the crosshair; the floating elements (UI-12); transient notices (UI-22); dialogs. Floating elements block touches only within their own touch boxes (UI-45); drags and taps outside them reach the map. A drag inside the information panel scrolls its content or operates the time tape, and does not move the map.

**UI-12 Floating elements.** The floating elements of the map screen are these. They MUST be opaque, on Paper surfaces unless stated: nothing over the map is translucent except the overlay and the accuracy circle (UI-34). Each stands out from the map by a shadow or an outline of the agent's design; a shadow is not part of an element's size or touch box. "The column" is the top column in the compact layout (UI-14), and the element's column in the wide layout (UI-17). Places are in UI-14 and UI-17; the offline and slowed notices are in UI-44.

| Element | Size | Content |
| --- | --- | --- |
| Search pill | the rest of row 1 beside the Settings button; at least 48 pt tall | the search icon, then the coordinates (MAP-9, MAP-10), vertically centred |
| Settings button, location button | 48 × 48 pt | an icon in Ink (UI-37) |
| Attribution button | a circle centred in a 48 × 48 pt touch box | `info` in Ink (UI-37) |
| Overlay toggle | the column's width, at least 48 pt tall | two segments (UI-38) |
| Status card | as wide as its content, at most the column | the notice, if any, wrapping; then the legend (SHADE-10) |
| Attribution card, first-run hint | the column's width | UI-50, UI-20 |
| Debug box | UI-21 | one line per value, in the debug typeface (UI-36) |
| Information panel | compact layout: the window's full width, docked to its bottom edge; wide layout: the left column's width, a floating card | UI-18 |
| Transient notices | as wide as their content, at most the safe area's width less its margins | on an Ink surface, the text in Paper, wrapping, and the action a text button in Sun (UI-22) |

**UI-13 Layouts.** The map screen MUST use the **compact layout** (UI-14) when the window is in portrait (w ≤ h) and w < 600 pt, and in every window in which the room for a column beside the crosshair, w/2 − L − 40 pt on the left or w/2 − R − 40 pt on the right, is less than 240 pt. It MUST use the **wide layout** (UI-17) in every other window. The layout MUST be chosen again at every change of the window's size (UI-6).

Examples: 360 × 800, 412 × 915 and 599 × 960 → compact. 600 × 960, 732 × 412 with L = 48 pt, 800 × 360, 640 × 360 and 1280 × 800 → wide. 640 × 360 with L = 48 pt → compact (room on the left 232 pt).

**UI-14 Compact layout.** In the compact layout the map screen MUST place its elements as follows.

- **Top column**, at the top of the safe area and across its width. Its items are left-aligned, from top to bottom, each only while its condition holds:
  1. **Row 1:** the search pill, then the Settings button at the row's right end. Coordinates that do not fit on one line wrap after the comma onto a second line, and a half that still does not fit wraps like other text; the pill grows, and they are never truncated.
  2. **Row 2:** the overlay toggle (UI-38).
  3. **Status card**, while `Sun & shade` is selected (SHADE-10), its legend on one row.
  4. **Offline notice** while the device is offline, or on the website the slowed notice (UI-44).
  5. **Top card:** the first-run hint (UI-20) while it is shown, or else the attribution card while it is expanded (UI-50).
  6. **Debug box** while at least one debug switch is on (UI-21).
- **Room above the crosshair:** the top column MUST end above the crosshair as UI-23 requires. When its items do not fit, they give way in this order, step by step, each step taken to its end before the next, until they fit: (1) the debug box loses its lowest lines, and is not shown when not even one line fits (UI-21); (2) the top card takes only the room left and scrolls its content, down to one line of its content; (3) the status card does the same; (4) the top card is not shown; (5) the status card is not shown. Row 1, row 2 and the offline notice always keep their size. A top card that is not shown for lack of room keeps its state: the hint stays undismissed, and the attribution card collapses by the rule of UI-50.
- **Information panel:** docked to the window's bottom edge across its full width (UI-12), its content as UI-18 specifies. It is as tall as its content, but its top MUST stay clear of the crosshair as UI-23 requires, and low enough to leave room for the buttons between the top column and the panel. Where the content is taller, the panel takes the room left and its content scrolls below the pinned date/time row (UI-18).
- **Buttons above the panel:** the location button at the column's right edge and, while shown (UI-50), the attribution button at its left edge, both just above the panel's top; they move with it.

**UI-15 Crosshair.** The crosshair MUST be drawn at the centre of the map within a 32 × 32 pt box, the crosshair's box: a horizontal and a vertical line through the centre, Ink with a Paper edge, so that it stays visible on every map and overlay. It is not a touch target: taps on it reach the map.

**UI-16 Sun line.** The sun line MUST start at the centre of the crosshair and point towards the sun's azimuth, with north up. Its nominal length is between 25 % and 35 % of the map's shorter side. Where a floating element lies in its way within that length, the line MUST end before the element's visible bounds (for the attribution button, its circle), but MUST NOT be shorter than 40 pt: where the element is nearer, the line is 40 pt long and passes under it. It is drawn in Sun with an Ink edge. Its three styles (SUN-9), solid, dashed and dotted, MUST be clearly distinguishable from each other on the map and on the overlay; a pattern starts at the crosshair's centre.

**UI-17 Wide layout.** In the wide layout the map screen MUST place its elements in two columns, one left and one right of the crosshair, each at least 240 pt and at most 360 pt wide, clear of the crosshair as UI-23 requires:

- **Left column, top group:** row 1 as in UI-14; the offline notice or, on the website, the slowed notice (UI-44); the top card (the first-run hint or the attribution card); the debug box.
- **Left column, bottom:** the information panel as a floating card (UI-12) at the bottom of the safe area, as tall as its content (UI-18).
- **Right column, top:** the overlay toggle; below it the status card as in UI-14, left-aligned in the column.
- **Right column, bottom:** the location button at the bottom right of the safe area; the attribution button left of it.
- **When the groups meet:** within each column the top group ends above the bottom elements, with the spacing of UI-23. In the left column, when they would meet, step by step, each step taken to its end before the next: the debug box loses its lowest lines and is not shown when not one line fits (UI-21); the top card takes only the room left and scrolls its content, down to one line of its content; the panel takes only the room left and its content scrolls below the pinned date/time row (UI-18); the top card is not shown. In the right column the status card takes only the room left and scrolls its content, down to one line of its content, and is otherwise not shown.

**UI-18 Information panel layout.** The information panel MUST hold these parts, from top to bottom, across its inner width:

| Part | Content |
| --- | --- |
| Date/time row | the date chip, the time chip, and `Now` at the right end (TIME-3) |
| State and headline | the state badge (UI-51) at the left, the headline (PSUN-9) beside it |
| Time tape | across the full inner width (UI-19) |
| Footer row | at its left the details toggle: `Details` with an icon that shows whether the details are expanded (UI-37), one touch target; at its right end the progress `<p> %` (TIME-17), always shown, taking no width from the tape |
| Details | only while expanded (SUN-7) |

- **Date/time row:** when the two chips and `Now` do not fit on one line, `Now` moves to a second line at its right end; when the two chips still do not fit, the time chip moves to the second line too, at its left. The row MUST stay at the top of the panel while the rest of the content scrolls (UI-14, UI-17), visibly separated from content scrolled under it.
- **Headline:** it wraps under its own first line, not under the badge. It breaks only at the space after a comma, and after `Sunshine` when `Sunshine` and the first period do not fit on one line together; it never breaks inside a period such as `10:09–14:51`, unless a single period is wider than the line, which then breaks at its own spaces or, failing that, anywhere. It is never cut off.
- **Details:** a grid of two columns of equal width; each cell is its label over its value:

| Left cell | Right cell |
| --- | --- |
| `Altitude` | `Day length` |
| `Azimuth` | `Elevation` |
| `Sunrise` | `Sunset` |
| `Civil dawn` | `Civil dusk` |

Then, when there is one, the whole-day text (SUN-8); last, `Time zone` over its identifier; each spanning both columns.

With the details collapsed, at the default text size, in portrait windows of at least 360 × 800 pt with a bottom inset of at most 34 pt, the panel MUST fit without scrolling with a headline of up to two lines.

**UI-19 Time tape look.** In the time tape (TIME-8, TIME-9), the strip MUST be coloured per step (UI-34, UI-35), with the hour ticks and their labels below it; the needle is a fixed Ink line at the tape's horizontal centre with a Sun marker at its top, drawn over the strip and the ticks and not crossing the hour labels. The strip, ticks and labels move under the needle and are clipped at the tape's ends. The scale is 70 pt per hour (±1 pt). Beyond the selected day's first and last step the tape shows the panel's surface. The tape's behaviour is in TIME-8 to TIME-17.

**UI-20 First-run hint card.** The hint MUST be the top card (UI-14, UI-17), as UI-12 specifies. It holds, from top to bottom: the text of MAP-14; the two attribution lines of ABOUT-1 with their links, broken as UI-50 specifies; and a row with the button `Got it` at its right end, a primary button (UI-38).

**UI-21 Debug box.** The debug box (DEBUG-2) MUST be the last item of the top column (compact layout) or of the left column's top group (wide layout), as UI-12 specifies. It is as wide as its longest line, at most the column; longer lines wrap. Its height is at most the room UI-14 or UI-17 leaves: lines that do not fit are cut off at the bottom, the box does not scroll, and when not even one line fits the box is not shown. Its lines are specified in DEBUG-3 to DEBUG-7.

**UI-22 Transient notices.** The location notices (LOC-8) answer the user's action and MUST be drawn above every other element of the map screen except dialogs, as UI-12 specifies. A notice is horizontally centred in the safe area, above the information panel in the compact layout and at the bottom of the safe area in the wide layout, in front of the panel and the buttons, which it may cover while shown. A notice does not block the map.

**UI-23 Layout properties.** At the default text size, in every window at least 360 pt wide, the map screen MUST have these properties:

- Floating elements (UI-12) are at least 8 pt apart and do not overlap, measured between their visible bounds (for the attribution button, its circle; shadows aside, UI-12), and their touch boxes do not overlap; only transient notices (UI-22) and dialogs cover other elements. The items of a column share its edges: each item of the top column (compact layout) or of a column's top group (wide layout) starts at the column's left edge; row 1, with the Settings button at its right end, and the items as wide as the column (UI-12) end at its right edge; and the location button ends at its column's right edge.
- No floating element covers the crosshair's box (UI-15) or comes within 8 pt of it. Within the box and this margin, nothing but the crosshair, the sun line, and the position dot with its accuracy circle is drawn over the overlay, transient notices and dialogs aside, so that tests can read the overlay's pixels there.
- The sun line is covered only where it is 40 pt long and passes under an element (UI-16), and by transient notices and dialogs.
- No text is truncated or cut off, except the debug box's lower lines (UI-21); what does not fit scrolls or gives way as UI-14, UI-17 and UI-18 specify.

In a window too low for row 1, row 2 and the offline notice to end 8 pt above the crosshair's box, these three keep their size and place, and only they may come nearer to the box, and cover it where the window is lower still; tests read the overlay's pixels in the box only where these three end 8 pt above it. In a portrait window of 360 × 800 pt with T = 24 pt and B = 34 pt, the top column shows whole every combination of its items that can be shown together, the debug box aside, and the panel fits as UI-18 requires.

**UI-24 Narrow windows.** At the default text size, in a compact window 360 pt wide without side insets, the coordinates of 46.6863° N, 7.8632° E MUST fit on one line in each of the three formats (MAP-10), and `Off` and `Sun & shade` MUST each fit on one line of the overlay toggle. In every wide layout, `Off` and `Sun & shade` MUST each fit on one line too. At larger text sizes see UI-47.

**UI-25 Nothing else on the map.** The map screen MUST NOT show zoom buttons, a compass, a scale bar or a map provider's logo. Its only attribution is the attribution card and its button (UI-50) or the first-run hint holding the same lines (UI-20).

**UI-50 Map attribution.** The attribution card and the attribution button of ABOUT-1 MUST look as UI-12 specifies and behave as follows:

- **Card:** the top card (UI-14, UI-17). It holds the two lines of ABOUT-1, its links underlined. A line that does not fit SHOULD break right after the `|` of its separator; a part that still does not fit wraps between words.
- **When it is shown:** as ABOUT-1 specifies (Web: at every page load), unless the first-run hint is shown, which holds the same lines (UI-20, MAP-14). Taps on the card and its links do not collapse it. Time spent on pages counts towards the 5 s (UI-3). After `Got it` the attribution is collapsed.
- **Button:** shown while the card is collapsed and no first-run hint is shown, and at once while the card or the first-run hint is not shown for lack of room (UI-14, UI-17), so that ABOUT-1's example holds; its place is in UI-14 and UI-17. After a tap on it (ABOUT-1), the 5 s count from the tap.

**UI-51 State badge.** The state badge (SUN-6) MUST keep one width whatever its text, that of `Unknown` at the current text size, so that the headline does not move when the state changes; its text is centred. Its colours:

| Text | Background | Text colour | Outline |
| --- | --- | --- | --- |
| `Sun` | Sun | Ink | none |
| `Shade` | Shade | Paper | none |
| `Night` | Night | Paper | none |
| `Unknown` | Fog | Ink | Ink |
| `…` | Fog | Ink | none |

### 4.3 Pages

**UI-26 Page frame.** Each page MUST fill the whole window with Paper, including behind the system bars, and lay out its content inside the safe area. Its top bar, in the platform's style (UI-38), holds at its start the back arrow, an icon without text, a 48 × 48 pt touch target with the description `Back` (UI-46), followed by the title:

| Page | Back arrow | Title |
| --- | --- | --- |
| Settings | `settings-back` | `Settings` |
| Custom resolution | `custom-resolution-back` | `Custom resolution` |
| Offline (apps only) | `offline-back` | `Offline maps` |

The top bar MUST stay fixed while the content below it scrolls vertically. The content is at most 600 pt wide, centred on wider windows, while the top bar spans the window. The Search page's top bar is different (UI-31).

**UI-27 Settings page structure.** Below the top bar, the Settings page MUST show, in the apps, first the entry `Offline maps` without a section heading, then the sections `Display`, `Map`, `Calculation`, `Storage`, `Debug` and `About`, in this order, each starting with its name as a heading. The entries and their order are in SET-2, their test ids in UI-49. Entries and About lines span the content's width. Each entry has one of these forms:

| Form | Used by | Content |
| --- | --- | --- |
| Choice entry | SET-3 | the label over the current value in secondary text; a tap opens the choice dialog (UI-28) |
| Switch entry | SET-4 | the label at the left and a switch (UI-38) at the right end |
| Slider entry | `Overlay opacity` | a row with the label at the left and the value in secondary text at the right end, with a full-width slider (UI-38) below it |
| Link entry | `Custom resolution`; `Offline maps` (apps only) | the label, with a forward chevron at the right end (UI-37). `Offline maps` shows an offline-download icon at its left, then the label `Offline maps` over `Download areas to use without a connection` in secondary text |
| Notes and results | SET-8, SET-13, SET-15, OFF-24, OFF-25, SRCH-29 | secondary text, directly below the entry or button they belong to |
| Buttons | `Clear browsed tiles` (apps only), `Clear saved places` | other buttons (UI-38), left-aligned |
| About lines | ABOUT-2 | one row each; a line that opens a link is underlined |

**UI-28 Choice dialog.** The choice dialog of a choice entry (SET-3) MUST be titled with the entry's label and list one row per option, each with the option's text and the platform's mark of a single choice (a radio button on Android and the web, a checkmark on iOS), the selected option marked (SET-3). Its dismiss button reads `Cancel` and changes nothing (SET-3); otherwise the dialog follows the platform's dialogs (UI-38).

**UI-29 Custom resolution page.** Below the top bar, the page MUST show two slider entries, in this order:

| Label | Slider | Value |
| --- | --- | --- |
| `Sun & shade cell` | `custom-sun-shade-cell` | `custom-sun-shade-cell-value` |
| `Sun & shade step` | `custom-sun-shade-step` | `custom-sun-shade-step-value` |

Each entry has a row with its label at the left and its value in secondary text at the right end, and below it a full-width slider (UI-38) with one stop per allowed value. The ranges and storing rules are in SET-11 and SET-12.

**UI-30 Offline page (apps only).** Below the top bar, the Offline page MUST show these items, from top to bottom (contents in OFF-5):

| Item | Look |
| --- | --- |
| `Download visible area` | a primary button (UI-38), left-aligned, of natural width |
| The line below the button | secondary text |
| `Regions` | a heading |
| The empty list's line, or the region entries, newest first (OFF-17) | each entry a full-width row: at its left the name over the status in secondary text; at its right end the delete button, a delete icon (UI-37) in a 48 × 48 pt touch target |
| The storage lines (OFF-22) | body text |
| The limit sentence (OFF-22) | secondary text |

The delete confirmation (OFF-19) has no title and follows the platform's dialogs (UI-38). Its buttons are `Cancel` and `Delete`, in this order, `Delete` shown as the destructive action in Here.

**UI-31 Search page.** The Search page's top bar, in the platform's style, MUST hold the back arrow as UI-26 specifies and the search field (UI-38), which takes the rest of its width; while the field is not empty, the field shows its clear button (48 × 48 pt) at its right end. The keyboard (SRCH-4) is outside the safe area, so nothing on the page hides behind it. Below the top bar the page shows, in this order, within the page's content width (UI-26):

| Item | Content |
| --- | --- |
| The notice (SRCH-6), while there is one | secondary text |
| `No places found` (SRCH-6) | secondary text |
| The result list, scrolling vertically | – |
| Each entry, a full-width row | at the left the title over the second line in secondary text; at the right end, clear of the texts, the distance in secondary text |
| The attribution line (SRCH-3), at the list's end while it shows an entry | secondary text, its links underlined |

The texts and the rules for results are in SRCH-3 to SRCH-6 and SRCH-11 to SRCH-17.

### 4.4 Visual style

**UI-32 Light appearance only.** The app MUST always use the light appearance of this section, whatever the device's dark mode setting: no dark theme, and no colour taken from the wallpaper or another system palette. Where the platform draws status bar or navigation bar icons over the app, they MUST always be dark, also while the device's dark mode is on.

**UI-33 Interface colours.** The app's surfaces, texts, icons and controls MUST use only these colours, the tokens from Sun to Stale only as their rows say, so that each keeps its meaning. Contrast ratios are WCAG 2 ratios of relative luminance (UI-53).

| Token | Colour | Used for | Contrast |
| --- | --- | --- | --- |
| Paper | #FFFFFF | Every surface: floating elements, the information panel, pages, dialogs | – |
| Ink | #14202B | Text and icons, outlines of active controls, the needle, the crosshair, the surface of the offline and transient notices | 16.52:1 on Paper; 10.34:1 on Sun |
| Slate | #4A5866 | Secondary text and marks, such as values under labels, notes, second lines, the tape's hour labels and ticks, the progress | 7.29:1 on Paper; 6.43:1 on Mist |
| Outline | #5B6875 | Outlines of inactive controls | 5.70:1 on Paper |
| Rule | #C5CDD5 | Decorative dividers only, never the only cue | 1.61:1 on Paper |
| Mist | #EEF1F4 | Tonal fills, such as the search field, disabled buttons and pressed states | Ink on Mist 14.57:1 |
| Sun | #FFC400 | What is selected and the primary action; the sun line, the tape's sun, the needle's marker, the `Sun` badge, the transient notices' action text | 1.6:1 on Paper, so always with Ink text or an Ink edge |
| Shade | #3A6496 | The overlay's shade, the `Shade` swatch, the tape's terrain shade, the `Shade` badge | Paper on Shade 6.10:1; Shade against Night 2.84:1 |
| Night | #0E1B2C | The tape's night, the `Night` badge | Paper on Night 17.33:1 |
| Fog | #E1E6EB | The map where no tile is shown; the tape's not computed yet; the ground of the unknown hatching on the tape and swatch; the `Unknown` and `…` badges | Shade on Fog 4.86:1; Ink on Fog 13.15:1; Fog on Paper 1.26:1 |
| Hatch | #66717D | The stripes of the unknown hatching (UI-35) | 3.96:1 on Fog; 4.97:1 on Paper |
| Here | #D42A20 | The fresh position dot; the destructive action `Delete` | 5.06:1 on Paper |
| Stale | #8A949E | The old position dot | 3.08:1 on Paper |

**UI-34 Map and data colours.** The map screen's graphics MUST use these colours (the crosshair's and the sun line's in UI-15 and UI-16):

| Element | Colour |
| --- | --- |
| Map background where no tile is shown | Fog |
| Shade on the overlay | Shade at the chosen `Overlay opacity` (60 % by default); opaque in the legend and on the tape's strip |
| Unknown | the hatching of UI-35 in Hatch: on the map at the chosen `Overlay opacity`, clear between the stripes; in the legend's swatch and on the tape's strip opaque, on Fog |
| Sun on the overlay | not tinted |
| Tape strip: sun / terrain shade / night | Sun / Shade / Night |
| Tape strip: unknown | Hatch stripes on Fog |
| Tape strip: not computed yet | Fog |
| Position dot, fresh position | a Here disc in a Paper ring |
| Accuracy circle, fresh position | filled with Here at 12 % opacity (#1FD42A20), with an outline of Here at 40 % opacity (#66D42A20) |
| Position dot and accuracy circle, old position (LOC-12) | as for a fresh position, in Stale (#1F8A949E fill, #668A949E outline) |

Examples:

- `Overlay opacity` 60 %, a shade cell over a white map pixel → #89A2C0 (±2 per channel).
- `Overlay opacity` 60 %, an unknown stripe over a white map pixel → #A3AAB1 (±2 per channel); between the stripes the pixel stays white.
- `Overlay opacity` 30 %, a shade cell over a white map pixel → #C4D1E0 (±2 per channel).

**UI-35 Unknown hatching.** Wherever the app shows "unknown" graphically, it MUST use one hatching pattern: diagonal stripes in Hatch rising to the right, narrower than the gaps between them, in the colours of UI-34. The pattern is continuous across neighbouring cells on the overlay, where it is fixed to the terrain like the overlay (SHADE-8), and across neighbouring steps on the tape's strip, where it moves with the strip. Unknown MUST be clearly distinguishable from shade at every map zoom: every unknown area of at least 16 × 16 pt shows both stripes and gaps.

**UI-36 Typography.** Every text on the app's own surfaces MUST use the typeface Atkinson Hyperlegible Next (Braille Institute, SIL Open Font License 1.1), and the debug box Atkinson Hyperlegible Mono, both shipped with each implementation (Web: served from the site's own origin, WEB-6), on every platform. They are credited in the About section (ABOUT-2). Native controls and dialogs of the platform keep the platform's font, its sizes and its letter case (UI-38); the rules below apply to the app's own surfaces.

- Texts use a few sizes in a clear hierarchy: page titles, the headline, headings, body text and secondary text (values under labels, notes, second lines, statuses), each role the same size throughout an implementation. At the default text size no text is smaller than 12 pt, and body text (entry labels, option texts, About lines, region names, storage lines, result titles, the search field, dialog texts) is at least 16 pt. No label is written in capitals only.
- The bundled font files MUST include every character the texts of this specification use, among them − U+2212, … U+2026, · U+00B7, © U+00A9, ° U+00B0, ’ U+2019, – U+2013 and × U+00D7. Font subsets that omit some of them MUST NOT be used.
- Where the typeface lacks a character, the platform's fallback font draws it at the same size, and the text itself is never altered.

**UI-37 Icons.** Every icon on the app's own surfaces MUST be a Material Symbols Rounded symbol, shipped with each implementation (Web: WEB-6), in one weight and style throughout, each symbol chosen to match its function; native controls and dialogs of the platform keep their own symbols (UI-38). The icons are credited in the About section (ABOUT-2). They are Ink; on a Sun fill Ink, and on a Shade, Night or Ink fill Paper. These symbols are fixed:

| Element | Symbol |
| --- | --- |
| Settings button | `settings` |
| Location button, idle or waiting | `location_searching` |
| Location button, ready | `my_location` |
| Attribution button | `info` |

The overlay toggle has text labels and no icons. While waiting, the location button's icon pulses (LOC-2, UI-52).

**UI-38 Controls and platform conventions.** Controls, pickers, dialogs, top bars, transient notices, pressed and focus feedback and accessibility actions MUST follow the platform's conventions: Material Design on Android, Apple's Human Interface Guidelines on iOS, native HTML elements on the web (AND-14, IOS-13, WEB-11). This spec fixes their texts, options and order, what confirming and dismissing do, and the minimums of 4.6. Native controls and dialogs of the platform keep the platform's fonts and symbols, and use the palette's colours wherever the platform lets the app set them; elsewhere they keep the platform's colours. These controls MUST look as follows:

| Control | Look |
| --- | --- |
| Overlay toggle | one row of two segments of equal width, as wide as its column; the selected segment Sun with its label in Ink, the other Paper with its label in Ink. Labels are centred and wrap between words when they do not fit on one line, the toggle growing; they are never truncated. No check mark or other addition alters a segment's width. The toggle does not scroll or extend beyond its column |
| Primary buttons (`Download visible area`, `Got it`) | Sun with Ink text |
| Other buttons (`Now`, `Clear browsed tiles`, `Clear saved places`) | visibly buttons, less prominent than primary buttons |
| Text buttons of dialogs and notices (`Cancel`, `OK`, `Delete`, `Settings`) | Ink in dialogs, `Delete` in Here, Sun on a transient notice |
| Disabled buttons | visibly dimmed, their text at UI-53's contrast |
| Switches, radio buttons, sliders | on or selected in Ink or Sun |

- **Pressed:** a control shows the platform's pressed feedback while pressed.
- **Focus:** the element that has the keyboard focus shows a ring around it, at least 2 pt thick, whose pixels contrast at least 3:1 with the same pixels unfocused (WCAG 2.4.13; WEB-11).

**UI-52 Motion and reduced motion.** The app MUST move things on the screen only in answer to an action of the user, and only these: the details expanding and collapsing (SUN-7); the camera's move of a tap to centre (MAP-8); a double-tap zoom, one level about the tapped point (MAP-1), and on the website a wheel zoom (WEB-11); page transitions (UI-9); the location button's waiting pulse (UI-37). Each of these motions except the pulse MUST end within 300 ms of its start. Under the platform's reduce-motion setting each happens at once, and the waiting location button shows its icon steady and dimmed instead of pulsing.

Every other change happens at once: cards, notices, the status card and the attribution button appear and disappear without animation, and a chosen search result (SRCH-27) and a tap of the location button (LOC-13) show the map at its new place at once. No animation runs at launch. The map's and the tape's drags and flings follow the user's finger and are not animations in this sense; they behave the same under the reduce-motion setting.

### 4.5 States common to all screens

**UI-39 Never blocked.** Loading data or computing MUST NOT block input on any screen: while tiles load, horizons or overlays compute, or a search request runs, the map stays draggable and zoomable, and the toggle, panel, tape and buttons stay usable. The app MUST NOT show a modal loading screen, a spinner over the content, or a dialog that waits for a computation.

**UI-40 Loading shown in place.** A value that is being loaded or computed MUST be visibly marked as incomplete, in place, as its feature specifies: the loading text `…` of the headline and `Altitude` (PSUN-9, ELEV-7); the badge `…`, or `Night` (SUN-6); the strip's steps without a state in Fog (TIME-14) and its progress (TIME-17); the status card's computing notice (SHADE-10); an earlier overlay shown while the new one is computed, and parts that no overlay covers left untinted (SHADE-11), and Fog, or the stand-in of MAP-11, where a tile is not yet loaded (UI-34); the dotted or dashed sun line (SUN-9); the searching notice (SRCH-6); the regions' downloading or waiting statuses (OFF-18); `Clear browsed tiles` disabled, without a line below it, until the regions' state is known (OFF-25). A value of another location or time MUST NOT be shown in place of a value that is loading. Partial results are never presented as complete.

**UI-41 Unknown shown as unknown.** Where data is missing, the network is off or a server fails, a value MUST NOT be replaced by a default such as flat ground, 0 m or "sun". It MUST be shown as unknown, or bounded where its feature gives a bound (DOM-25): the text `unknown` (headline, `Altitude`: PSUN-9, ELEV-7), the state badge `Unknown` (SUN-6), the hatching of UI-35 (overlay, tape strip) or a dotted sun line (SUN-9).

**UI-42 Empty states.** Empty lists and absent values MUST be stated in words: no offline region (OFF-5), no place found (SRCH-6), no sun period on the selected day (PSUN-9), an event absent on the selected day (SUN-8). While the search field is empty and the device is online, the Search page shows no list, no notice and no attribution line (SRCH-3, SRCH-6).

**UI-43 Errors.** Errors MUST be shown as inline texts next to what they concern, never in an error dialog: the Search page's notice when a search fails (SRCH-6); the Settings page's result line when browsed tiles (OFF-24) or saved places (SRCH-29) could not be cleared; a region's incomplete status, waiting for network or for storage (OFF-18); the location notices (LOC-8, UI-22).

**UI-44 Offline notices.** The offline notice (MAP-12) MUST sit in the top column below the status card (compact layout, UI-14) or in the left column below row 1 (wide layout, UI-17). It is as wide as its text, at most the column, and its text wraps; Paper text on an Ink surface (UI-12). It is not styled as an error. Web: the slowed notice (MAP-12, WEB-22) takes the same place and look.

### 4.6 Accessibility and language

**UI-45 Touch targets.** Every element that reacts to a tap MUST be at least 48 × 48 pt to touch, and at least 48 pt tall when it spans the full width: among them buttons, toggle segments, the search pill, the date and time chips, `Now`, the details toggle, the time tape, the attribution button, `Got it`, the notices' actions, page entries, dialog rows, About lines, search results and the clear and delete buttons. The touch target may extend beyond the element's visible bounds. Links inside a line of text (the attribution lines of the attribution card and the first-run hint, and the Search page's attribution line) MUST be at least 24 × 24 pt to touch, and their touch targets do not overlap each other.

**UI-46 Descriptions for screen readers.** Elements without visible text MUST carry these exact descriptions. Elements with visible text MUST be read by that text.

| Element | Description |
| --- | --- |
| Settings button | `Settings` (SET-1) |
| Location button, every state | `My location` |
| Attribution button | `Map attribution` (ABOUT-1) |
| Search icon of the search pill, read together with the coordinates | `Search places` |
| Details toggle | `Show details` or `Hide details` (SUN-7) |
| Time tape | `Timeline`, an adjustable control whose value is the selected time and whose adjustments are `Earlier` and `Later` (TIME-12) |
| Sliders (SET-9, UI-29) | the label of their entry, such as `Overlay opacity`, with the value that their entry shows, such as `60 %` |
| Back arrows (UI-26, UI-31) | `Back` |
| Search field's clear button | `Clear` |
| Region delete button | `Delete region` (OFF-17) |

The toggle MUST be announced as one group from which a single option is chosen; each segment is read by its label, and the selected segment is marked as selected. Switches and the options of a choice dialog MUST announce their state. The date chip, the time chip and the details toggle MUST be announced as buttons. Screen readers MUST read the details (UI-18) row by row, left before right, each cell as its label, a space and its value, e.g. `Altitude 568 m`. The crosshair, the sun line, the overlay and the map's graphics are not announced.

Status messages MUST be announced by screen readers when they appear or change, politely (after the current speech) and without moving the focus: the offline notice and the website's request-limit notice (MAP-12), the status card's notice (SHADE-10), the location notices (LOC-8), `Added to the list below.` (OFF-12), the Search page's notices and changes of its results count (SRCH-3), and the results of `Clear browsed tiles` and `Clear saved places` (OFF-24, SRCH-29). The strip's progress (TIME-17) and the state badge are not announced on change; they are read when the user reaches them.

The map MUST offer screen readers the actions `Zoom in` and `Zoom out` (one zoom level about the map's centre, within MAP-1's limits), so that zooming needs no multi-finger gesture (WCAG 2.5.1). Web: the time tape is a slider whose value text is its state, the selected time (TIME-12), and whose `Earlier` and `Later` are the Left and Right arrow keys; the focusable map offers `Zoom in` and `Zoom out` as its `+` and `-` keys, named in its `aria-keyshortcuts` (WEB-11).

**UI-47 Text size.** Texts MUST follow the platform's text size setting, up to the level that the platform's section names (AND-13, IOS-12, WEB-19); beyond it the layout is best effort. Elements that hold text grow to fit it: the pill and the headline wrap (the coordinates after the comma), the toggle's labels wrap between words and the toggle grows, the chips and rows grow, the date/time row takes further lines (UI-18), and the details, entries and results wrap. No text is cut off, except the debug box's lower lines (UI-21); content that does not fit scrolls (UI-14, UI-17). Web: no text is cut off or overlaps when the user's style sheet sets line height to 1.5 times the font size, spacing after paragraphs to 2 times, letter spacing to 0.12 times and word spacing to 0.16 times the font size (WCAG 1.4.12). Sizes in pt of non-text elements do not change with the text size: the buttons' 48 pt, the attribution button's circle, the crosshair, the sun line, the tape's strip and its 70 pt per hour. The fit statements of UI-18, UI-23 and UI-24 are required at the default text size.

**UI-48 Language and direction.** Every text the app shows MUST be English and the same on every device, whatever the device's language. Numbers, dates, times and sizes are formatted independently of the device's locale, as section 2.9 and the feature sections specify. The layout MUST NOT be mirrored for right-to-left languages. Dialogs supplied by the platform, such as permission dialogs and native date or clock dialogs, MAY use the device's language for their own texts (e.g. `Abbrechen`); UI tests run on a device set to English.

**UI-53 Contrast.** Every text MUST have a contrast ratio of at least 7:1 against its background (WCAG 2 relative luminance), as the pairs of UI-33 give. These texts are the only exceptions, besides texts that the platform draws in its own controls and dialogs in colours the app cannot set (UI-38):

| Text | Pair | Ratio |
| --- | --- | --- |
| `Delete` in the delete confirmation | Here on Paper | 5.06:1 |
| The search field's placeholder | Slate on Mist | 6.43:1 |
| Disabled buttons' labels | Slate on Mist | 6.43:1 |
| The state badge (not body text) | Paper on Shade; Paper on Night; Ink on Sun; Ink on Fog | 6.10:1; 17.33:1; 10.34:1; 13.15:1 |

### 4.7 Test ids

**UI-49 Test ids.** Every element a test may touch or read MUST carry a test id in kebab case that UI tests can address on every platform: a test tag, accessibility identifier or `data-testid`. Ids are unique per screen. A repeated element carries its id with its 1-based position in display order, e.g. `search-result-1`; its parts append their name, e.g. `search-result-1-distance`. Ids MUST NOT change with the language, the state or the content. Links inside the attribution lines have no ids; tests find them by their text. An implementation MAY add ids by the same rules; these ids MUST exist:

Map screen:

| Element | Test id |
| --- | --- |
| Screen, map | `map-screen`, `map` |
| Overlay image | `overlay-layer` |
| Crosshair, sun line | `crosshair`, `sun-line` |
| Position dot, its accuracy circle | `position-dot`, `position-accuracy` |
| Settings button, location button | `settings-button`, `location-button` |
| Search pill, its search icon, its coordinates text | `coordinates-label`, `coordinates-search-icon`, `coordinates-text` |
| Offline notice, slowed notice (website) | `offline-notice`, `slowed-notice` |
| Debug box | `debug-box` |
| Overlay toggle | `overlay-toggle` |
| Toggle segments `Off`, `Sun & shade` | `overlay-option-off`, `overlay-option-sun-shade` |
| Status card | `overlay-status-card` |
| Notice, legend | `overlay-notice`, `overlay-legend` |
| Legend rows, their swatches | `legend-shade`, `legend-unknown`, `legend-shade-swatch`, `legend-unknown-swatch` |
| First-run hint, its button | `first-run-hint`, `first-run-hint-got-it` |
| Attribution card, attribution button | `attribution`, `attribution-button` |
| Information panel | `sun-panel` |
| Date chip, time chip, `Now` | `date-button`, `selected-time`, `now-button` |
| State badge, headline | `sun-state`, `sunshine-headline` |
| Time tape, its strip and needle, progress | `time-tape`, `time-tape-strip`, `time-tape-needle`, `tape-progress` |
| Details toggle, details | `details-toggle`, `details` |
| Detail cells | `details-altitude`, `details-day-length`, `details-azimuth`, `details-elevation`, `details-sunrise`, `details-sunset`, `details-civil-dawn`, `details-civil-dusk`, `details-whole-day`, `details-time-zone` |
| Location notice; its action (apps only) | `location-notice`; `location-notice-action` |
| Date dialog; its date field (website) | `date-dialog`, `date-dialog-ok`, `date-dialog-cancel`; `date-dialog-field` |
| Clock dialog; its time field (website) | `time-dialog`, `time-dialog-ok`, `time-dialog-cancel`; `time-dialog-field` |

Settings page:

| Element | Test id |
| --- | --- |
| Page, back arrow, title | `settings-page`, `settings-back`, `settings-title` |
| `Offline maps` entry (apps only) | `settings-offline-maps` |
| Section headings | `settings-section-display`, `settings-section-map`, `settings-section-calculation`, `settings-section-storage`, `settings-section-debug`, `settings-section-about` |
| `Coordinates`, `Keep screen on` | `setting-coordinates`, `setting-keep-screen-on` |
| `Start at`, its location note | `setting-start-at`, `setting-start-at-note` |
| `Overlay opacity` slider, its value | `setting-overlay-opacity`, `setting-overlay-opacity-value` |
| `Shade resolution`, `Custom resolution` link | `setting-shade-resolution`, `setting-custom-resolution` |
| `Browsed tiles limit`, its note | `setting-browsed-limit`, `setting-browsed-limit-note` |
| `Clear browsed tiles`, its result or reason | `clear-browsed-button`, `clear-browsed-message` |
| `Reuse searches for`, its note | `setting-reuse-searches`, `setting-reuse-searches-note` |
| `Clear saved places`, its result or failure | `clear-saved-button`, `clear-saved-message` |
| Debug switches | `debug-switch-timings`, `debug-switch-tiles`, `debug-switch-day-state`, `debug-switch-agreement` |
| About lines | `about-version`, `about-licence`, `about-map-attribution`, `about-elevation-attribution`, `about-search-attribution`, `about-icons`, `about-font` |
| Choice dialog | `choice-dialog`, `choice-option-<option text in kebab case>` (e.g. `choice-option-degrees-minutes-seconds`, `choice-option-512-mib`, `choice-option-30-days`), `choice-dialog-cancel` |

Custom resolution page:

| Element | Test id |
| --- | --- |
| Page, back arrow, title | `custom-resolution-page`, `custom-resolution-back`, `custom-resolution-title` |
| Sliders | `custom-sun-shade-cell`, `custom-sun-shade-step` |
| Their values | `custom-sun-shade-cell-value`, `custom-sun-shade-step-value` |

Offline page (apps only):

| Element | Test id |
| --- | --- |
| Page, back arrow, title | `offline-page`, `offline-back`, `offline-title` |
| `Download visible area`, the line below it | `download-button`, `download-info` |
| `Regions`, `No offline regions yet` | `regions-heading`, `no-regions` |
| Region entry and its parts | `region-<n>`, `region-<n>-name`, `region-<n>-status`, `region-<n>-delete` |
| Delete confirmation | `delete-dialog`, `delete-dialog-text`, `delete-dialog-confirm`, `delete-dialog-cancel` |
| Storage lines, limit sentence | `storage-map`, `storage-elevation`, `storage-limit-note` |

Search page:

| Element | Test id |
| --- | --- |
| Page, back arrow | `search-page`, `search-back` |
| Field, clear button | `search-field`, `search-clear` |
| Notice, `No places found` | `search-notice`, `search-none-found` |
| Result list | `search-results` |
| Result entry and its parts | `search-result-<n>`, `search-result-<n>-title`, `search-result-<n>-line`, `search-result-<n>-distance` |
| Attribution line | `search-attribution` |

**UI-54 Drawn states readable by tests.** For UI tests only, each implementation MUST expose these drawn states under the elements' test ids, in a form its UI test tooling can read, without showing them to the user:

| Element | Exposed state |
| --- | --- |
| The time tape's strip | the state of each step of the selected day (`sun`, `shade`, `night`, `unknown` or `not computed`) with the step's time |
| The sun line | its style (`solid`, `dashed` or `dotted`), its azimuth in degrees and its length in pt |
| The state badge | the state that its text shows (SUN-6): `sun`, `shade`, `night`, `unknown` or `not computed` for `Sun`, `Shade`, `Night`, `Unknown` or `…` |
| The position dot | whether its position is fresh or old |
| The elements of UI-37's table of symbols | the name of the symbol shown, such as `my_location` |
| The location button's icon | `pulsing` while waiting, `dimmed` while waiting under the reduce-motion setting (UI-52), and `steady` otherwise |

## 5 Non-functional requirements

### 5.1 Network etiquette

**NET-1 App identification (apps only).** Every request of the apps to a tile server or to Photon MUST carry the User-Agent header `Sunshine/<version> (<platform>; <application id>)`, replacing any User-Agent a library would set. On Android it is `Sunshine/<versionName> (Android; com.sunshine.app)`, where `<versionName>` is the app's version name (AND-2); on iOS it is `Sunshine/<version> (iOS; <bundle identifier>)` (IOS-2).

Examples:

- The Android app with version name `0.1.0` requests a map tile, an elevation tile, or Photon's answer for `eiger` → each request's User-Agent header is exactly `Sunshine/0.1.0 (Android; com.sunshine.app)`.
- The iOS app with version `0.1.0` and bundle identifier `com.sunshine.app` requests a map tile → its User-Agent header is exactly `Sunshine/0.1.0 (iOS; com.sunshine.app)`.

**NET-2 Website identification (website only).** A page cannot set the User-Agent, so the website MUST let the browser identify it by the `Referer` request header, on every request, and the `Origin` header, where the browser sends it; both name the website's origin: it MUST NOT suppress them, for example with a `no-referrer` referrer policy on its pages or on requests to the servers of NET-3. It MUST NOT add custom request headers to tile or Photon requests, which would require a cross-origin preflight that the servers may refuse.

**NET-3 Servers.** The apps and the website MUST send requests only to these servers, over HTTPS:

| Data | Server | Request form and zooms |
| --- | --- | --- |
| Map tiles (OpenTopoMap) | `tile.opentopomap.org` | Appendix A; tile zooms of DOM-7 and OFF-9 |
| Elevation tiles (Mapterhorn) | `tiles.mapterhorn.com` | Appendix A; zooms of ELEV-3 and OFF-10 |
| Place search (komoot's public Photon) | `photon.komoot.io` | SRCH-8 |

The only exceptions are the website's own origin, from which it loads its own files (WEB-6), and the links that the user opens (ABOUT-2).

**NET-4 Requests only when needed.** Elevation tiles MUST be requested only for a location the app evaluates (altitude, horizon, overlay) or, in the apps, for a region download. Map tiles MUST be requested only for showing the map or, in the apps, for a region download. In the apps, a stored tile that is fresh (NET-7) MUST NOT be requested. When several computations need the same elevation tile at the same time, it MUST be requested once.

Example: the user pans so that the selected location stays within elevation tiles already loaded → no elevation tile is requested.

**NET-5 Concurrent requests and pacing per server.** The number of requests in progress MUST NOT exceed these limits:

| Requests | Limit |
| --- | --- |
| Map tiles for browsing | 20 in progress per server |
| Elevation tiles for browsing, altitude, horizon and overlay | 5 in progress per server |
| Region downloads (apps only) | per server, at most 5 starts in any 1-second window and at most 2 in progress, in addition to the browsing requests |
| Photon | 1 in progress; when a request is sent and when it is cancelled are specified in SRCH-5 |

Browsing requests MUST NOT wait for region requests. Web: on top of these limits, the website MUST limit the requests it starts to each server as WEB-22 specifies. The apps have no rate limits beyond this table.

**NET-6 Timeouts.** A map tile request MUST count as failed (NET-9) once no data, headers included, has arrived for 10 s, and an elevation tile request once none has arrived for 20 s; in the apps, either also fails when no connection is made within 10 s. A Photon request fails when its answer is not complete within 10 s.

Check: CI, with a fake server. Example: an elevation tile server accepts the connection and sends nothing → the request has failed, and the tile is unavailable, after 20 s (±1 s).

**NET-7 Caching and revalidation of tiles.** The apps MUST keep tiles (OFF-1) and decide the freshness of a stored tile, browsed or of a region, and of a stored 404, by the caching headers of the server's last response for it: fresh for `Cache-Control: max-age`, else until `Expires`, else for 7 days. While a tile is fresh, it MUST be used without a request. An expired tile needed while the network is connected MUST be revalidated with a conditional request: `If-None-Match` with the stored ETag when there is one (then without `If-Modified-Since`), else `If-Modified-Since` with the stored `Last-Modified`; a tile with neither is requested again. On `304 Not Modified` the stored tile is used and is fresh again by the new response's headers (a 304 without validators keeps the stored ones); on `200` the new tile replaces the stored one (OFF-21 keeps its region memberships). A tile with a stored validator MUST NOT be downloaded again unconditionally while browsing. Region downloads do not revalidate stored tiles (OFF-12). Web: STORE-6.

**NET-8 Photon answers.** Photon sends no validators: no conditional request MUST be sent to it. A saved answer for the same normalized text and the same crosshair rounded half up to 0.1° (SRCH-8) that arrived less than `Reuse searches for` ago (SET-5) MUST be used without a request, also beyond Photon's own `max-age` of 1 hour. While the device is online, an older saved answer MUST be replaced by a new request.

**NET-9 HTTP answers.** Answers MUST be handled as follows. Only HTTP 404 means "not published": any other error status, such as 401, 403, 429 or 503, MUST NOT be recorded as missing. A failed elevation tile MUST be requested again at its next need (ELEV-11, HOR-10), not before NET-10 and NET-11 allow.

| Answer | Map tile | Elevation tile | Photon |
| --- | --- | --- | --- |
| 200 | shown and kept (apps) | used and kept (apps) | entries listed, places and answer saved |
| 304 to a conditional request | stored tile used, fresh again | stored tile used, fresh again | not sent (NET-8) |
| 404 | area blank; counts as obtained for a region | recorded as not published; the next coarser published zoom is used above zoom 12, the result is unknown at zoom 12 and below; counts as obtained for a region | failed |
| any other status, a timeout, a network error, an unreadable answer | stored tile used whatever its age, else blank; not obtained for a region | stored tile used whatever its age, else unavailable: the result is unknown; not obtained for a region | failed, handled as SRCH-6 specifies |

**NET-10 Retrying failed requests.** Failed requests MUST NOT be repeated in a loop:

- Elevation tiles for browsing: a failed tile MUST NOT be requested again for the same need until the need changes or the network connection returns. The altitude's and the horizon's need change when the camera comes to rest with the crosshair at another location (DOM-12; a zoom alone changes neither), and the overlay's when the camera rests on another visible area (SHADE-11).
- Map tiles for browsing: while a failed tile is still needed, the app MUST request it again by itself, after a back-off of at least 1 s that grows with repeated failures and never shrinks, within the limits of NET-5 and WEB-22. It is also requested again when it is needed again (the map moves or the network connection returns).
- Photon: a failed request MUST NOT be retried by the app; the current text is handled again when the network connection returns or the text changes.
- Region downloads (apps only): a failed tile MUST be tried again after 5 s, then after waits that double each time up to 5 min (5, 10, 20, 40, 80, 160, 300, 300, … s), within the rate limit of NET-5, until it is obtained or the region is deleted.

**NET-11 Rate limiting by a server.** When a server answers HTTP 429, or 503 with a `Retry-After` header (seconds or an HTTP date), the apps and the website MUST NOT send any request to that server before the time `Retry-After` gives, or for 5 s after a 429 without `Retry-After`. This holds for every request to that server, browsing, search and region requests alike; requests to the other servers go on. A 503 without `Retry-After` is a failed request (NET-9) and does not pause the server. Region downloads MUST NOT retry sooner than NET-10 allows. A browsing or search request needed while its server is paused waits until the pause ends, or is dropped unsent when it is no longer needed; it is not a failed request (NET-9). Web: an answer whose `Retry-After` header the browser does not let the page read counts as an answer without `Retry-After`.

### 5.2 Storage

**STORE-1 Persistent storage (apps only).** Kept tiles (OFF-1), regions, saved places, saved answers and the settings MUST be kept in the app's persistent storage: across app restarts, app updates and device restarts, and not removed when the operating system or the user clears the app's cache. They MUST be removed only by the app's own rules (STORE-2, OFF-20, OFF-24, SRCH-29), or when the user deletes the app's data or uninstalls the app.

**STORE-2 Limits and defaults (apps only).** Stored data MUST follow these limits; the allowed values and defaults of the settings are those of SET-5.

| Data | Limit | Removed |
| --- | --- | --- |
| Browsed map tiles | `Browsed tiles limit` (SET-13) | least recently used first above the limit; all by `Clear browsed tiles` (OFF-24) |
| Browsed elevation tiles | the same value, counted separately | as browsed map tiles |
| Region tiles, map and elevation | none | when no region uses them any more, they become browsed tiles (OFF-20) |
| Saved places and saved answers of the search | none | all by `Clear saved places` (SRCH-29); saved answers are reused for `Reuse searches for` (NET-8) |

When a newly stored browsed tile takes a total over its limit, the least recently used browsed tiles of that kind MUST be removed until the total is within the limit. A tile is used when the map shows it or a computation reads it. Tiles of a region (OFF-9, OFF-10) MUST NOT count towards a limit and MUST NOT be removed while a region uses them. A removed tile is fetched again when it is needed and the network is available. Where regions overlap, the browsed map tiles MAY exceed the limit by at most the size of the map tiles those regions share. When the user lowers `Browsed tiles limit`, the least recently used browsed tiles of each kind MUST be removed at once until each total is within the new limit (OFF-22); region tiles stay. Raising the limit MUST NOT remove any tile.

**STORE-3 Units.** Sizes MUST be shown in whole MiB (DOM-31), rounded half up (DOM-33), formatted as DOM-32 specifies. A shown size of tiles is the sum of their data, not the space they take on the device.

Example: 183.4 MiB → `183 MiB`; 183.5 MiB → `184 MiB`.

**STORE-4 Low device storage (apps only).** The device's storage is low by the platform's own low-storage condition (iOS: IOS-6). While it is low, region downloads MUST pause, and resume as OFF-16 specifies.

**STORE-5 Intact tiles (apps only).** A tile MUST be stored completely or not at all. When the app is ended or the device loses power while a tile is being written, the app MUST NOT use a partial tile afterwards; a tile whose data is gone counts as not stored and is fetched again when needed.

**STORE-6 Website storage.** Web: the website keeps no tiles, regions or tile limits of its own and gives no offline guarantee. Tiles live only in the browser's HTTP cache, which honours the servers' caching headers, MAY serve tiles within their freshness, and may be cleared by the browser at any time. The website MUST leave tile caching to that cache and MUST NOT bypass or defeat it (no cache-busting query parameters, no requests that skip the cache).

**STORE-7 Storage full while browsing (apps only).** When a tile fetched while browsing cannot be stored for lack of space, the app MUST use it for the map and the computations that need it, without keeping it. Nothing fails because of it, and no notice is shown. The tile counts as not stored: it is fetched again when it is needed again. Region downloads follow STORE-4 instead.

### 5.3 Performance

Each budget names what is timed, its setup and its check. Measured values are in Appendix C; a measured value that misses its budget does not change the budget. Appendix C.4 lists targets for internal steps that served these budgets; they bind nothing (PROJ-13).

**PERF-1 Reference setup.** Every budget in this section MUST be met on the reference setup below, unless the requirement names another setup.

| Parameter | Reference value |
| --- | --- |
| Visible map area | 400 × 850 pt, portrait (340 000 pt²); see the reference screen below |
| Map zoom | 12.0; 11.0 where stated |
| Places | Lauterbrunnen, 46.5935° N, 7.9091° E; Interlaken, 46.6863° N, 7.8632° E |
| Dates | 2025-12-21 and 2025-06-21; zone Europe/Zurich |
| Shade resolution | `Normal`, unless stated |
| Elevation tiles | held, stored or cold (DOM-10), as each budget states |
| Reference devices | **Android:** a mid-range Android phone with 8 cores, released in the last 3 years. **iOS:** an iPhone of similar single-core speed. **Web:** a laptop with 4 cores running a current Chromium-based browser and Safari, and the Android reference phone's browser, as WEB-21 assigns them. |
| CI machine | A build machine of at least 2 cores |

Reference screen: a device whose visible map area is within ±15 % of 340 000 pt² (289 000 to 391 000 pt²) counts as having the reference screen. On it, the budgets of work over the visible area (the overlay, its day and their data volume) are multiplied by the ratio of its area to 340 000 pt².

Checks:

- **CI:** an automated test on the CI machine. It checks only absolute budgets of 20 ms and less of pure computations on data already in memory, and ratios measured on the same machine in the same run. The timing tests run one after another in a CI job of their own, and each MUST give the same verdict in every run; the repetitions, warm-up and further isolation that achieve this are the agent's, and the report names them (9.5).
- **Device:** a manual check (TEST-8) on the reference device, read from the debug box's timings (DEBUG-4) or from timing records of the same quantities, taking the median of 3 runs. Every device budget is checked at least once on each platform.
- Budgets of data volume are checked by counting requests, tiles read and bytes (PERF-18), not by timing.

Example: a phone whose visible map area is 411 × 891 pt (366 201 pt², ratio 1.077) counts as having the reference screen; there the `Normal` budget of PERF-7 is ≤ 538.5 ms.

**PERF-2 Responsive map.** While any computation of this section runs, the map SHOULD follow pans, zooms and time-tape drags at the display's frame rate, and the time tape SHOULD scroll, fling and snap without dropped frames. While the user pans the map or drags or flings the time tape, the interval between two successive frames MUST NOT exceed 100 ms. Storage and network access MUST NOT block the interactive path, and receiving and drawing positions MUST NOT delay map gestures. At any time, a tap on the location button MUST show the button's new state and, when it centres the map (LOC-13), start the map move, within one frame (16 ms). Check: device.

**PERF-3 Sun position and events.** Recomputing the sun's position, the day's events and day length for a new time or location MUST take at most 5 ms. Check: CI and device (the same budget).

**PERF-4 Altitude at a location.** When the tiles of a location are held, its altitude MUST be ready in under 0.1 ms. Check: CI.

Example: the four-tile corner 46.55886° N, 7.91016° E (REF-30), with its 4 tiles held → altitude in < 0.1 ms.

**PERF-5 Horizon of a location.** Measured from the moment the camera is at rest (DOM-12), at the reference places:

| Tile state | Budget |
| --- | --- |
| all tiles held | ≤ 300 ms |
| tiles stored | ≤ 2 s, for up to 53 tiles |
| cold | time not budgeted; data volume as PERF-18 |

A horizon computed with some tiles unavailable (offline) MUST NOT wait for them: it takes no longer than the same horizon computed with all tiles, within measurement noise. Check: device for the time budgets; CI for the offline-versus-online ratio, at most 1.1, the allowance for that noise.

**PERF-6 Sun periods.** From a computed horizon, the sun periods of a day MUST be ready within 50 ms, also for a new date at the same location (HOR-10). Check: device.

**PERF-7 Sun and shade of the selected time.** With the visible area's tiles held, the `Sun & shade` overlay of one time MUST be computed on the reference device within `Fast` ≤ 250 ms, `Normal` ≤ 500 ms and `Detailed` ≤ 1 s, at zoom 12 and at zoom 11 alike. With the tiles stored (about 70 tiles) it MUST be ready within 3 s; cold, its data volume is as PERF-18. A night position (SHADE-5) MUST take at most 20 ms. Check: device; the night position also on CI, with the same budget.

**PERF-8 Showing a computed time.** When the overlay of the selected time is already computed, the time from the change of time, date, overlay switch or app return to the overlay drawn on the map MUST be at most 100 ms. This includes a step combined from an earlier day's cells and new cells after a pan (SHADE-14), and an earlier day's step that the app shows on its own area while the visible area is computed again (SHADE-11). Each time-tape step MUST take its colour within 100 ms of its state becoming known. Check: device.

**PERF-9 Whole day of sun and shade.** At the reference setup, with the elevation tiles stored, a fresh `Sun & shade` day, computed in the background as SHADE-12 specifies, SHOULD be complete within 110 s. Check: device.

**PERF-10 Day after a pan.** After a pan by half a screen at zoom 12, with the earlier area's day complete and kept (SHADE-13), computing the new area's day MUST take at most 80 % of the time of a fresh day of the same area and date, on the same device. Check: device; on CI as a ratio on simulated flat terrain (TEST-6), timing only the app's own work, not the waits for tiles.

**PERF-11 Recall of computed days.** A computed day MUST be shown within 100 ms, without being computed again, when its date is selected again, the overlay is switched off and on, the user returns to the app, or the shade resolution returns to a preset whose day is computed. At least the 4 most recently used days MUST be recallable, on every platform; more MAY be kept (SHADE-13). Check: device.

**PERF-14 Place search, local work.** On the reference device, the saved matches for a changed text, with 20,000 saved places, MUST be listed within 50 ms, and an answer of 10 results MUST be parsed, saved and listed within 50 ms of its arrival. Network time is not budgeted. Check: device, which also records how often a Photon request reaches its 10 s limit (NET-6).

**PERF-18 Data volume.** In the Alps at the reference setup, cold:

- a location's horizon SHOULD need at most 53 elevation tiles (about 7 MB), counting every tile it reads, those it shares with the altitude included;
- a new screen's overlay SHOULD need at most 70 elevation tiles (about 10 MB);
- an altitude MUST need at most 4 tiles of zoom 12 (about 140 KiB each).

Check: CI, by counting the tiles read from the pinned tiles of the point and overlay sets of B.11; a count above its limit fails the check, also where the limit is a SHOULD. The first implementation's counts are in C.2 and C.3.

**PERF-19 Memory.** At the reference setup, the reference device MUST NOT stop the app for lack of memory while it computes a horizon, an overlay of one time or a whole day. It MUST keep the recall of PERF-11. Check: device.

### 5.4 Privacy

**PRIV-1 No tracking.** The apps and the website MUST NOT contain analytics, advertising, crash reporting to third parties or accounts. The servers they contact are those of NET-3.

**PRIV-2 What leaves the device.** Requests reveal only what their feature needs: a map or elevation tile request reveals the tile; a search request sends the typed text and the rounded crosshair as its bias (SRCH-8). The device's own position (3.9) MUST NOT be sent anywhere.

**PRIV-3 Local data.** Settings, saved places and searches, stored tiles and regions MUST stay on the device (Web: in the browser's storage for the website's origin). The app does not synchronise or back them up. The apps MUST exclude them from the platform's backups and device transfers (Android: Auto Backup; iOS: iCloud backup).

## 6 Android

**AND-1 Supported versions.** The app MUST run on Android 10 (API level 29) and every newer version, on phones and tablets, in portrait and landscape, also on devices without Google Play services.

**AND-2 Identity and distribution.** The app's application id MUST be `com.sunshine.app` and its name on the launcher `Sunshine`. Its version name is the `<version name>` of the About section (ABOUT-2) and the `<versionName>` of the User-Agent (NET-1). The app is distributed as an installable APK. Release signing, the launcher icon, the distribution channel and version 1.0.0 are decided by the product owner before the first public release; until then the builds of the continuous integration are the deliverable.

**AND-4 Permissions.** The app MUST use only these platform permissions:

- internet access and the network state;
- precise and approximate location, while the app is in use only; never background location;
- posting notifications (Android 13 and later), for the download notification;
- a foreground job of the data-sync kind, for region downloads;
- receiving the device's start and keeping the processor awake (boot completed, wake lock), for the background work of AND-7.

It MUST NOT ask for any other permission, such as storage access. It asks for location and notifications only as LOC-4, LOC-6 and OFF-14 specify.

**AND-5 Location on Android.** Positions MUST come from the platform's own location service, with its satellite and network providers, not from a service that needs Google Play services (LOC-15). On Android 12 and later the platform's dialog offers the choice between precise and approximate location (LOC-4). After a rotation the dot MAY show grey until the next position arrives (LOC-12).

**AND-6 Online on Android.** The device MUST count as online (DOM-29) while its default network has validated internet access, and "the network returns" when it gains it.

**AND-7 Region downloads in the background.** Region downloads (OFF-14, OFF-16) MUST run as background work that the platform keeps: it continues while the app is in the background or the screen is off, and the platform resumes it without the app being opened after the network returns, after the storage is no longer low, after the app's process ended and after a device restart.

- While it runs, it is a foreground job of the data-sync kind, with its notification (OFF-14) ongoing in the notification channel `Offline downloads`.
- Where the platform refuses to start the foreground job from the background (Android 12 and later, e.g. when the network returns while the app is not shown), or ends or refuses it because of Android 15's limit of 6 hours of data-sync foreground jobs per day, the download MUST continue as ordinary background work, without the notification.
- On Android 13 and later the notification permission is asked as OFF-14 specifies.

**AND-8 Background computation.** The background day of the overlay MUST keep computing while the app's process runs in the background (SHADE-12).

**AND-9 Back navigation.** The platform back (UI-2) is the system back gesture or button.

**AND-10 Rotation and recreation.** Window size changes (UI-6) include split screen and freeform windows. Recreation after the platform ended the app's process in the background follows UI-7.

**AND-12 Storage on Android.** Kept data (STORE-1) MUST be kept in the app's own internal storage, not in its cache directory and not in shared storage.

**AND-13 Screen and text.** The platform's text size setting (UI-47) is the system's font size (default: font scale 100 %); every font scale the system offers is in scope.

**AND-14 Platform conventions.** The platform conventions of UI-38 are those of Material Design. The date dialog MAY be the platform's calendar date picker dialog and the clock dialog the platform's time picker dialog, in 24-hour mode whatever the device's 12/24-hour setting (TIME-7); as native dialogs they keep the platform's fonts and symbols (UI-38). Their test ids (UI-49) MUST be addressable.

## 7 iOS

**IOS-1 Supported versions.** The app MUST run on iOS 18 and every newer version, on iPhone and iPad, in portrait and landscape. Split View and Slide Over windows are windows for UI-13.

**IOS-2 Identity and distribution.** The app MUST be an iOS app named `Sunshine`. Its bundle identifier MUST be `com.sunshine.app` where that identifier is free, else the identifier that the product owner names in phase 1 of the iOS generation (9.9). Its version string is the `<version name>` of the About section (ABOUT-2) and the `<version>` of the User-Agent (NET-1). Release signing, the distribution channel and version 1.0.0 are decided as on Android (AND-2).

**IOS-4 Location on iOS.**

- The app MUST ask only for access while the app is in use, never for "always" (LOC-4).
- The app MUST provide the purpose text that the platform shows in its location dialog: `Sunshine shows where you are on the map and can move the map there.`
- The platform shows its dialog only once: after a refusal, every tap of the location button shows `Location access is off for Sunshine.` (LOC-5).
- Access with "Precise Location" switched off counts as approximate access (LOC-9).
- Access allowed once lasts for the current session only; the next session asks again at the first tap of the location button.
- `Settings` in every location notice, `Location is switched off.` included, MUST open the app's page in the Settings app (LOC-10).

**IOS-5 Region downloads in the background.** Region downloads MUST use the platform's background transfer and processing facilities: they continue while the platform lets them, and otherwise resume by themselves the next time the app runs, without fetching stored tiles again (OFF-16). There is no download notification (OFF-14); a download's progress MUST be shown only on the Offline page (OFF-15).

**IOS-6 Low storage.** The storage MUST count as low (OFF-16) while the free space is below 500 MiB, and from the moment a tile cannot be written for lack of space until the free space is found to be 500 MiB or more.

**IOS-7 Background computation.** The background day of the overlay (SHADE-12) MUST compute while the platform lets the app run in the background; after a suspension it MUST resume at the return without computing the computed steps again.

**IOS-8 Back navigation.** On every page (Settings, Custom resolution, Offline, Search) the platform back (UI-2) MUST be the page's back arrow and the swipe from the left edge; the map screen has no back. Dialogs and sheets close with `Cancel` and, where the platform allows, a tap outside.

**IOS-9 State restoration.** When the platform ended the app in the background, its relaunch MUST restore the state of UI-7. A start after the user closed the app from the app switcher is a launch (UI-8).

**IOS-11 Storage on iOS.** Kept data (STORE-1) MUST be kept in app storage that the platform does not purge, not in the caches directory.

**IOS-12 Screen and text.** The safe area (UI-10) MUST follow the platform's safe-area layout. The platform's text size setting (UI-47) is Dynamic Type (default: Large); every Dynamic Type size is in scope.

**IOS-13 Controls and text entry.** The platform conventions of UI-38 are those of Apple's Human Interface Guidelines. The date dialog MAY be the platform's calendar date picker, and the clock dialog a time picker in a sheet with `OK` and `Cancel`, keeping the platform's fonts and symbols (UI-38); the clock MUST be 24-hour, whatever the device's 12/24-hour setting (TIME-7). The time tape MUST be an adjustable element for VoiceOver: swiping up acts as `Later`, swiping down as `Earlier`, and both are also offered as named actions (TIME-12).

## 8 Web

**WEB-1 Supported browsers.** The website MUST work in the latest two major versions of Chrome, Edge, Firefox and Safari, on desktop computers and on phones and tablets. Safari on iOS and iPadOS follows the system's version, so there the latest two major system versions count.

**WEB-2 Distribution.** The website MUST consist of static files that any static web host can serve: it has no server of its own, and every computation runs in the browser. It MUST be served over HTTPS, as browsers offer geolocation and the screen wake lock only to secure pages. The About section's version line shows the website's version name (ABOUT-2). The website is for the product owner's personal use and is not announced or listed anywhere. It MUST ask search engines not to index it: every page MUST carry the robots directive `<meta name="robots" content="noindex, nofollow">`, and the site's root MUST serve a `robots.txt` that disallows all crawlers: `User-agent: *` followed by `Disallow: /`.

**WEB-3 Online only.** The website MUST NOT offer the Settings page's `Offline maps` entry, the Offline page or region downloads (3.8); its Settings page begins with the `Display` section. Its Storage section MUST NOT show `Browsed tiles limit`, its note, `Clear browsed tiles` or its status line, and starts with `Reuse searches for`. Without network the website shows what the browser happens to have cached (STORE-6): a map tile not cached is blank (MAP-11), and an elevation tile not cached is unavailable, its results unknown (DOM-10).

**WEB-6 Own resources.** The website MUST serve its icons and fonts (UI-36, UI-37), scripts and styles from its own origin, never from a font, icon or script service or a content delivery network (NET-3).

**WEB-7 Elevation tiles in the browser.** The website MUST read Mapterhorn's tiles across origins (the server allows any origin, Appendix A) and decode them as ELEV-2 specifies: no colour-space conversion, no premultiplied alpha, no resampling.

**WEB-8 Background work in the browser.** Horizons, overlays and the agreement check SHOULD run off the page's main thread, so that PERF-2 holds. "Leaving the app" (SHADE-12) is the page becoming hidden; browsers may slow a hidden page, and computing resumes when the page is visible again.

**WEB-9 Launches, reloads and history.** Every page load MUST be a launch (UI-8). Pages have no addresses of their own: a reload, or a new tab opened while a page is shown, starts at the map screen. "Going to the background" (MAP-6) is the page becoming hidden or being closed. Opening the Settings, Custom resolution or Search page MUST add an entry to the browser's history, so that the browser's back button acts as the platform back (UI-2).

Example: the Settings page is open and the user reloads the page → the map screen is shown, and the address in the browser's address bar is the same as on the map screen.

**WEB-10 Browser storage.** Saved places and saved answers (SRCH-20) MUST be kept in the browser's persistent storage for the site, like the settings (SET-17). Clearing the site's data in the browser is a fresh install: every default applies and no place is saved. When the browser refuses storage (private browsing, a full quota), the search MUST work without saved places and without reusing saved answers, and `Clear saved places` still shows `Saved places cleared` (SRCH-29).

**WEB-11 Pointer and keyboard.** The platform conventions of UI-38 are those of native HTML elements: buttons, links, fields and dialogs are the matching HTML elements, so that the browser's keyboard and accessibility behaviour applies to them. With a mouse, dragging MUST pan the map, the wheel (forward: in) and a double click zoom it about the point under the pointer, and a single click centres it like a tap (MAP-1, MAP-8); one wheel notch zooms by at most one level, and a trackpad pinch follows the gesture; the tape is dragged and flung with touch and mouse alike (TIME-10). With a keyboard:

- every control MUST be reachable with the Tab key, including the links of the attribution card and of the About section;
- the tape is focusable, and on the focused tape the Left and Right arrow keys MUST act as `Earlier` and `Later` (TIME-12);
- Escape MUST close an open dialog, as `Cancel` does, or else the open page, like the back arrow;
- the map is focusable; on the focused map the arrow keys MUST pan it by 25 % of the map's width or height (Right: the crosshair lands on the point that was 25 % of the map's width east of it), and `+` (also `=`) and `-` MUST zoom in and out by one level about the map's centre, within MAP-1's limits;
- the element that has the keyboard focus MUST show the focus ring of UI-38.

**WEB-13 Location.** Positions MUST come from the browser's geolocation.

- The platform's dialog of LOC-4 is the browser's own permission prompt, shown when the page first asks for a position.
- A refusal the browser remembers counts as refused for good (LOC-5). A prompt that the user closes or ignores without a remembered decision is a refusal after which the dialog would be shown again.
- Browsers do not tell precise from approximate access: the website shows no approximate notice (LOC-9).
- The location notices have no `Settings` button. When access is refused, a tap of the location button shows `Location access is off for Sunshine.` alone (LOC-5). When the browser reports the position as unavailable, which is how it reports a switched-off location, a tap shows `Location is switched off.` alone (LOC-10).
- Where the browser reports, without asking, that access was granted in an earlier visit, the page MUST start position updates when the map is shown, so that the dot appears without a tap (LOC-11); where the browser cannot tell, it waits for the first tap.
- "Visible" (LOC-15) is the page being visible: updates stop while the tab is hidden, the browser is minimised or the screen is off.
- Where the browser gives no last known position, no grey dot is drawn before the first position (LOC-12).

**WEB-14 Place search.** Search requests go from the browser directly to Photon. On phones the keyboard opens where the browser allows focusing the search field from the tap that opened the page (SRCH-4).

**WEB-16 Links and attributions.** Links (ABOUT-1, ABOUT-2, SRCH-3) MUST open in a new browser tab; the website's own tab stays as it is.

**WEB-19 Screen and windows.** The platform's text size setting (UI-47) is the browser's font size and zoom (default: 16 px at 100 %); UI-47 applies up to 200 % of the default, and beyond it the layout is best effort. On devices with a notch the safe area (UI-10) follows the viewport's safe-area insets.

**WEB-20 Debug box.** In the `Tiles` lines (DEBUG-5), a tile that the browser's cache answered without the page being able to tell MUST count as one from the network.

**WEB-21 Budgets.** The budgets of section 5 apply to the website on its reference devices (PERF-1):

- the responsiveness budgets of PERF-2 on the Android reference phone's browser;
- every other budget on the web reference laptop, in a current Chromium-based browser and in Safari;
- in addition, the time budgets of PERF-5 to PERF-11 on the Android reference phone's browser, at twice their value; ratios and data volumes stay as they are.

Example: PERF-7, `Normal`, map zoom 12, tiles held → ≤ 500 ms on the laptop, in both browsers, and ≤ 1 s in the Android reference phone's browser.

**WEB-22 Request limits of the website.** On top of NET-5, the website MUST limit the requests it starts to each server, per page (browser tab); each page load (WEB-9) starts with no request counted:

| Server | Started requests, any 10 s window | Started requests, any 60 min window |
| --- | --- | --- |
| `tile.opentopomap.org` | at most 150 | at most 3000 |
| `tiles.mapterhorn.com` | at most 400 | at most 2000 |
| `photon.komoot.io` | at most 10, and at most 1 in any 1 s | at most 120 |

A request counts when the page starts it, whether the server or the browser's cache then answers it.

- A request over a limit MUST wait until the window allows it. It is not dropped, and it does not count as failed (NET-9): a result that waits for it is not unknown because of the wait.
- A waiting request that is no longer needed (a map tile that left the view, a search text that changed) MUST be dropped without being sent.
- While a limit has held a needed request back for 2 s or longer, the map screen MUST show the slowed notice of MAP-12. It disappears when no needed request has been held back for 2 s or longer any more.
- On the search page, `Searching…` stays shown while a search request waits (SRCH-6).

Examples:

- Between 0 s and 2 s the page starts 150 requests to `tile.opentopomap.org`. At 3 s the user pans and 20 new map tiles are needed → none of them is sent before 10 s; from 5 s until the last of them is sent, the map screen shows the slowed notice (MAP-12).
- The request for `eig` was sent at 0.0 s; the user types `e` at 0.1 s, and the request for `eige` becomes due when SRCH-5's pause has passed, between 0.35 s and 1.1 s → it is sent when it is due or at 1.0 s, whichever is later, never less than 1 s after the request for `eig`, and `Searching…` is shown from the moment it is due.

## 9 From this spec to the running apps

### 9.1 The idea

The website is generated first, and its runs also test this spec. They begin with spec probes: a probe is the first part of the website's first generation, after which it stops and reports (9.3). The product owner puts each contradiction and everyday gap (PROJ-6) that a probe reports into the spec, and probes repeat until a probe finds no contradiction and no everyday gap, or until the product owner judges that what a probe found needs no further probe. Then the website's full first generation runs. Android follows, then iOS.

Until the product owner has accepted a generation of the website by merging it (9.7), each probe and each full generation starts from the spec alone, as a first generation (9.2). Once a platform's generation has been accepted, that platform is generated again only as a rebuild (9.8).

### 9.2 What goes in

- **Every generation:** this spec, the pinned test data and the approved cases, on the repository's `main`.
- **The first generation, and every spec probe:** `main` holds only `spec/`, the licence, a short README and `.claude/settings.json`, which grants every tool (9.10). Nothing of the first implementation of Sunshine goes in (no code, no specs, no instructions for agents); it stays in git's history under the tag `v1-final`, and no agent reads it.
- **A later generation** (Android, iOS or a rebuild): also the approved specs and scenarios, `openspec/STEPS.md`, the checks, CI and the documents of PROJ-12, as `main` holds them, but not the code of the other platforms (PROJ-7).

The base branch of a generation (TEST-5) stays unchanged from the go (9.9) until the generation's pull request is merged or closed, or a probe has reported: a change there can conflict with the generation's branch and stop the pull request's CI. Changes before the go, such as a permission that the session lacks and the product owner grants in phase 1, are made first; the agent makes its generation branch after the go, from the base as it then stands.

### 9.3 How a generation runs

Every generation keeps these invariants. The order and split of the work, the OpenSpec changes and their names, and the way of working are the agent's; C.8 recommends one way.

1. **Phase 1** (9.9): the agent makes sure that the run can finish unattended, and waits for the product owner's go. After the go, nothing waits for approval: the approved spec approves the whole generation.
2. **Scenarios before code.** The requirements and scenarios of every rule, for all three platforms, and `openspec/STEPS.md` are written as TEST-3 says before any code of the app, and pass strict validation and the rule check of TEST-2. Once code of the app is written, the run changes none of them; it can add scenarios of its own (TEST-3). A later generation takes them from `main`.
3. **A harness that proves itself before feature code.** A deliberately wrong calculation fails a case; a scenario missing from a report fails the report check; a changed value in `spec/cases/` fails the lock (TEST-5). CI lists, for each pull request, the trust-critical files (PROJ-3) and the scenarios that it changes. A later generation adds its platform's part: its step definitions, its case runner, its CI job and its part of the local check script.
4. **The implementation**, recorded as OpenSpec changes, with the offline regions of 3.8 for an app.
5. **Done** when 9.6 holds.

A **spec probe** (9.1) does points 1 to 3, the scenarios for all three platforms and the harness for the website, with the scenarios checked by agents that did not write them. It then implements the calculations of 2, 3.2–3.6 and 3.10 and runs their cases (TEST-4), and writes the website's definitions of the steps of `openspec/STEPS.md` against a stub of the app: the test ids of UI-49 without behaviour, against which each step definition is run at least once, locally, in a scenario that uses it; the probe does not run the whole suite against the stub, locally or in CI, and the scenarios need not pass against it. Then it stops: it builds no other part of the app, does not show stability (9.6), opens no pull request and is not merged. It pushes its branch and ends with its report (9.5).

### 9.4 What comes out

- The implementation in its folder (0.5).
- After the first generation also: the specs with the scenarios, `openspec/STEPS.md`, the checks and CI.
- A build that the product owner can install or open, as a CI artifact: an APK (Android), a build for the simulator and an unsigned build for a device (iOS), the static files (web).
- The documents of PROJ-12, updated for the platform.
- The generation report (9.5).
- One pull request, ready for review and not a draft.

### 9.5 The generation report

The agent writes one report at the end, as `docs/generation/<platform>-report.md` and as its last message. Its core:

- the state of the run against each point of 9.6, with what CI showed, not only what ran locally;
- the time and the usage of each step of the run, such as the steps of C.8;
- the questions of phase 1 with the product owner's answers;
- each contradiction and everyday gap of PROJ-6, with who meets it and how often, its reading and the tests that pin it, and the conflicts of PROJ-2; a defect of the harness or of the agent's own files is no gap of the spec and goes elsewhere in the report;
- each decision that the agent took under PROJ-6 and that a user could notice, such as a text that the interface shows and this spec does not give, with a short reason;
- each check that the agent could not run and each build of 9.4 that CI could not make, with the reason, and each test that it thinks wrong;
- how the stability of 9.6 was shown, how the timing tests give the same verdict in every run (PERF-1), and each failure that came and went and was reported instead of fixed;
- the mutants that the tests did not catch, where mutation testing ran: it runs late and in the background, and no point of 9.6 waits for it; if it has not finished when the rest of 9.6 holds, the report gives the mutants found so far and says that it did not finish;
- the results of the B.9 smoke test;
- for a spec probe, each step of `openspec/STEPS.md` that could not be defined against the stub, with the reason;
- what the product owner must still do.

Beyond the core and what other rules ask the report to name, its content and its format are the agent's: whatever else helps the product owner decide, such as the technology chosen, the other decisions that the agent made and why, the budgets of section 5 that it measured, suggestions to improve the spec and the first prompt, and for a probe the defects that the checkers found in the scenarios and the result of each case. A spec probe's report holds the items of the core that apply to it, starting with the contradictions and everyday gaps.

### 9.6 A generation is done when

- all scenarios and all cases of the platform pass, apart from those that disagree with the spec (PROJ-2);
- strict validation, the scenario check of TEST-1, the rule check, the report check of TEST-7 and the lock of TEST-5 pass;
- the platform's automated scenarios and cases and the harness's self-tests (9.3), with the timing tests in their own serial job (PERF-1), are shown stable in CI's configuration: in CI (PROJ-11), or locally with the same pinned tools, browser build and parallelism as CI. Each failure is explained, and fixed unless it is a conflict with the spec (PROJ-2). A failure that comes and goes gets at most 2 attempts at a fix; then it is reported (9.5), not chased, and counts against no point of this list, also where it is a timing test that PERF-1 requires to give the same verdict in every run;
- the app itself, not only the case runner, shows at Interlaken on 21 December 2025, on the pinned tiles of T-INT, the two sun periods of REF-60 in its headline;
- an agent with a fresh context has reviewed the result against the spec, and each finding is fixed or listed in the generation report;
- the build of 9.4 exists as a CI artifact;
- the documents of PROJ-12 match the generated implementation;
- the pull request is open and CI is green, apart from the tests that disagree with the spec (PROJ-2);
- the generation report is written.

A check that the agent cannot run where it works, such as the UI tests of an app without an emulator, runs in CI. Where CI cannot run it either or cannot produce the build, such as iOS without a macOS machine (0.5), the generation still counts as done, and the product owner runs the check and makes the build on a Mac before the merge.

If the budget runs out before all of this holds, the agent stops at a consistent state, pushes, opens the pull request and writes the generation report, starting with what is not done.

### 9.7 After the generation

The product owner reads the generation report, reviews as PROJ-3 says, runs the manual checks (TEST-8) on a device, merges (PROJ-5), puts the reported contradictions and everyday gaps into the spec (PROJ-6) and has the added cases moved (TEST-4). For the website, the product owner puts the static files on a host (WEB-2).

### 9.8 A complete rebuild

A rebuild (PROJ-8) runs as a later generation of its platform (9.2). Where the spec changed after the scenarios were approved, it starts with the first step of PROJ-9 for the changed rules, in one change. Then it deletes the platform's folder without reading it and writes all code of the platform again; no earlier code of the platform is input. A rebuild is done when every point of 9.6 holds, and the product owner reads the trust-critical files again.

### 9.9 The first prompt

The agent that starts a run gets this spec, access to the repository and the prompt below, with `<platform>` replaced by `web`, `android` or `ios`, and `<run>` by `a full generation` or `a spec probe`.

```
You build the <platform> implementation of Sunshine from the attached spec,
spec/SPEC.md, in two phases. This run is <run> (9.1).

Phase 1, with the product owner (Q): ready to run unattended
- Read section 0, section 9 and what else you need to plan; you need not
  read the whole spec.
- Name the tools that your run needs (9.10).
- Check, by trying them: your access to the repository (clone, and push
  to a branch); that you can read the results of CI runs (on GitHub,
  through its REST API, e.g. gh api repos/<owner>/<repo>/actions/runs);
  the permissions of your session (9.10), which you cannot grant
  yourself; the folder of your session, which holds no file of the
  first implementation (9.10); the spec-driven-setup skill if main has no
  OpenSpec scaffold yet; each tool that you named, in the build that CI
  uses or will use (for the website, the browser build that the pinned
  test tool installs); and the base of your worktrees: the repository's
  default branch holds only what 9.2 says, and a worktree made as below
  starts at the current commit of your branch. For a missing permission,
  ask Q to grant it; for a missing tool, give Q the command that
  installs it.
- If you find instructions or memories, also at user level, that describe
  the first implementation of Sunshine (tag v1-final), tell Q, and do not
  use what they say.
- Ask Q for the budget of the run: how long it may take, and how much
  usage and how many CI minutes it may spend (PROJ-11). If it runs out,
  do as 9.6 says (a spec probe opens no pull request).
- Decide engineering choices yourself (PROJ-4). Ask Q only what the spec
  leaves to Q, such as the budget, the base branch (TEST-5) or the iOS
  bundle identifier (IOS-2), and what blocks the run.
- Put this to Q in one message: the tools that you named, what you
  checked, and each question with the answer that you recommend. If
  nothing is open, say so. Then wait for Q's answers, any permission
  that you lack, and the go.

Phase 2, without Q: the run
After the go, you work alone until the run is finished. Do not stop to
ask, and do not wait for approval. Keep a wake-up for each test run or
other job in the background, such as a task notification or a monitor,
instead of ending your turn.

Your sources
- The spec is your only source for what to build; 0.1 says what binds
  you. Do not look for the first implementation of Sunshine, in the
  history of the repository or anywhere else, and do not read the code of
  another platform (PROJ-7).
- Handle each gap as PROJ-6 says.

How the result is trusted
- Nobody reads your code apart from the trust-critical files (PROJ-3), so
  the tests and the expected results must prove that it is right.
- Never change the spec, the pinned test data or an approved case
  (PROJ-6). You can add tests of your own, and cases as TEST-4 says.
- If main holds no approved scenarios yet, let them be written as TEST-3
  says before you write code; otherwise a test only repeats the
  misunderstanding of the code that it checks. Approved scenarios are
  input: do not change them, but where the spec changed after they were
  approved, first update the scenarios of the changed rules in the same
  way.
- Never weaken, skip or delete a test or an expected result to get a green
  run, and let a check run every test (TEST-7). Keep an approved case or
  scenario that looks wrong; where it and the spec disagree, follow PROJ-2.

How you and your agents work
- You orchestrate. Plan from section 9, an index of the rule ids and
  titles, and your progress record; read rule text only where a decision
  needs it. Give each agent one task. Each agent reads section 0, the
  rules of its task and openspec/STEPS.md, not the whole spec; it runs
  the scenarios and cases of its task, and ends when it delivers. Full
  suites run in the background or on CI.
- Each agent that writes files works in its own worktree, on its own
  branch made from the current commit of your generation branch (git
  worktree add -b <name> <path> <your branch>), never from main or the
  repository's default branch, and checks git log -1 before it reads any
  file. You merge its branch into yours once its tests pass.
- Before it delivers, every agent, you included, runs its checks on a
  fresh checkout of its branch.
- When a session hook asks for a commit or a push, an agent commits only
  its own work, and only once that work's tests pass; never the files of
  another agent.
- Keep a progress record in the repository, from which a new context
  can resume: what is done, in progress and next. It holds the state
  when you lose your context, or when you stop your agents at a usage
  limit and resume them later.
- Tests are hermetic (TEST-6).
- Push your branch often. Open the pull request at the end, when every
  other point of 9.6 holds (PROJ-11), as ready, not as a draft. Never
  merge a pull request, and never push to main.
- Where this prompt and the spec-driven-setup skill differ, this prompt
  wins, for example on when and how you open the pull request.
- Commit messages and pull requests carry no attribution line and no link
  to a session.
- Appendix C.8 recommends an order and a way of working; it does not
  bind you.

If this run is a spec probe
- Do only what 9.3 lists for a probe, and stop after the step definitions
  against a stub: build no other part of the app, do not show stability,
  and open no pull request. Push your branch and write the probe's report
  (9.5), starting with the contradictions and everyday gaps (PROJ-6).

At the end of a full generation, write or update the documents of
PROJ-12. At the end of every run, write its report (9.5).
```

### 9.10 Facts for the setup session

| Item | Value |
| --- | --- |
| Repository | `lukaspestalozzi/sunshine` on GitHub; its `main` before the first generation: 9.2 |
| Hosting and CI | GitHub, with GitHub Actions (PROJ-11). `main` is protected, so that only the product owner merges (PROJ-5) |
| AI tools | Claude Code, in a cloud session or on the product owner's machine |
| Tools on the machine | OpenSpec (TEST-1) and a way to open pull requests (such as `gh`). The other tools follow the agent's choices (PROJ-4); the agent names them in phase 1 and checks them there (9.9). Local runs use the same pinned tool and browser builds as CI: for the website, the browser build that the pinned test tool installs, as a preinstalled browser of another version may lay text out differently |
| Permissions of the session | All: the repository's `.claude/settings.json` (9.2) sets the permission mode `bypassPermissions` and allows each built-in tool, so that the agent uses every tool without asking. The agent checks in phase 1 that its session has them (9.9); where the session's own permission mode holds one back, the product owner grants it before the go, as an agent cannot grant its own. They are no security boundary; the protection of `main` is |
| Folder of the session | Holds no file of the first implementation that the tool loads by itself, such as its `CLAUDE.md` or `.claude/`, and the repository's default branch, from which tools start worktrees, holds only what 9.2 says. The files for agents that `main` holds belong to this project, and the agent uses them |
| Network | The package registries of the chosen tools, and GitHub's REST API, through which the agent reads the results of CI runs (9.9); tests need none (TEST-6) |
| Website host | Chosen by the product owner after the first generation (WEB-2) |

## Appendix A: Data sources and attribution

**DATA-4 Fixed sources.** The map, the elevation data and the place search each come from one fixed source, in the table below. An implementation MUST NOT use another source for them, nor an online service for the elevation of single points.

| Source | Provides | Endpoint | Format | Attribution text (verbatim) |
| --- | --- | --- | --- | --- |
| OpenTopoMap | Base map | `https://tile.opentopomap.org/{z}/{x}/{y}.png` | PNG raster tiles, 256 px, tile zooms up to 17 | `Map data: © OpenStreetMap contributors, SRTM \| Map style: © OpenTopoMap (CC-BY-SA)` |
| Mapterhorn | Elevation | `https://tiles.mapterhorn.com/{z}/{x}/{y}.webp` | Lossless WebP, 512 px, Terrarium encoding; zooms 10–14 used (3.4) | `Elevation: © Mapterhorn and its sources`, linking to https://mapterhorn.com/attribution/ |
| Photon by komoot (public instance) | Place search | `https://photon.komoot.io/api/` | GeoJSON (3.10) | `Search: Photon by komoot, © OpenStreetMap contributors` |
| Material Symbols | Icons | – | – | `Icons: Material Symbols (Apache License 2.0)` |

In the Alps, Mapterhorn's data comes from the national terrain models (swisstopo, BEV, Bavaria, IGN, ARSO, Italian regions and provinces), with Copernicus GLO-30 elsewhere. The full list is published at https://download.mapterhorn.com/attribution.json; Mapterhorn's attribution page, which the About section links, covers it.

All three servers answer with `Access-Control-Allow-Origin: *` (checked 2026-12-05), so the website can call them directly from the browser.

**DATA-1 Attribution.** Every attribution text above MUST be shown in the About section (3.11) with its link. The map credits its data as UI-50 specifies.

## Appendix B: Reference values

The test oracles of the requirements; each value becomes one or more approved cases (TEST-4). Times are local clock times of the stated zone, with its UTC offset where it matters. Where an expected value is followed by a number in brackets, such as "1132.1 m (1132.08)", the bracketed number is the unrounded oracle value and the value before it is the expected value (REF-30, REF-57, REF-74, REF-75).

Oracle classes:

- **External:** a published, independent source: timeanddate.com, swisstopo's approximate LV95 formulas, swissALTI3D 2 m (swisstopo), or documented sunless seasons. Such values are marked "(verified: `oracle`)".
- **Two implementations:** commons-suncalc 3.11 and astral 3.2 (which follows NOAA's algorithm) agree within the stated spread. They are named as oracles only, not as required libraries.
- **Analytic:** the value follows from this specification's definitions by hand calculation, on synthetic terrain or synthetic data.
- **Reference computation:** computed independently of the app, from Mapterhorn data at the reference resolution of PSUN-8. The sun periods REF-60 to REF-62 are PSUN-8's reference result, with this specification's own sun model (B.1), so that the app's result differs from them only as PSUN-8 says. The sunless seasons it computed for B.7 and B.8 used another refraction model, which their cases' notes record.

The `DEM` column names the tile set of B.11 whose every tile a case needs; `–`, or a table without a `DEM` column, means the case needs no elevation data. Mapterhorn rebuilds its tiles from time to time, so a DEM-dependent case is reproducible only against pinned copies. All 1057 tiles of B.11 (the union of its sets, about 130 MiB) are pinned with this specification, in git, under `spec/testdata/`; no set is optional. The file `spec/testdata/ATTRIBUTION.md` names Mapterhorn and its sources and links `https://mapterhorn.com/attribution/`; `spec/testdata/SETS.md` records when the tiles were fetched. A test MUST read the pinned copies and MUST NOT read the network (TEST-6).

### B.1 Sun position

All cases are at Interlaken, 46.6863° N, 7.8632° E, in Europe/Zurich. The elevation is the apparent elevation (DOM-21). Tolerances: azimuth ±0.2°, elevation ±0.1°. Oracle: two implementations, which agree within 0.02° (verified: commons-suncalc 3.11 and astral 3.2/NOAA).

| ID | Time | Expected | Oracle values (suncalc; astral) |
| --- | --- | --- | --- |
| REF-1 | 2025-12-21 12:00 UTC+1 | azimuth 173.5°, elevation 19.7° | 173.488° / 19.664°; 173.493° / 19.660° |
| REF-2 | 2025-06-21 15:00 UTC+2 | azimuth 225.4°, elevation 60.6° | 225.407° / 60.627°; 225.424° / 60.624° |
| REF-3 | 2025-12-21 08:20 UTC+1 | azimuth 126.1°, elevation 0.9° (geometric 0.53°) | 126.135° / 0.948°; 126.140° / 0.948° |
| REF-4 | 2025-12-21 08:11 UTC+1 | elevation −0.7°, equal to the geometric elevation | geometric −0.725°; −0.724° |
| REF-5 | 2025-12-21 02:00 UTC+1 | azimuth 46.9°, elevation −60.1° | 46.941° / −60.131°; 46.951° / −60.127° |
| REF-6 | 2025-12-21 08:11 UTC+1 | the sun is above the horizon: geometric −0.725° ≥ −0.833°, although the shown elevation is negative | geometric −0.725°; −0.724° |
| REF-7 | 2025-12-21 08:05 UTC+1 | the sun is below the horizon | geometric −1.578°; −1.577° |

### B.2 Sun events and day length

Events and day length as DOM-23, SUN-4 and SUN-5 define them, for an observer at sea level with no terrain. Tolerance: ±2 min. At Interlaken, 46.6863° N, 7.8632° E, Europe/Zurich, unless stated otherwise. The oracle column lists the timeanddate.com, suncalc and astral values, in that order; a dash means the source has no value for that event. The expected minutes are timeanddate.com's where it gives a value.

| ID | Date | Expected | timeanddate; suncalc; astral | Oracle |
| --- | --- | --- | --- | --- |
| REF-8 | 2025-06-21, UTC+2 | civil dawn 04:55, sunrise 05:34, sunset 21:25, civil dusk 22:06 | dawn: –; 04:55:29; 04:54:53. Sunrise: 05:34; 05:35:05; 05:35:09. Sunset: 21:25; 21:26:11; 21:25:40. Dusk: –; 22:05:33; 22:05:55 | (verified: timeanddate.com, two implementations) |
| REF-9 | 2025-12-21, UTC+1 | civil dawn 07:35, sunrise 08:10, sunset 16:43, civil dusk 17:19 | dawn: –; 07:35:07; 07:34:36. Sunrise: 08:10; 08:10:14; 08:10:32. Sunset: 16:43; 16:43:31; 16:42:55. Dusk: –; 17:18:39; 17:18:52 | (verified: timeanddate.com, two implementations) |
| REF-10 | 2025-03-20, UTC+1 | sunrise 06:31, sunset 18:41 | sunrise: 06:31; 06:31:31; 06:31:37. Sunset: 18:41; 18:41:34; 18:41:03 | (verified: timeanddate.com, two implementations) |
| REF-11 | 2025-09-22, UTC+2 | sunrise 07:15, sunset 19:25 | sunrise: 07:15; 07:15:36; 07:15:47. Sunset: 19:25; 19:26:11; 19:25:47 | (verified: timeanddate.com, two implementations) |
| REF-12 | 2025-03-30, clocks go forward | sunrise 07:12 UTC+2, sunset 19:55 UTC+2 | sunrise: –; 07:11:45; 07:11:55. Sunset: –; 19:55:12; 19:54:46 | (verified: two implementations) |
| REF-13 | 2025-10-26, clocks go back | sunrise 07:02 UTC+1, sunset 17:22 UTC+1 | sunrise: –; 07:01:58; 07:02:12. Sunset: –; 17:22:32; 17:22:01 | (verified: two implementations) |
| REF-14 | Tokyo, 35.6762° N, 139.6503° E; Asia/Tokyo; 2025-06-21, UTC+9 | sunrise 04:26, sunset 19:00 | sunrise: –; 04:26:02; 04:26:06. Sunset: –; 19:00:33; 19:00:15 | (verified: two implementations) |
| REF-15 | 2025-06-21 | day length 15 h 51 min | –; 15:51:06; 15:50:31 | (verified: two implementations) |
| REF-16 | 2025-12-21 | day length 8 h 33 min | –; 8:33:17; 8:32:23 | (verified: two implementations) |

The polar cases below are structural: only the presence, absence and order of the events are oracles, not their times. The windows of REF-20 are the exception; like every time of SUN-4, they take its ±2 min. The day lengths of REF-17 and REF-18 have the tolerance of SUN-5, ±2 min. Zone: Europe/Oslo.

| ID | Location, date | Expected | Oracle |
| --- | --- | --- | --- |
| REF-17 | Longyearbyen, 78.2232° N, 15.6267° E; 2025-06-21 | No civil dawn, sunrise, sunset or civil dusk. The sun is above the horizon all day; day length 24 h. | two implementations |
| REF-18 | Longyearbyen; 2025-12-21 | No events. The sun is below the horizon all day; day length 0 h. | two implementations |
| REF-19 | Tromsø, 69.6492° N, 18.9553° E; 2025-05-16 | A sunrise; no sunset; no civil dawn or dusk. | two implementations |
| REF-20 | Tromsø; 2025-05-17 | A sunset before the sunrise on the same day: sunset between 00:03 and 00:08, sunrise between 01:12 and 01:17 (UTC+2). Suncalc gives 00:07:46 and 01:12:47; astral gives 00:03:40 and 01:16:16. | two implementations |

### B.3 Day windows and synthetic horizons

| ID | Location, date, zone | Input | Expected | Tolerance | Oracle |
| --- | --- | --- | --- | --- | --- |
| REF-21 | Interlaken, 46.6863° N, 7.8632° E; 2025-12-21; Europe/Zurich | A complete, constant horizon of 10° at every azimuth. | One sun period, 09:32:52–15:20:40. A period is when the upper edge (apparent elevation + 0.266°) is above 10°. | ±20 s | Scan at 1 s steps: suncalc 09:32:52–15:20:40; astral 09:32:53–15:20:36 (verified: two implementations, within 4 s) |
| REF-22 | Europe/Zurich; 2025-03-30, 2025-10-26, 2025-12-21 | The day window, from local midnight to the next local midnight (DOM-17). | 23 h, 25 h and 24 h. With 5-min steps that is 276, 300 and 288 steps; with 10-min steps, 138, 150 and 144 steps. | exact | analytic |

### B.4 Elevation encoding and interpolation (analytic, no DEM)

Decoding and interpolation as DOM-8 and ELEV-5 define them.

| ID | Input | Expected | Tolerance |
| --- | --- | --- | --- |
| REF-25 | RGB #800000; #823800; #7FFF80 | 0.0 m; 568.0 m; −0.5 m | exact |
| REF-26 | A synthetic 2 × 2 px tile at zoom 0. Heights, row by row from the top left: 0, 10, 20, 30 m. Pixel centres are at longitude −90° and +90° and latitude ±66.51°. | At 0° N, 90° W: 10.0 m. At 0° N, 45° W: 12.5 m. At 0° N, 0° E: 15.0 m. | ±0.01 m |
| REF-27 | Tiles needed at zoom 12, by point | 46.6863° N, 7.8632° E: only 12/2137/1445; 46.6863° N, 7.91016° E (0.02 px east of a tile border): 12/2137/1445 and 12/2138/1445; 46.55886° N, 7.91016° E: 12/2137/1447, 12/2138/1447, 12/2137/1448 and 12/2138/1448; 85.1° N or 85.1° S, at any longitude: no tile, so the elevation is unknown; 46.6863° N, 180.0° E: 12/4095/1445 and 12/0/1445; 46.6863° N, 179.9999° E (0.58 px west of the antimeridian): only 12/4095/1445. | exact |

### B.5 Elevation at a point

The expected value is swissALTI3D 2 m, interpolated bilinearly (verified: swisstopo swissALTI3D); the value under test is the Mapterhorn zoom-12 value, bilinear (ELEV-5). Tolerance by the slope of the terrain at the point, measured on swissALTI3D 2 m: below 10° ±1 m; 10° to 30° ±2 m; 30° to 45° ±3 m; 45° and more ±10 m. Summits: from 10 m below to 1 m above the reference.

| ID | Point | Lat, lon | Expected | Tolerance | Zoom-12 tile | Mapterhorn z12 (pinned) | DEM |
| --- | --- | --- | --- | --- | --- | --- | --- |
| REF-28 | Interlaken (Höhematte), flat | 46.6863, 7.8632 | 568.0 m | ±1 m | 12/2137/1445 | 568.00 m | T-ELE |
| REF-29 | Kleine Scheidegg, pass | 46.5853, 7.9610 | 2061.3 m | ±1 m | 12/2138/1447 | 2061.31 m | T-ELE |
| REF-30 | Lauterbrunnen valley, where four tiles meet | 46.55886, 7.91016 | 1132.1 m (1132.08) | ±1 m | 12/2137–2138/1447–1448 | 1132.35 m | T-ELE |
| REF-31 | Jungfrau summit | 46.53679, 7.96258 | 4157.8 m | 4147.8 to 4158.8 m | 12/2138/1448 | 4151.53 m | T-ELE |
| REF-32 | Eiger summit | 46.57755, 8.00522 | 3966.9 m | 3956.9 to 3967.9 m | 12/2139/1447 | 3962.13 m (−4.8 m) | T-ELE |
| REF-33 | Finsteraarhorn summit | 46.53729, 8.12618 | 4273.3 m | 4263.3 to 4274.3 m | 12/2140/1448 | 4267.21 m (−6.1 m) | T-ELE |
| REF-34 | Sample point, slope 0° | 46.69407, 7.93112 | 563.7 m | ±1 m | 12/2138/1445 | 564.00 m | T-ELE |
| REF-35 | Lauterbrunnen | 46.5935, 7.9091 | 785.7 m | ±1 m (slope not measured; gentle assumed) | 12/2137/1447 | 785.45 m | T-ELE |
| REF-36 | Grindelwald | 46.6242, 8.0414 | 1048.6 m | ±1 m (slope not measured; gentle assumed) | 12/2139/1446 | 1048.71 m | T-ELE |
| REF-37 | Mürren | 46.5590, 7.8920 | 1634.4 m | ±1 m (slope not measured; gentle assumed) | 12/2137/1447 | 1634.01 m | T-ELE |
| REF-38 | Sample point, slope 12° | 46.71508, 8.00823 | 1553.5 m | ±2 m (slope 12°) | 12/2139/1445 | 1553.07 m | T-ELE |
| REF-39 | Sample point, slope 26° | 46.67394, 7.95201 | 2177.4 m | ±2 m (slope 26°) | 12/2138/1446 | 2177.12 m | T-ELE |
| REF-40 | Sample point, slope 41° | 46.69889, 7.82902 | 957.0 m | ±3 m (slope 41°) | 12/2137/1445 | 956.46 m | T-ELE |
| REF-41 | Sample point, slope 72° | 46.63510, 7.80360 | 1699.5 m | ±10 m (slope 72°) | 12/2136/1446 | 1691.70 m | T-ELE |

**REF-42 Pinned pixels.** The 16 samples below are the four nearest samples of REF-28 to REF-31; with them alone a test can check decoding, sample indexing and bilinear interpolation without whole tiles. Column and row count 0–511 from the top left of the tile; a sample's centre lies at the world pixel position (512 × x + column + 0.5, 512 × y + row + 0.5), out of 512 × 2¹² px. Oracle: analytic, from the pinned values; the expected result is the bilinear interpolation of the four samples (±0.01 m), at the fractions east and south given (±0.001).

| Point | Tile x / y (zoom 12) | Column, row | RGB | Height (m) | Bilinear result (fraction east, south) |
| --- | --- | --- | --- | --- | --- |
| Interlaken | 2137 / 1445 | 237, 454 · 238, 454 · 237, 455 · 238, 455 | #823800 (all four) | 568.0 (all four) | 568.00 m (0.960, 0.560) |
| Kleine Scheidegg | 2138 / 1447 | 295, 287 · 296, 287 · 295, 288 · 296, 288 | #880D80 · #880D00 · #880D80 · #880D80 | 2061.5 · 2061.0 · 2061.5 · 2061.5 | 2061.31 m (0.686, 0.448) |
| Tile corner | 2137/1447 · 2138/1447 · 2137/1448 · 2138/1448 | 511, 511 · 0, 511 · 511, 0 · 0, 0 | #846400 · #846E00 · #846A80 · #847400 | 1124.0 · 1134.0 · 1130.5 · 1140.0 | 1132.35 m (0.522, 0.503) |
| Jungfrau | 2138 / 1448 | 304, 186 · 305, 186 · 304, 187 · 305, 187 | #902E00 · #903680 · #903600 · #903A80 | 4142.0 · 4150.5 · 4150.0 · 4154.5 | 4151.53 m (0.890, 0.442) |

### B.6 Horizon, sunshine and overlay on synthetic terrain (analytic)

Definitions as HOR-2, HOR-3 and HOR-7 give them. The terrain is synthetic and replaces only the source of ground heights: at every DEM zoom, the ground height at a position P is the one defined here instead of the bilinear interpolation of tiles (DOM-8), and no tile is read. Everything else is computed as the rules say, including the height bound H of DOM-25 at each observer's position. The terrain is defined around an anchor: the observer, or the map centre of an overlay, at Interlaken, 46.6863° N, 7.8632° E, unless the row names another position. With d the great-circle distance and θ the initial bearing from the anchor to P (DOM-3), and n the distance of P north of the anchor, (latitude of P − latitude of the anchor) × 111 194.93 m per degree (DOM-3):

- where d < 5 m, the ground is the anchor's ground, 500 m unless the row gives another height; the eye h\_eye is 1.7 m above it (HOR-2);
- a sector, such as "5.0–5.1 km, 170°–190°", holds the positions with d from its first distance, included, to its second, excluded, and θ from its first bearing clockwise to its second, both included. Its height is absolute, a height above the anchor's eye, or an elevation angle α, which stands for the height h\_eye + d × tan α + d² × (1 − k) / (2R) at which terrain at distance d appears at α from the anchor's eye (HOR-3). In a sector of missing heights, a position has no height: it behaves as a position in an unavailable tile (DOM-10, HOR-6);
- a band holds the positions with n from its first value, included, to its second, excluded, at every longitude;
- the plain holds every other position, at the anchor's ground height unless the row gives another.

Where several apply, missing heights come first, then the anchor's ground, then the row's first sector that holds P, then a band, then the plain. Every sector and band is at least 100 m deep, more than half a pixel of the zoom used at its distance, so the values do not depend on where the samples fall. A synthetic sun is an azimuth and an upper edge (DOM-22) given directly, instead of the sun position at an instant (SUN-1, DOM-21); in an overlay it is the sun of SHADE-2's reference point, used for every cell. An overlay is that of a 400 × 850 pt map view at map zoom 12, `Normal`, centred on the anchor; "the cell" is the one that contains the map centre. A horizon is checked at the azimuths the row names, where the sun reaches the expected angle on some day of the year (HOR-5).

| ID | Input | Expected | Tolerance |
| --- | --- | --- | --- |
| REF-43 | Observer at 60.0° N, 7.8632° E. The only terrain above the eye is a ridge 1000 m higher than the eye, 5 km away at azimuth 180°: a sector at 5.0–5.1 km, 170°–190°. Azimuth 180°. | Horizon at 180°: 11.29°. A flat earth would give 11.31°. | ±0.05° |
| REF-44 | The only terrain above the eye is a peak 4000 m higher than the eye, 100 km away at azimuth 90°: a sector at 100.0–100.1 km, 80°–100°. Azimuth 90°. | Horizon at 90°: 1.90°, not the 2.29° of a flat earth. | ±0.05° |
| REF-45 | Flat terrain to 150 km at the height of the eye's ground (the plain only); eye 1.7 m above it. Azimuths 90° and 270°. | Horizon −0.039° at every azimuth where the sun reaches −0.04° (HOR-5), such as 90° and 270° (the highest sample is about 5.0 km away). | ±0.01° |
| REF-46 | Ground at 100 m. | Eye at 101.7 m. | exact |
| REF-47 | A near ridge at 30° at azimuth 180°: a sector at 1.0–1.1 km, 170°–190°, at the elevation angle 30°. The tile 40 km away in that direction is unavailable: missing heights at 40.0–66.8 km, 170°–190°. Azimuth 180°. | Complete horizon, 30°. | ±0.05° |
| REF-48 | Eye at 500 m (ground 498.3 m). The horizon at 90° within 10 km is 2°: a sector at 5–10 km, 80°–100°, at the elevation angle 2°. The tile 20 km away is unavailable: missing heights at 20–25 km, 80°–100°. Azimuth 90°. | Incomplete horizon: lower bound 2°, upper bound 12.09°. | ±0.05° |
| REF-49 | As REF-48, plus terrain 30 km away at 6°: a sector at 30.0–30.1 km, 80°–100°, at the elevation angle 6°. | Incomplete horizon: lower bound 6°, upper bound 12.09°. | ±0.05° |
| REF-50 | As REF-48, with the sun's upper edge at 20°, or at 5°, at azimuth 90°. The point, and the cell of the overlay. | Sun, or unknown. An overlay cell in the same situation is sun, or unknown. | exact state |
| REF-51 | Eye at 2500 m (ground 2498.3 m), otherwise as REF-48, the 2° seen from this eye; sun's upper edge at 8°, at azimuth 90°. The horizon at 90°, and the point. | Upper bound 6.51°, so the state is sun. | ±0.05° |
| REF-52 | Height bound at a point. | 46.7° N, 7.9° E: 4810 m. 59.9° N, 8.6° E: 4810 m. 27.9° N, 86.9° E: 8849 m. 43.35° N, 42.44° E: 8849 m. | exact |
| REF-53 | Map centre at 60.0° N, 7.8632° E. A plain at 500 m with an east–west ridge whose crest is 1000 m above the plain: a band at n from −100 m to 0 m, at 1500 m, whose north edge, the crest, is the map centre's parallel. Sun's upper edge 20° at azimuth 180°. The overlay. | Shade on the plain up to 2741 m north of the crest; sun beyond that. | ±1 cell |
| REF-54 | The only terrain above a cell's eye is a peak 4000 m higher, 100 km away towards the sun: the sector of REF-44, with the sun at azimuth 90°. The cell of the overlay. | Shade with the upper edge at 1.80°, sun at 2.00° (horizon 1.90°). | exact state |
| REF-55 | A flat plain (the plain only); the sun at azimuth 180°. Every cell of the overlay. | Every cell is sun with the upper edge at 30°, and shade at −10°. | exact state |
| REF-56 | The lowest possible horizon: eye at most 4812 m, ground at least 1000 m below sea level, out to 150 km. Here the anchor's ground is 4810.3 m (eye 4812 m) and the plain lies at −1000 m. Azimuth 90°. | −2.80°, at 150 km. Every horizon of an eye at most 4812 m therefore lies above −2.9°. Where H is 4810 m (DOM-25), no eye is higher, so an upper edge below −3.5° is shade wherever the ground is known (SHADE-5). | ±0.01° |
| REF-57 | Map at zoom 12 (the world is 512 × 2¹² pt wide), centre Lauterbrunnen, 46.5935° N, 7.9091° E; visible area 400 × 850 pt. | 5.25 km (5.2466) wide (13.1 m per pt). | ±1 % |
| REF-83 | An eye high above low ground: the anchor's ground at 500 m (eye 501.7 m) and the plain at 0 m. The tiles beyond 3 km to the north-west are unavailable: missing heights at 3–151 km, 300°–320°. The sun's upper edge at −3.3°, or at −12°, at azimuth 310°, where the sun's upper edge lies between −58.8° and −3.08° in the year (−3.3° on 2025-06-13 at 21:43 UTC+2). The point. | Unknown, or shade. The horizon at 310° is incomplete: lower bound −9.51° (the plain 3 km away), upper bound 55.1°. | exact state |

### B.7 Sunshine on real terrain

| ID | Location | Date, time, zone | Input | Expected | Tolerance | Oracle | DEM |
| --- | --- | --- | --- | --- | --- | --- | --- |
| REF-58 | Interlaken, 46.6863° N, 7.8632° E | 2025-12-21 15:00 UTC+1 | Point state, and the overlay cell at the map centre of a 400 × 850 pt map view at map zoom 12, `Normal`, centred on the point (the view of T-INT-O) | Shade: the sun is behind a peak. | exact state | consistent with REF-60, which has no sun from 14:51 to 15:11 | T-INT; overlay T-INT-O |
| REF-59 | Interlaken | 2025-12-21 12:00 UTC+1 | Point state, and the overlay cell at the map centre, in the view of REF-58 | Sun. | exact state | consistent with REF-60 | T-INT; overlay T-INT-O |
| REF-60 | Interlaken | 2025-12-21, Europe/Zurich | Sun periods of the day | Two periods: 10:09–14:51 and 15:11–15:52. | ±5 min per boundary; a period or a gap of shade shorter than 5 min in either result may be absent from the other (PSUN-8) | Reference computation (PSUN-8) with this specification's sun model (B.1), on the reference data of 2026-12-08 listed in `spec/testdata/reference-tiles.csv` | T-INT |
| REF-61 | Lauterbrunnen, 46.5935° N, 7.9091° E | 2025-12-21, Europe/Zurich | Sun periods | One period, 11:46–13:13. | ±5 min, with the same sliver rule | as REF-60 | T-LAU |
| REF-62 | Interlaken | 2025-06-21, Europe/Zurich | Sun periods | One period, 06:04–20:09 UTC+2. | ±5 min, with the same sliver rule | as REF-60 | T-INT |
| REF-63 | Viganella church, 46.0519° N, 8.1939° E | 2025-12-21, Europe/Rome | Sun periods | None that day. | exact | (verified: documented sunless season 11 Nov – 2 Feb, Wikipedia and Life in Italy; reference computation 8 Nov – 2 Feb) | T-VIG |
| REF-64 | Interlaken, overlay | 2025-12-21 02:00 UTC+1 | Overlay of the view of REF-58 at map zooms 12 and 17 | Every cell with known ground is shade. No elevation tile is read other than those that SHADE-5 allows. | exact | analytic (REF-56) | the zoom-14 tiles of T-INT-O |
| REF-65 | Lauterbrunnen, map centre, zoom 12, 400 × 850 pt | 2025-12-21 15:00 UTC+1 | `Sun & shade`, `Normal` | At least 99.5 % of the cells have the state that point sunshine gives at their sample points. Every cell is checked; for each, a runner MAY trace only the two grid azimuths around the sun's azimuth that DOM-25 uses. | ≥ 99.5 % | internal consistency (no external oracle) | T-LAU-O |

### B.8 Sunless seasons

The reference computation's sunless season of each place in the winter of 2025/26, compared with the documented season; all five documented seasons are (verified: documented sunless seasons). Use the coordinates exactly as given: 100 m away, a season shifts by weeks.

| ID | Place | Computed | Documented | Source | Test date inside the season, zone: no sun period (exact, as REF-63) | DEM |
| --- | --- | --- | --- | --- | --- | --- |
| REF-67 | Viganella church, 46.0519° N, 8.1939° E | 8 Nov – 2 Feb (87 d) | 11 Nov – 2 Feb (83 d); Candlemas marks the sun's return | Wikipedia; Life in Italy | 2025-12-21, Europe/Rome (same as REF-63) | T-VIG |
| REF-68 | Bristen hamlet, 46.7694° N, 8.6918° E | 30 Oct – 11 Feb (105 d) | village centre: 30 Oct – 13 Feb | SRF, computed by solartopo.com | 2025-12-21, Europe/Zurich | T-BRI |
| REF-69 | Vicosoprano village, 46.3507° N, 9.6216° E | 18 Nov – 23 Jan (67 d) | mid-November – end of January | SRF | 2025-12-21, Europe/Zurich | T-VIC |
| REF-70 | Rattenberg centre, 47.4399° N, 11.8941° E | 28 Nov – 13 Jan (47 d) | "November to February", in parts of the town | ORF | 2025-12-21, Europe/Vienna | T-RAT |
| REF-71 | Rjukan town, 59.8787° N, 8.5942° E | 29 Sep – 13 Mar (166 d) | late September – mid-March | Wikipedia | 2025-12-21, Europe/Oslo | T-RJU |

| ID | Place | Date, zone | Expected | Tolerance | Oracle | DEM |
| --- | --- | --- | --- | --- | --- | --- |
| REF-81 | Viganella church, 46.0519° N, 8.1939° E | 2025-10-15, Europe/Rome | At least one sun period (24 days before the computed start of the season, 27 days before the documented start). | exact: at least one period | (verified: documented sunless season, the date lies outside it) | T-VIG |
| REF-82 | Viganella church | 2026-02-23, Europe/Rome | At least one sun period (21 days after the end of the season). | exact: at least one period | (verified: documented sunless season, the date lies outside it) | T-VIG |

### B.9 Plausibility horizons (informative)

`spec/testdata/SETS.md` gives reference-computation horizons, every 10° of azimuth, for observers at the centres of the point sets T-INT, T-LAU, T-GRI, T-MUE and T-KS of B.11, computed from Mapterhorn zoom 13 with rays to 40 km. A smoke test, not a gate and not an exact oracle: it becomes no case (TEST-4), and the generation report lists its results (9.5). The app's horizon at each azimuth of that table passes when:

- the reference value is 3° or more: the app's value is within ±1.0° of it;
- the reference value is below 3°: the app's value is at most 1.0° under it (any higher value passes, as terrain beyond 40 km can raise low values).

### B.10 Coordinates

| ID | Input | Expected | Tolerance | Oracle |
| --- | --- | --- | --- | --- |
| REF-72 | 46°02′38.87″ N, 8°43′49.79″ E to LV95 | E 2 699 999.76, N 1 099 999.97. swisstopo's reference point is 2 700 000 / 1 100 000. | ±0.01 m; ±1 m to the reference point | (verified: swisstopo, approximate formulas for WGS84 ↔ LV95, December 2016, worked example) |
| REF-73 | 46.6863° N, 7.8632° E to LV95 | E 2 632 479.47, N 1 170 652.02; shown as `2'632'479, 1'170'652` | ±0.01 m | analytic (the same formulas by hand) |
| REF-74 | LV95 2 700 000 / 1 100 000 to WGS84 | 46.04413° N, 8.73050° E (46.044127, 8.730499); 0.42 m and 0.16 m from swisstopo's reference | ±0.00002° | (verified: swisstopo) |
| REF-75 | LV95 2 632 479 / 1 170 652 to WGS84 | 46.6863° N, 7.8632° E (46.686295, 7.863194; within 0.6 m) | ±0.00002° | analytic |
| REF-76 | LV95 area of use | Defined at 45.81° N or 47.81° N (at 8.0° E), and at 5.95° E or 10.50° E (at 46.8° N). Undefined at 45.8099° N or 47.8101° N (at 8.0° E), at 5.9499° E or 10.5001° E (at 46.8° N), and at 47.4211° N, 10.9853° E. | exact | analytic (area of use 45.81–47.81° N, 5.95–10.50° E) |
| REF-77 | 46.6863° N, 7.8632° E to degrees, minutes and seconds | `46°41′10.7″ N, 7°51′47.5″ E` | exact text | analytic |
| REF-78 | Search text `46°41′10.7″ N, 7°51′47.5″ E`, or `46°41'10.7" N 7°51'47.5" E` | 46.686306° N, 7.863194° E | ±0.00001° | analytic |
| REF-79 | Search text `2'700'000, 1'100'000`; `1170652 2632479` (northing first); `2’632’479 1’170’652` | LV95 2 700 000 / 1 100 000 gives 46.04413° N, 8.73050° E. The other two give LV95 2 632 479 / 1 170 652, which is 46.6863° N, 7.8632° E. | ±0.00002° | analytic |
| REF-80 | Great-circle distance on a sphere of radius 6,371 km, from Interlaken (46.6863° N, 7.8632° E) to the Eiger (46.57763° N, 8.00547° E), and to Eigerstrasse (46.68377° N, 7.84393° E) | 16 249 m, and 1497 m | ±1 m | analytic (haversine) |

### B.11 DEM tile sets to pin

A set holds the tiles that a correct implementation may read for the cases that name it:

- **Point (horizon and sun periods):** every tile within these distances of the point, as a box of tile ranges per zoom, each distance extended by 2 px of that zoom: zoom 14 within 1.5 km; zoom 13 within 1.5 km (needed only where a zoom-14 tile answers 404); zoom 12 within 6 km; zoom 11 within 25 km; zoom 10 within 150 km.
- **Overlay area:** the bounds of the visible area at zoom 12 and 400 × 850 pt, extended by the same distances. No zoom 13 is listed.
- **Elevation points (B.5):** zoom 12 only.

The box of a distance D at a zoom: with D′ = D + 2 px of that zoom at the point's latitude (ELEV-3), it reaches D′ / R north and south of the point in latitude and D′ / (R × cos φ′) east and west of it in longitude, both in radians, with φ′ the latitude of its poleward edge. The set holds every tile that the box touches. An overlay area's box extends the area's bounds in the same way, with the pixel taken at the area's centre.

The whole box is pinned, so that the tests do not depend on where an implementation stops tracing a ray (HOR-5). The publisher's answer is recorded for every tile of a set, including 404 (no data, e.g. sea); a test MUST answer a recorded 404 with 404.

| Set | Kind | Centre or area | Used by |
| --- | --- | --- | --- |
| T-ELE | elevation points | the points of B.5 | REF-28 to REF-41 |
| T-INT | point | Interlaken 46.6863, 7.8632 | REF-58 to REF-60, REF-62; B.9 |
| T-LAU | point | Lauterbrunnen 46.5935, 7.9091 | REF-61; B.9 |
| T-GRI | point | Grindelwald 46.6242, 8.0414 | B.9 |
| T-MUE | point | Mürren 46.5590, 7.8920 | B.9 |
| T-KS | point | Kleine Scheidegg 46.5853, 7.9610 | B.9 |
| T-VIG | point | Viganella church 46.0519, 8.1939 | REF-63, REF-67, REF-81, REF-82 |
| T-BRI | point | Bristen 46.7694, 8.6918 | REF-68 |
| T-VIC | point | Vicosoprano 46.3507, 9.6216 | REF-69 |
| T-RAT | point | Rattenberg 47.4399, 11.8941 | REF-70 |
| T-RJU | point | Rjukan 59.8787, 8.5942 | REF-71 |
| T-INT-O | overlay area | Interlaken: 46.6362–46.7363° N, 7.8289–7.8975° E | REF-58, REF-59, REF-64 |
| T-LAU-O | overlay area | Lauterbrunnen: 46.5433–46.6436° N, 7.8748–7.9434° E | REF-65 |

The point and overlay sets also serve the tile counts of PERF-18. `spec/testdata/SETS.md` gives each set's tile ranges, counts and sizes, and the unions of sets.

Each tile that answered 200 lies in `spec/testdata/mapterhorn/<z>/<x>/<y>.webp`, unchanged as served. `spec/testdata/manifest.csv` has one row per tile of the union, with the columns `z`, `x`, `y`, `status` (200, or 404 with no file), `bytes` and `sha256` (of the file, empty for a 404) and `sets` (the sets that hold the tile, separated by spaces). A tile with no row lies outside every set. A test that asks for a tile outside the sets that its case names in `dem` MUST fail.

## Appendix C: Implementation notes (informative)

Not binding (0.1): what worked, what it cost and what failed, and a recommended way of working (C.8). "The phone" is the product owner's mid-range Android phone running the first implementation in 2026, with a 411 × 891 pt map, `Normal` and online unless stated.

### Failure modes of the first implementation

| Mistake | Effect |
| --- | --- |
| Missing elevation treated as flat ground or 0 m | The sun appeared visible where nothing was known (ELEV-6, HOR-6, SHADE-4). |
| Horizon rays with only 9 samples (100 m to 50 km) | A 30 km gap at the far end (HOR-4). |
| First and last sunshine interpolated linearly across up to about 100° of azimuth | Wrong times (HOR-1, PSUN-6). |
| Times in the device's zone without saying so, with sunrise searched from a 12:00 UTC anchor | Events of the wrong day near midnight and on other continents (DOM-15, PSUN-6). |
| Its own NOAA port searched events by minute-resolution bisection | A systematic 5–6 min offset, sunrise late and sunset early; ±2 min needs analytic computation or fine root finding. |
| Overlays capped at 500 points without telling the user | About 13 % of the view at zoom 12 (SHADE-7). |
| Region downloads that stored map tiles only | No elevation offline. |
| Deleting one region | Deleted the tiles of all regions. |
| Five floating pieces at the top right (chip, progress bar, segmented control, legend, notice) with different widths and edges | A wrapped `Sun & shade` label, a control running off a 360 pt screen, a washed-out legend (avoided by UI-12, UI-14, UI-17). |

### Tooling and review

Practices of the Weyerguet project, which was generated the same way:

- **Spec tooling.** OpenSpec, the latest stable version at the time of the generation, pinned exactly; one generator of feature files, shared by the three platforms.
- **Tests.** Property-based tests for the calculations. Mutation testing of the calculations late in a generation and in the background, so that no point of 9.6 waits for it, with the surviving mutants in the generation report; in CI only outside the checks of a pull request.
- **Step definitions** written by the test author against the test ids (0.2) and the case runner, not by the agent that implements the feature they test.
- **Code checks.** Each platform's usual linter and formatter with zero findings, and no suppression without a written reason. Toolchains pinned; dependency updates with a waiting period.

### C.1 Notes on 3.1–3.3: map, time, sun position

**Map**

- Switch off the map component's own logo and attribution control (UI-25). A plain Fog background layer under the raster layer leaves a failed tile blank, with no substitute imagery, for free. On reconnect the map component retried failed tiles on its own (checked on the device).
- Zoom convention: a map library whose zoom counts 256-pt tiles shows zoom z where this specification's 512-pt convention says z − 1. Configure it (e.g. a 512 tile size with a zoom offset of −1) so that every zoom value keeps its meaning (DOM-5). A 256 px raster source at map zoom z then loads tile zoom round(z + 1), in general round(z + log2(512 / tile size)).
- Tap to centre: the map component reports a single tap only when it is not part of a double tap, so double-tap zoom keeps working.
- Each camera move did only constant work on the UI thread (a state update and string formatting), well under 1 ms.
- Coordinates: a device locale with decimal commas broke naive formatting. DMS computed in whole tenths of an arcsecond in integer arithmetic carries 59.96″ exactly. Mixing the WGS84 equatorial radius into DOM-3's computations changes widths by about 0.1 %.
- LV95: swisstopo's approximate formulas meet the reference to better than 1 m. A round trip of whole metres moves a point by up to about 0.6 m (Interlaken's northing by −0.57 m, hence SRCH-25), so tests compare within 1 m (or 0.00002°), never exactly. After choosing a typed LV95 entry, the map's own LV95 label may differ from it by 1 m.
- Camera at rest (DOM-12): draft 0.7 counted the camera at rest after 300 ms without movement; the map component's event that the camera has stopped after gestures, flings and animations serves as well, where it does not also wait for tiles to load.

**Time selection**

- A continuous slider over the day was rejected: 288 positions of 5 minutes on about 330 pt (about 1 pt per step) were unusable, and the track showed nothing. The tape at 70 pt per hour gives about 5.8 pt per step. A progress bar in the status card sat far from the time it described; the strip shows the progress where the user looks (TIME-17).
- Tape that worked: one canvas drawing only the visible span around an animated value, the minutes under the needle. Fling: the exponential-decay target of the release velocity (with the default friction the travel is velocity / 4.2), snapped and clamped, then animated there with a spring; the steps passed on the way are reported too. A scrolling list with item snapping was rejected: it cannot hold exact (off-step) times and reports steps less smoothly.
- Date pickers that work in milliseconds of UTC midnight shift the picked date by one day in zones west or far east of UTC if converted with the device zone; convert explicitly (2025-12-21 = 1 766 275 200 000 ms). Common date-time libraries resolve a repeated time to the earlier offset, and move a time in the gap forward by the gap, by default.
- Strip, measured on a desktop JVM: built from a horizon (288 sun positions and states) within 20 ms; updated after each computed step of a day within 5 ms.

**Sun position**

- An established astronomy library computed the position and both event sets in 0.06–0.3 ms per recomputation on a desktop JVM; no caching was needed. Inputs were conflated so that a fast pan never queued work.
- Bound event searches to the local day window: unbounded, the library searched up to a year ahead, and for Longyearbyen on 2025-12-21 it returned a "sunrise" on 2026-02-15.
- Refraction gap (PSUN-5): at Interlaken on 2025-12-21 the apparent elevation equals the geometric one up to 08:14 and then jumps by 0.467° by 08:17. Above 0° it matches Sæmundsson (0.467° against 0.466° at +0.12°); the refraction missing at 0°, −0.5° and −1° is 0.483°, 0.561° and 0.647°. Real refraction varies by about ±0.2° (±1.5 min) with the weather. Some sun libraries apply refraction below 0° (−0.267° instead of −0.725° at REF-4), and others return an already refracted altitude: do not add a second correction.
- The sun line is drawn in screen space: end = centre + L · (sin az, −cos az), y downwards; e.g. azimuth 46.9° and L = 100 → (73.02, −68.33).
- No real place has polar day or night on a clock-change day (checked for Svalbard, Tromsø, McMurdo, Troll and Qaanaaq in 2025–2026), so SUN-5's 23 h and 25 h cases are covered by the rule only.

### C.2 Notes on 3.4–3.6: elevation, horizon, sunshine at a point

**Elevation data**

- Mapterhorn zoom 12 against swissALTI3D 2 m, over 300 random points around Interlaken: RMSE 1.8 m, bias 0.0 m, p95 2.9 m, maximum 14.8 m (zoom 13: RMSE 0.9 m; zoom 14: 0.4 m). By slope (< 10°, 10–30°, 30–45°, ≥ 45°): RMSE 0.3, 0.7, 1.8 and 3.8 m; absolute error p95 0.5, 1.3, 2.2 and 8.5 m. Swiss summits read low by 0.5–7.3 m: Mönch 4106.5 m −7.3 m, Schilthorn 2968.1 m −3.3 m, Niesen 2361.9 m −2.8 m, Wetterhorn 3689.8 m −4.2 m, Schreckhorn 4077.2 m −3.9 m. swissALTI3D agrees with the published summit heights within 1 m: Jungfrau 4157.8 vs 4158 m, Eiger 3966.9 vs 3967 m, Finsteraarhorn 4273.3 vs 4274 m, Niesen 2361.9 vs 2362 m. Inside Switzerland Mapterhorn is derived from swissALTI3D, so this measures its tiling and resampling, not independent accuracy.
- Outside Switzerland, published summit heights against Mapterhorn's maximum within ±400 m, at zoom 13 / zoom 12 (indicative only, not usable as oracles): Grossglockner 3798 m −3.4 / −9.2 m, Wildspitze 3768 m −3.7 / −7.2 m, Hoher Dachstein 2995 m −2.3 / −8.2 m, Zugspitze 2962 m −4.1 / −7.9 m, Watzmann 2713 m −5.9 / −7.8 m, Triglav 2864 m −2.2 / −3.9 m, Ortler 3905 m −11.6 / −14.8 m, Marmolada 3343 m −1.5 / −3.2 m, Gran Paradiso 4061 m −6.3 / −8.4 m, Barre des Écrins 4102 m −4.7 / −9.5 m, Mont Blanc 4806 m +0.3 / −1.0 m.
- Rejected sources, against swissALTI3D 2 m: AWS Terrarium, RMSE 19.2 m (Jungfrau −172 m, unmaintained since 2018), horizon errors up to 1.35° RMSE and 6.68° maximum, i.e. 7.8–39 min; AWS Skadi, RMSE 26.6 m, errors up to 347 m; Copernicus GLO-30, a surface model with trees, RMSE 17.1 m with a +6.6 m bias (Finsteraarhorn −287 m). They cut summits by 30–290 m, which shifts first and last sunshine by up to 39 min.
- Heights belong to pixel centres: centre registration gives RMSE 1.8 m, corner registration 5.8 m at zoom 12. An off-by-half-a-pixel error is the typical bug.
- Mapterhorn answers 500 for an invalid tile coordinate. After a rebuild, values at a point can shift by decimetres. It publishes no usage policy for its tile endpoint; ask the maintainers before a public release (the answer could change pacing or the endpoint, not the behaviour).
- Mapterhorn's PMTiles archives (planet zooms 0–12, regional zooms 13–18) are byte-identical to its tile endpoint; an alternative transport, not used. For a 100 km × 100 km area: 64 zoom-11 tiles (about 8 MiB), 225 zoom-12 tiles (about 31 MiB), 900 zoom-13 tiles (about 126 MiB).
- Decoding: a platform image decoder was bit-exact for these lossless WebP files (no alpha, no colour profile), checked on a device against the oracles; an inexact decode shows as errors of metres (G channel) to hundreds of metres (R channel), which the oracle points catch. In a browser, read pixels with colour-space conversion off. A test that needs only an oracle point's pixels can use REF-42 and mark every other pixel absent, so that reading a wrong pixel fails visibly.
- In memory: 16 bits per height in 0.25 m steps from −1000 m (to 15,383.5 m, error ≤ 0.125 m), 512 KiB per tile. One cache of 64 decoded tiles (about 32 MiB, least recently used out), shared by altitude, horizon and overlays, was enough at the reference setup; 8 tiles suffice for altitudes alone, but a horizon reads 18–53. A tile being loaded was loaded once for all concurrent users; unavailable tiles were not remembered.
- Missing finer zooms: the parent's quadrant was sampled bilinearly at the child's pixel centres (child centre in parent pixels = offset + (i + 0.5) / 2 − 0.5, the outermost quarter pixel clamped to the edge value) and stored under the child's key, so a fallback costs one parent fetch.
- A DEM tile at 46.7° N is 26.8 km wide at zoom 10, 13.4 km at zoom 11, 6.7 km at zoom 12, 3.35 km at zoom 13 and 1.68 km at zoom 14.

**Terrain horizon**

- Rays: exact positions every 32 samples, interpolated linearly in between (deviation far below 0.001 px), save the trigonometry per sample. Sub-bands at 0.375, 0.75, 1.5, 3, 6, 12.5, 25, 50 and 100 km let early termination save whole tiles; each band asks only for the tiles of its still-active rays and loads them concurrently.
- Exact early termination: a ray stops once no terrain up to the height bound at any further distance could rise above its running maximum; the result is identical. At Interlaken it cut the reads from 141 to 44 tiles (19.9 to 6.1 MB) and from 9.3 M to 3.5 M samples; with the distance-dependent zooms a new location needs 3–7 MB instead of 20–27 MB.
- The distance-dependent zooms follow from error ∝ Δh / d: halving the resolution at each doubling of distance keeps the tiles per distance ring roughly constant. Against the reference of PSUN-8 at 10 places (12 dates each): at most 0.5 min at 7 places, at most 1.7 min everywhere. Uniform zoom 12 is cheaper but erred up to 8.3 min at the foot of cliffs (Bristen), 4 min at Lauterbrunnen and 6 min at Rattenberg, where the terrain 40 km away matters. The reference itself converged within 1 min except at Bristen, where adding zoom 15 within 1 km moved boundaries by 5.5 min (horizon 1.32° off).
- Cost per place: 18–53 tiles (2.8–7.1 MB), 2.1–3.8 M samples, counting every tile a horizon reads (PERF-18); a count depends on where the rays stop (HOR-5): Interlaken 44 tiles (6.1 MB), Lauterbrunnen 18 (2.8 MB), Grindelwald 27 (4.1 MB), Mürren 21 (3.3 MB), Kleine Scheidegg 44 (6.9 MB), Viganella 24 (3.6 MB), Bristen 19 (3.1 MB), Vicosoprano 30 (4.9 MB), Rattenberg 53 (7.1 MB; web generation 1 read 50) and Rjukan 42 (4.5 MB). Desktop JVM: about 250 ms per horizon in a valley, about 0.8 s on a flat plain, where nothing stops early. Phone, Lauterbrunnen, mixed tile sources: 1.1–2.0 s per horizon, about 0.6 s of it reading tiles (one run: 1961 ms, of which 632 ms loading 80 tile requests, 43 from memory, 33 from storage, 4 from the network); sun periods of a date 146 ms. A prior estimate of 20–50 M samples/s (50–200 ms) was never measured on a phone.
- The last 4 complete profiles were kept by location rounded to 1e-5° (about 1 m); incomplete profiles were not kept, so a later visit retried.
- Sun periods: a boundary midway between the last sample of one state and the first of the other met PSUN-6; bisection between samples would too.
- Sun speed: at 46.7° N the sun climbs at most 0.172°/min (0.14–0.17°/min near the horizon at Interlaken, hence PSUN-5's 3–5 min). A horizon error of Δ° shifts first or last sunshine by at least Δ / 0.172 min (0.12° → 0.7 min, 1.0° → 5.8 min), so near-field resolution matters most; far terrain is forgiving.
- At 46–60° N the sun stays within azimuths 30°–330° while above the horizon.
- Interpolating the upper bound like the angle between bins could call sun where one neighbouring bin cannot exclude shade; hence the larger of the two (DOM-25).
- Open sea answers 404 at zoom 12 and coarser (ELEV-4); this stands for the Alps, most of which lie more than 150 km from the sea.
- While the eye is below the height bound H, the maximum in HOR-7's upper bound lies at d = d\_gap.
- Grazing terrain adds or drops periods and gaps of shade shorter than 5 min (at Kleine Scheidegg on 2 of 12 dates); PSUN-8's sliver rule allows for this.
- The first implementation gave Grindelwald two short sun periods on 2025-12-21, about 21 min of sun in total (unverified).

**Not usable as oracles**

- Older sunrise test plans for Interlaken. They used 30 m SRTM heights from a per-point online service, which differ from swissALTI3D by up to 347 m on summits; 9 samples per ray; nearest-neighbour fixtures with a default of 570 m for points not covered; and expected values calibrated to their own calculator's 5–6 min offset. Their qualitative horizon claims, such as "the south-east wall at Interlaken gives about 15°" or "the summer north-east horizon is flat", are not quantified; B.9 replaces them. Their prediction that summer sunshine starts within about 15 min of sunrise contradicts the computed 06:04 against a 05:34 sunrise (REF-62). Only their timeanddate.com times are valid: given in UTC at 46.6855° N, 7.8585° E (less than 1 s from the Interlaken point), they equal those of B.2.
- A sun calculator that searches sunrise in whole minutes: a systematic 5–6 min offset.
- Summit heights outside Switzerland (above).
- The Martinsloch above Elm: the sun shines through a hole in a ridge there, which a horizon of solid terrain cannot model.
- No first-sunshine time with minute precision was found in observations; the terrain oracles are seasonal (B.8).

**Rejected approaches**

| Approach | Why it was rejected |
| --- | --- |
| Year clamp: stop a ray once the sun's yearly envelope at that azimuth cannot change the result | Building the envelope (105,000 sun positions, every 5 min of a year) took about 125 ms per location and saved only about 56 ms (about 0.8 M samples) with tiles in memory, 9–45 % fewer tiles on a cold start; a bin that stopped early could move a crossing in the neighbouring bin by up to about 1.5 min, as angles are interpolated between bins. HOR-5 still allows a correct variant. |
| Coarser azimuths | Interlaken errs 0.33, 0.5, 0.83 and 1.67 min at 0.1°, 0.25°, 0.5° and 1°; elsewhere 0.5–1° adds up to 2–3 min. |
| Nearest-sample resampling | 2–3× more spurious periods than bilinear interpolation. |
| Shadow rays per date | Need only 1–21 tiles, but every date change needs new data: bad offline. |
| Equatorial-transform shortcut (a single critical declination δ\*) | Approximate: periods differed by 1.2–2.7 min per day; 1–33 of 7200 rows had several crossings. δ\* was −16.62° at Viganella, −13.70° at Bristen, −2.48° at Rjukan. |
| Projecting every terrain cell onto the view (the sun's plane) | Cannot stop early; about 68 M cells at the reference resolution. |
| Maximum mipmaps | Mapterhorn's coarser zooms are averages, not maxima, so not conservative. |

### C.3 Notes on 3.7: overlay

**One instant: the convex-hull directional sweep (works, recommended)**

- Cells lie on parallel lines pointing at the sun; each line is processed from far upwind to its downwind end, keeping the upper convex hull of the terrain samples seen so far. The tangent from a cell's eye to the hull is its horizon in that direction, in amortised O(1) per sample (Dozier, Bruno, Downey 1981; Timonen, Westerholm 2010). Every sample is shared by all cells downwind of it: about 10⁴ times cheaper than one ray per cell.
- Earth curvature is exact at no cost: with g = h − c·s² and s the position along the line, the tangent from an eye at (s\_p, G\_p = g\_p + 1.7 m) to sample j is (g\_j − G\_p) / (s\_p − s\_j) − 2c·s\_p, and the hull runs on g unchanged (checked to 8.5 × 10⁻¹⁴). Ignoring curvature changes angles by 0.05–0.10° and flips up to 0.13 % of the cells.
- Hull step per sample: pop the vertices under the segment to the new ground point, walk from the top while the slope from the eye grows (0–1 steps, as the eye is only 1.7 m up), then push the ground point.
- Lines are straight in a gnomonic projection centred on the area, so they are great circles like the point tracer's rays; the direction mismatch at the cells was at most 0.03°. The shipped grid rotates with the sun: lines c pt apart, cells c pt long along each line, the sample point in the middle of the cell, positions exact every 32 samples as in the point tracer.
- Missing data per line: missing samples are not pushed, and the line remembers the nearest gap upwind. A cell is complete if its tangent already reaches what terrain at the height bound could reach from the gap, or if the sun's upper edge is above that bound; otherwise its angle is a lower bound.
- Exact upwind cut: terrain farther than d\_max = (−tan e + √(tan²e + 4c(H\_max − z\_min))) / (2c) cannot rise above the upper edge e, with z\_min the lowest ground in the area's own tiles (−1000 m if none). With H\_max 4810 m and z\_min 560 m: 152 km at 1°, 102 km at 2°, 74 km at 3°, 47 km at 5°, 30 km at 8°, 20 km at 12°, 12 km at 20°, 7.4 km at 30°, 4.2 km at 45°. It never changes a result.
- Far-field bundling: the 6–25 km and 25–150 km bands are sampled once per bundle of m neighbouring lines, on the bundle's centre line, and each line starts from a copy of the bundle's hull. m is the largest power of two with m · spacing / 2 ≤ d\_start · tan(0.125°) (2 lines at 6 km, 8 at 25 km for 13 m spacing). Over the full 150 km it cut 4.2–6.6 M samples to 1.6–2.3 M (2.5–3× fewer); the p99 angle error was 0.03–0.05°, the maximum 0.09–0.26°, and at most 0.014 % of the cells changed state. Fix bundles by line index, so that splitting lines over threads gives identical grids.
- Night shortcut: the lowest possible horizon of an eye Δ above all terrain is −(Δ / d + c·d); it rises with d up to √(Δ / c) ≈ 290 km, so within 150 km its minimum is −2.80° (REF-56). The 0.7° margin to −3.5° also covers the sun's change across the area. It removes about half of a day's steps. No cheaper exact rule exists between −3.5° and 0°; those steps are swept, and are the most expensive, as lines reach 150 km at low sun.
- Plan, then compute: load the area's own tiles first (the cut needs the lowest ground), then the upwind tiles; lines are independent and can be split over threads. Keep the last grid's tiles while the next area intersects it at the same zoom, so a new time or the parts of a panned area load only new upwind tiles.
- One sun position per computed area causes a time error of at most about 1 min at zoom 11, and about 2 min where reused parts of earlier areas are combined.
- Data: a new screen at map zoom 12 reads 45–70 tiles (7–10 MB), mostly zoom-14 tiles in the visible area; a whole day adds up to about 50 zoom-10 and zoom-11 tiles (5–8 MB) for the other sun directions. A 6 × 10 km area at Lauterbrunnen plus 1.7 km margin is 54 zoom-14 tiles (8.9 MB); touching everything would be 291 tiles (41 MB).
- Storage: 2 bits per cell (4 cells per byte). A phone screen of 80,000–100,000 cells at 2 pt takes at most 23 KB; a `Normal` day at map zoom 12 on a 411 × 891 pt screen about 6.6 MiB. An image per step would be about 1.4 MB, too much for about 190 steps, so keep grids, never images.

**Drawing**

- One north-up image of the computed area at one pixel per pt, each pixel the state of the cell under its centre, placed on the map by its four corner coordinates (a georeferenced image), nearest-neighbour sampling, no fade. Drawing the rotated grid directly would rotate the hatching with the sun, and the map library interpolated quads in Mercator space; resampling in the image's own Mercator pixel space keeps cells within 1 pt.
- Project the raster once per row and once per column (sines and cosines too), not per pixel: on the phone the `Sun & shade` image dropped from 256 ms to 59–85 ms (85 ms for a step combined after a pan).
- Draw the images opaque and apply the opacity as the map layer's opacity: a change then shows within one frame and redraws nothing, whereas alpha baked into the images would re-render them at every change.

**Days, kept days and reuse after pans**

- Compute in chunks of lines, cancellable between chunks.
- Kept days fit within a quarter of the app's memory limit: on Android 32, 64 or 128 MiB, about 5, 10 or 20 `Normal` days at map zoom 12; on the phone 5 days took 20 of 64 MiB. A day's size is its packed grids; trim after each step, never the shown day.
- Reuse after a camera rest, as shipped: of the kept days SHADE-14 allows, the one covering the largest share of the new area, if at least a quarter (a pan of 0.8 screen leaves a fifth: nothing reused; a diagonal pan of half a screen each way: a quarter). The uncovered part is cut, in the new area's Mercator frame, into at most four rectangles (full-width strips above and below, pieces left and right in the middle band); a piece narrower than one cell is widened by one cell into the covered part. A point takes the earlier grid's state inside the earlier area's bounds, else the first part's (part bounds extended by 3 cells). A step whose earlier grid is already combined twice, a night step and a step the earlier day lacks are computed whole, so the depth stays at 2. Take the earlier day's usable grids when the new day is created (not the earlier day itself), count them in its size until combined, and release them when the day completes.
- Options measured for pans (zoom 12, 400 × 850 pt): fixed geographic tiles cost 3.4–7× the CPU per fresh view and 1.5–2.2× per pan; a margin of half a screen per side about 4×; a margin of a quarter screen per side 1.8–2.4× per fresh view. Rejected in favour of showing the previous day's overlay while computing (no extra cost) and computing only the uncovered part.
- A seam between reused and new parts can show where a shadow edge crosses it (up to 2 min of sun position difference); on the phone it was continuous to within a cell.
- Cost of a resolution: a sweep costs ∝ 1 / cell size (lines one cell apart, samples along a line at the elevation data's resolution); a day ∝ (1 / cell size) × steps. `Detailed` costs about 2× `Normal` per day.
- While the visible area's own overlay computes (SHADE-11), draft 0.7 required showing: after a camera move, the previous overlay on its own terrain with newly visible parts untinted; after a change of time or date that the visible area's day lacks, that time's overlay of the most recently used kept day of the same date and resolution that overlaps the view and has that time, else the previous overlay; after a change of resolution or a reconnect, the previous overlay; with no previous overlay, none.
- Background day and kept days (SHADE-12, SHADE-13) as in draft 0.7: steps nearest to the selected time first, of two equally near the later first; at most half of the processor cores, and at least one, for the background day, all of them for the selected time's overlay; kept days dropped least recently used first, never the shown day.
- Reuse (SHADE-14) as in draft 0.7: at each step of a kept day of the same map zoom, compute only the parts of the new area it does not cover; results from one map zoom higher reused the same way.

**Measurements**

- Desktop spike, Lauterbrunnen 46.5935° N, 7.9091° E, 6 × 10 km at zoom 12 (349,000 cells of 13 m), 5 instants, against the point tracer: with zoom-14 samples along the lines, the p95 angle difference was 0.09–0.12° and 0.00–0.13 % of the cells had another state; with zoom-12 samples 0.5–2.1 % (at cliffs), 3–4× cheaper. In a managed runtime a sample cost 65–88 ns. Single-threaded, a time took 73–260 ms with zoom-12 lines and 315–531 ms with zoom-14 lines; on 3 threads, 29–100 ms and 117–202 ms.
- Cost per time, 400 × 850 pt (about 350,000 cells at any zoom), in a compiled prototype:

  | Instant (cut) | Full 150 km | Zoom-12 lines, cut | Bundled | Zoom-14 lines, cut |
  | --- | --- | --- | --- | --- |
  | 21 Dec 12:00 (12 km) | 4.2 M samples, 111 ms | 1.07 M, 28 ms | 0.96 M | 3.9 M, 112 ms |
  | 21 Dec 15:00 (20 km) | 6.2 M, 160 ms | 1.94 M, 53 ms | 1.52 M | 4.9 M, 144 ms |
  | 21 Jun 07:30 (14 km) | 6.5 M, 156 ms | 1.65 M, 41 ms | 1.39 M | 4.7 M, 136 ms |
  | 21 Dec 16:15 (64 km) | 6.6 M, 165 ms | 3.73 M, 110 ms | 1.95 M | 6.8 M, 200 ms |

- Per-cell periods from a day of sweeps at 1° azimuth steps (117 sweeps in December, 259 in June; 18–35 s in a compiled prototype), against the point tracer at 120 cell centres: a median of 0.7 min per day (p90 6.7 min) on 21 Dec, p90 16.4 min on 21 Jun. The point tracer itself, moved by 6.5 m, changes by a median of 0.5 min (p90 14.2 and 24.9 min per day), so the sweep is within the data's own spatial resolution.
- Pan spike (desktop, 411 × 891 pt at zoom 12, synthetic Alpine terrain): a full sweep 105–159 ms; the uncovered half after a half-screen pan 43–63 % of a full sweep, in every direction relative to the sun; a quarter-screen margin per side 181–215 %.
- Phone, Lauterbrunnen area, selected date 2026-10-06, map zoom 11.0–11.2: `Sun & shade` grid of the selected time 606–776 ms (about 30 tiles, nearly all in memory); `Sun & shade` day of 288 steps (144 night) 83.8–92.4 s; memory tiles 64 of 64.
- Phone, map zoom 12.0, selected date 2026-10-09: a fresh day at 46.6778° N, 8.1365° E, 288 steps (146 night), 235.2 s with tiles read from storage for the first time; grid 441 ms, image 62 ms. After a pan to 46.6552° N, 8.0944° E with `Reused 33 %`: 47.6 s (20 % of the fresh day; 57 % against an 83.8 s fresh day elsewhere), grid 493 ms, image 85 ms. Another pan with `Reused 35 %`: 53.0 s, image 72 ms.
- An agreement check of 200 cells took about 6 min on the phone (about 1.7 s per point horizon); 50 cells take about 1.5 min.

**Rejected approaches**

| Approach | Why it was rejected |
| --- | --- |
| Per-cell horizon profiles | About 10¹² samples per instant. |
| Per-cell shadow rays | 10–100× the cost of the sweep. |
| Skyline projection per block of cells | Accurate for block radius / near field ≤ 0.08 (p90 ≤ 0.3 min, maximum ≤ 4.7 min) but about 100× the sweep's cost. It survives as far-field bundling. |
| Shadow maps or ray marching on the graphics processor | Hard to test against reference values with explicit tolerances outside the GPU; acne and aliasing. |
| Precomputed server tiles | No backend; the product is offline-first. |
| Terrain inside the viewport only | Misses shadows cast from outside it, a failure mode of some existing sun-shade maps. |
| One elevation pixel per cell, or zoom-12 samples everywhere | Cheaper, but 0.5–2 % of the cells contradict the panel at cliffs. |
| 1° azimuth steps with per-cell interpolation for the day | Not exact at the tape's times. |

**Pitfalls**

- Days were computed again after leaving the app when the computation was tied to the screen's lifetime; switching dates or the overlay off discarded days before they were kept.
- The day's progress stopped one step short (`Day 287/288`) when the last step finished just before progress reporting stopped: record the state again when the day completes.
- Legend swatches drawn with the overlay's translucency were barely visible on the card; opaque swatches fixed it.

### C.4 Notes on 3.8 and 5: offline regions, network, storage, performance

- **One model for both kinds of tile.** A stored tile has a set of owning regions; a tile with no owner is a browsed tile. This one model gives OFF-1, STORE-2 and OFF-20 and avoids the two region failure modes of the first implementation.
- **Stores.** The Android map engine's persistent tile database already behaves as browsed tiles with least recently used out (its ambient cache), and its offline regions are reference-counted pinned tiles. Elevation tiles got their own store that mirrors this: one file per tile, written to a temporary file and renamed, plus an index of validators, freshness, last use and region claims. At start, files without an index entry and entries without a file are dropped.
- **Map engine pitfalls (Android, MapLibre):**
  - Its ambient limit also counts the offline regions, so the app sets it to the browsed limit plus the regions' map size, again after each 16 MiB of download progress and at once after a region completes or is deleted. It must be set before any map loads, or the engine starts with its default of 50 MB and trims the browsed tiles to it.
  - Region sizes reported by the engine count a shared tile once per region; hence STORE-2's allowance for the regions' overlap.
  - The offline download cannot read a style from local assets. The region style is given a URL under the reserved `.invalid` domain, answered locally by the app's own HTTP layer and never sent.
  - The engine flags every request of a region download, so a custom HTTP layer can throttle exactly those and pass browsing through at once. Throttling in a generic HTTP interceptor does not work: it cannot tell region requests from browsing.
  - The engine skips tiles already in its store during a region download, and counts tiles answered 404 as done. Its status also counts the style and source (1–2 extra resources).
  - Its database file may not shrink when browsed tiles are evicted, so the `Map tiles` number, measured as the file size, can lag after lowering the limit; clearing compacts the file. Measure storage each time the Offline page is shown, as clearing or browsing changes it without any region changing.
  - Retries of failed map tiles are the engine's own: as recalled, not verified, server errors are retried after 1 s three times and then with exponential back-off, connection errors with exponential back-off from 1 s, and HTTP 429 after `Retry-After` or `X-RateLimit-Reset`, else after 5 s.
- **Rate limiter.** Starts spaced at least 200 ms apart plus 2 slots per server meet NET-5; a token bucket of 5 would allow bursts of 5 at once. Tested with virtual time; the 200 ms spacing was also seen on the device.
- **Background work (Android).** One queue job for all regions, oldest first, with the constraints "network connected" and "storage not low", survives process death and reboot. The job is appended rather than kept, so that a region added while a finishing job has already seen an empty queue still gets a job; at start, the app enqueues it again if a region is not complete. The job scheduler counts a Wi-Fi without internet as connected, so `waiting for network` comes from a monitor of validated internet. Progress is written at most once per second.
- **A region's elevation tiles are fetched one after another,** so a tile that keeps failing holds up its remaining elevation tiles (NET-10); the map part continues in parallel.
- **Deletion.** The region is marked as deleted first, so it leaves the list at once; the rest (the map engine's region, claims, eviction) runs afterwards. A download cancelled during creation can leave a map-engine region whose id was not yet recorded; storing the app's region id in the engine region's metadata lets the app find and delete such orphans, and lets a resumed download reuse it rather than duplicate it.
- **Last use** of elevation tiles is recorded in memory and written in batches at most every 5 s, so a crash loses at most 5 s of recency. Tests of the eviction order should leave more than 5 s between uses.
- **404 records** of elevation tiles take no space: they are neither counted nor evicted by the limit, and only `Clear browsed tiles` removes browsed ones.
- **Headers observed:** Mapterhorn answers 200 and 404 with `cache-control: public, max-age=604800`, without an ETag, and with a `last-modified` on some answers only (on 2026-12-08: on 548 of the 1057 tiles of B.11, and on none at zoom 14); OpenTopoMap with `max-age=604800`, an `etag` and an `expires`; Photon with `max-age=3600` and no validators. OpenTopoMap's preflight answer allows only the request headers `Origin`, `Authorization` and `Accept` (hence NET-2's ban on custom headers). A tile without a validator has no conditional request in NET-7: once expired, it is downloaded again.
- **Measured:** a zoom-11 region around Lauterbrunnen downloaded on the phone in 20 minutes, resumed after the network was cut, and worked in airplane mode, also after an overlapping region was deleted. A 360 × 780 pt screen covers 6181 map tiles (at least 20.6 min at 5 requests/s); tiles browsed before were claimed without requests, which explains the time. The region's sizes were not recorded; average tile sizes give about 180 MiB of map tiles and 50–60 MiB of elevation tiles per zoom-11 phone region.
- **Values the first implementation computed** (unverified, not oracles). A region of fixed bounds, 46.55–46.65° N, 7.85–7.95° E: 1998 map tiles at tile zoom 17 and 2752 over tile zooms 6–17 (OFF-9's ±2 % applies); elevation tiles per zoom: 63 at zoom 14, 20 at zoom 13, 20 at zoom 12, 30 at zoom 11, 169 at zoom 10. A margin of 150 km at 46.6° N moves the southern and northern edges by 1.3490° (±0.0001°) (111.19 km per degree). The region of the visible area at zoom 11 of a 400 × 850 pt map view centred on Lauterbrunnen, 46.5935° N, 7.9091° E: bounds 46.4931–46.6937° N, 7.8404–7.9778° E (recomputed independently and matching); 7406 map tiles and 413 elevation tiles; 10.5 × 22.3 km; 7406 map requests at 5 per second take 24.7 min, rounded up to 25. Its estimate line (OFF-8) reads `10.5 × 22.3 km, 7406 map tiles and 413 elevation tiles, about 25 min`.
- **Download estimate and margins** (OFF-8, OFF-10), as in draft 0.7: one degree is 2π · 6371 km / 360 = 111.19 km; `<w>` = (east − west) · 111.19 km · cos((south + north) / 2), `<h>` = (north − south) · 111.19 km, rounded half up; a margin m extends the latitudes by m / 111.19 km degrees, then the longitudes by m / (111.19 km · cos φ), φ being the extended rectangle's latitude farthest from the equator.

**Targets for internal steps (5.3).** Steps that meet these targets leave room for the budgets of 5.3. They bind nothing (PROJ-13); an agent may use those that fit PERF-1's CI checks as CI guards. Where a target was measured, its line says so.

- Camera move and altitude (PERF-2, PERF-4): the work for a camera move on the interactive path constant in the size of the area and under 1 ms (C.1); reading one stored elevation tile at most 5 ms (apps), decoding one at most 50 ms.
- Sun and strip (PERF-6, PERF-8): the sunshine state at a newly selected time within 1 ms; the colours of a day's 288 strip steps from a computed horizon within 20 ms, an update of the strip's steps within 5 ms (both measured on a desktop JVM, C.1).
- Kept days (PERF-11): with 50 computed days kept, finding the day to show within 1 ms.
- Search (PERF-14): parsing or formatting coordinates within 1 ms; the camera for a chosen result within 1 ms (met on a desktop JVM, C.5).
- Offline page and storage (OFF-19, OFF-22, OFF-24, STORE-2): the page's first frame within 100 ms; its list of 20 regions with their sizes, and its storage lines, within 200 ms; the space freed by a deleted region's elevation tiles shown within 5 s (OFF-22 binds 10 s for both kinds); removing least-recently-used browsed tiles at most 1 s per 100 tiles, off the interactive path; lowering `Browsed tiles limit` or `Clear browsed tiles` finished within 10 s, with `Clear browsed tiles` showing its result line by then. Lowering the limit and clearing were seen working on the device but not timed.
- Settings (SET-17, SET-9, MAP-10, UI-9): reading the settings at start within 50 ms (never measured); a change of `Overlay opacity` shown within 100 ms; a change of `Coordinates` shown in the next frame; the About section open within 100 ms.
- Debug (DEBUG-3): recording the debug values slows no computation by more than 1 % (never verified: timings with and without the box were not compared); a new value shown in the box within 1 s.

### C.5 Notes on 3.9–3.10: location and search

**My location**

- The map component's built-in location layer did all the drawing: dot, accuracy circle, and a grey "stale" style after a timeout (30 s). Its stale state doubled as the fresh/old signal for the button; the app added only the button, its state machine (LOC-3), the permission flow and the notices. Rejected: drawing the dot with an own layer and an own platform location listener (more code for the same result), a proprietary fused location provider (fails on phones without Google services, no gain offline), and a timeout or "no signal" message while waiting.
- A freshly started location layer is stale and draws the device's last known position grey; its listener reports only changes, so the app must report the initial "old" state itself, or the button would not know it.
- The layer's stale timer is cancelled when the app goes to the background and restarted on return, so a dot that was fresh stays red after the return until a new position arrives or the timer runs out (observed on the device and accepted).
- Whether the platform will still show the permission dialog is known only after asking, so a tap without access always asks, and only the answer can say "refused for good". Replaying the tap after a refusal asks again in a loop.
- Repeated taps queued notices of 10 s each behind one another (hence LOC-8's replacement).
- Satellite positioning at 1 Hz drains the battery. When another page replaces the map while the app stays in the foreground, the map view and its location engine must be brought down explicitly; otherwise updates continue behind the page.
- Online, network positioning gives a quick first position with a large accuracy circle; offline only satellites answer, and a cold start without network can take minutes. With approximate access offline no position arrives at all (network positions need a network, satellite positions need precise access): the button waits, and the approximate notice on each tap points to the setting that fixes it.
- Following the position while walking was left out: each pan recomputes the overlay's day, so following a hiker would recompute continuously.

**Place search**

- Photon, measured from a server: terms "please be fair - extensive usage will be throttled", no published limits, no availability guarantee; languages `default`, `de`, `en`, `fr` only (others answer HTTP 400), hence no `lang`; `extent` is ordered west, north, east, south; addresses have no `name`, only `street` and `housenumber`. Without `lat`/`lon`, `eig` near Interlaken returned two Finnish regions first; with them, the Eiger first. Photon found Bachalpsee, Blüemlisalphütte and Grosser Mythen, which GeoNames lacks.
- Latency: 1.2–1.7 s per request on one day; on another, 2.6–9.9 s to the first byte (median about 5 s) whatever the text, bias or limit, and 6–8 s for Photon's own status endpoint, while other hosts answered in 0.08–0.3 s. Four concurrent requests each took about 8 s, so cancelled requests do not delay the next one. On the phone one search took about 11 s. Photon's maintainer gives "well below 1 s" as the public server's baseline. The app's own share is the 300 ms pause plus at most 50 ms.
- Rounding the bias point to 0.1° makes repeated searches hit the saved answer without fuzzy matching (NET-8); a 0.1° cell is about 11 × 8 km in the Alps, within which Photon's default bias ranks the same. The exact crosshair would miss the saved answer after every pan.
- Order: Photon's ranking for `eiger` from Bern lists the peak (58 km) first, then namesakes nearby; nearest first lists it last. Photon's `location_bias_scale` did not help: 0.5 ordered as the default 0.2, 0.0 dropped the peak from the 10 results, 1.0 returned Eigers up to 10 500 km away.
- Merge radius: 100 m left `Schynige Platte` as three entries (its results lie 25–194 m apart); 1 km swallowed distinct nearby features of one name; 250 m keeps the two `Eigergletscher` (1240 m apart) apart.
- Saved matches without a full-text index: store each title normalized once when saving; select candidates whose normalized title contains the text's longest word; apply the word rule with an allocation-free scan; compute each distance once before sorting. Measured on a desktop JVM with 20 000 saved places, 4 000 of them containing "Eiger", for `eig`: 99 ms cold, 18–33 ms warm with per-name normalization, 10–14 ms with the stored normalized titles (about 10 ms of it the query). At about 200 bytes per place, 20 000 places take about 4 MB. A full-text index was rejected as a second table to keep in sync for thousands of rows.
- The search page's state outlives the page: a text not emptied when the page closes was searched again in the background when the connectivity changed. A flag kept across process recreation once skipped re-opening the search state, and nothing was searched; re-open it whenever it is not open.
- Recorded Photon answers for `eig`, `bachalpsee`, `hoeheweg 37`, `gemmipass`, `schynige` and `bluemlisalphuette`, at Interlaken, served as fixtures for parsing and merging only, as Photon's data changes; SRCH-17's example is the answer for `eig`. The Eiger's OpenStreetMap node is at 46.5776321° N, 8.0054694° E.
- Format distances independently of the device locale (a German locale writes `1,5 km`).
- Long camera flights to a chosen result cross unloaded tiles. The map view is recreated each time the map screen is shown, so setting the camera before showing it places the map at the result without animation code (SRCH-27). The overlay needs zoom 11 or more, hence zoom 13 as the floor for points.
- Rejected geocoders: Nominatim (forbids search while typing, 1 request/s for the whole app, and asks that an app can be switched off without an update) and swisstopo's search service (fast, 0.3–0.7 s, but Switzerland only and weaker matching). Also rejected: Overpass (its policy discourages apps using public instances as a backend), paid geocoders (an API key in the app) and a bundled gazetteer (GeoNames worldwide: 7.4 M rows, 92 MB compressed, 300–551 MB as an index; mountains only 1.09 M rows, 15 MB, 47–85 MB). Searching place names of downloaded regions offline is a possible later feature.
- Saved places reveal past searches on the device, hence `Clear saved places`. OpenStreetMap data stored on the device is a cache for the user's own use.
- Device verification of the search is still open: the layout at 360 pt in all three coordinate formats, the timings against the budgets on a phone, and how often requests reach the 10 s limit. The budgets were met on a desktop JVM only.
- Search pause (SRCH-5): 300 ms worked. Saved data (SRCH-20) as draft 0.7 required: a place's key, title, type label, place, region, country code, position, extent and time received; an answer's normalized text, rounded crosshair, arrival time and its places' keys in Photon's order.

### C.6 Notes on 3.11: settings, About, debug

- Reading the settings once, synchronously, before the first map is created lets the first map follow them; waiting for an asynchronous first value needs more complex wiring.
- A plain typed read of a value stored with another type may fail only where it is used; check the type when reading. A store that cannot be parsed at all was replaced by an empty one; tested with 256 random bytes.
- Debug switches toggled in quick succession: write them in one read-modify-write of the stored switches, or the second write can overwrite the first (found in review).
- `Custom resolution`: hold the values being edited outside the page so that a rotation keeps them. Storing on every slider step started a computation per step; storing when the page is torn down also fired on rotation, stored a half-edited draft and lost the edits (found in review). Store only on an explicit leave, and only values that differ from the stored ones.
- Keep the status lines `Browsed tiles cleared` and `Saved places cleared` in state that survives a rotation; page-local state loses them. Showing OFF-25's note until the regions' state is known flashes it at every opening of the page.
- The debug box reads one typed collection of the latest values, updated once per computation where the value arises; formatting is a pure function with unit tests for every line.
- Agreement check: a cancelled check first left `Agreement …` in the box for good. Its profiles must not be cached as the selected location's. A fixed random seed makes the chosen cells repeatable for the same grid; for a grid combined from an earlier day and new parts, draw the samples from each in proportion to its share of the area.
- Tile counts by source can be derived from counters of store and network loads, with `memory` as the rest; concurrent loads shift counts between `disk`/`network` and `memory`.
- The OpenStreetMap Foundation's attribution guidelines accept attribution reachable from an "(i)" button or an About option, and their collapse options (dismiss, first map interaction, after 5 s) suggest an initial display; ABOUT-1 follows them.
- Icons were copied as individual vector drawings rather than through a large icon library.
- `Keep screen on` (SET-7): on Android a window flag set by the map screen and cleared when it is left; on iOS the platform's idle timer, disabled while the map screen is shown and restored on every page and in the background.
- Debug lines of draft 0.7: `Grid tiles <n>: <k> kept, <c> memory, <d> disk, <w> network, <u> unavailable`, `Horizon tiles <n>: …`, `Memory <n> of <max> tiles`, `Shown own day|earlier day|previous overlay`, `Cache <n> days, <m> of <max> MiB`; durations `<n> ms` below 10 s (rounded down) and `<s> s` with one decimal, rounded half up, from 10 s; the agreement check started 3 s after the later of the overlay being shown and the check being switched on, on 50 random cells.

### C.7 Notes on 4: user interface

- 360 pt width budget: one row holding a 48 pt button and the coordinates (\~130 pt by estimate) next to a 168 pt toggle needed 8 + 48 + 130 + 8 + 168 + 8 ≈ 370 pt, more than a \~352 pt phone has; the compact layout stacks rows instead (UI-14).
- Text labels on a 168 pt toggle wrapped, and a check mark on the selected segment widened it; icons only avoided both but needed the mode's name on the status card and the first-run hint to explain them. A toggle as wide as its column fits each text label on one line, and the filled selected segment needs no check mark.
- Pages without a visible way back confused users.
- Experimental toolkit components were avoided on Android: the top bar is a plain row, and the clock dialog is the platform's own, as the toolkit's time picker was still experimental. Native controls are fine as long as UI-38 holds.
- Keep the map screen's state (camera, time, overlay, computed days) in an object that outlives the screen, so that a page visit costs nothing (UI-3).
- Edge to edge: centring the crosshair in the safe area instead of the whole map moves it off the selected location by half the difference of the top and bottom insets.
- Landscape: the panel's width depends on the left inset, and a cutout or navigation bar moves to the left side when the phone is rotated.
- Without UI tests, look and gestures could only be checked on a device. Geometry and texts were pure functions with unit tests (tape scale, strip states, time format, panel width, toggle mapping); the test ids of UI-49 make UI tests possible.
- Opening a page and returning (UI-9) was budgeted, not measured on a device.
- Text widths on the web: Chromium 153 rounded each glyph's advance to a whole px under `text-rendering: auto`, so layout scenarios failed only on CI; `text-rendering: geometricPrecision`, also on the canvases that measure text, gave the font's unrounded advances (web generation 1).

#### A reference layout from draft 0.7

Informative (PROJ-13, PROJ-14): the layout and look that draft 0.7 required, kept as one design that meets section 4 except in one point: its attribution lines are 16 pt apart, and UI-45's 24 × 24 pt link targets need 24 pt between lines that hold links (see Cards and badge); the heights below are draft 0.7's. An implementation may follow it or not; section 4's properties decide either way. Sizes are pt at the default text size; text widths were measured with HarfBuzz on the Fontsource variable fonts, from the font's unrounded advances. A window is w × h with insets T, B, L, R; x from the left, y from the top.

**Spacing and type.** Elements 8 pt apart and 8 pt from the safe area's edges unless stated. Type roles (line height 1.3 × size, rounded to whole pt, at every text size; the font's default figures):

| Role | Size | Weight | Line height | Used for |
| --- | --- | --- | --- | --- |
| Title | 23 pt | 700 | 30 pt | Page titles |
| Headline | 19 pt | 600 | 25 pt | `Sunshine …` |
| Heading | 16 pt | 700 | 21 pt | Settings section names, `Regions`, dialog titles |
| Body | 16 pt | 400 | 21 pt | Entry labels, option texts, About lines, region names, storage lines, result titles (at 600), the search field, the empty region list's line, dialog texts |
| Label | 15 pt | 600 | 20 pt | Coordinates, chips, `Now`, toggle labels (700 when selected), `Details`, buttons, notices' actions |
| Secondary | 14 pt | 400 | 18 pt | Values under labels, slider values, region status, the Offline estimate, search notices, result second lines, notes and results on pages, the hint's text, the details' labels; transient notices at 600 |
| Value | 14 pt | 600 | 18 pt | The details' values, the offline and slowed notices, the status card's notices, legend labels, the progress, result distances |
| Badge | 14 pt | 700 | 18 pt | The state badge |
| Small | 12 pt | 600 | 16 pt | Tape hour labels, attribution lines |
| Mono | 12 pt | 500 | 16 pt | The debug box |

Atkinson Hyperlegible Next and Mono as distributed by Google Fonts lack ′ U+2032 and ″ U+2033 (checked 2026-12-05), so in `46°41′10.7″ N, 7°51′47.5″ E` these two come from the fallback font (UI-36). Texts are Ink, except Slate for secondary texts, the progress, result distances, hour labels and the Search page's attribution line, and Paper on Ink, Shade and Night fills.

**Floating elements** (padding as above and below / left and right):

| Element | Size | Fill | Corners | Outline | Shadow | Padding | Content |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Search pill | the column less 56 pt, at least 48 pt tall | Paper | fully rounded | 1 pt Rule | floating | at least 4 pt / 14 pt | `search` 20 pt, 8 pt gap, coordinates in Label |
| Settings, location button | 48 × 48 pt | Paper | 10 pt | none | floating | – | 24 pt icon |
| Attribution button | circle 32 pt across in a 48 pt touch box | Paper | circle | none | floating | – | `info` 20 pt |
| Overlay toggle | the column × 48 pt | Paper, selected Sun | 10 pt | 1.5 pt Ink | floating | – | segments (toggle width − 4 pt) / 2, 1 pt Rule separator, labels ≥ 4 pt from segment edges |
| Status card | content, at most the column | Paper | 12 pt | none | floating | 8 / 12 pt | notice in Value; legend: 16 × 16 pt swatches with 4 pt corners, 6 pt before their labels, 16 pt between the pairs; lines 4 pt apart; 34 pt tall, 56 pt with a one-line notice |
| Attribution card | the column | Paper | 12 pt | none | floating | 8 / 12 pt | Small, 16 pt lines (24 pt apart where they hold links, UI-45) |
| First-run hint | the column | Paper | 12 pt | none | floating | 12 / 12 pt | items 8 pt apart |
| Debug box | UI-21 | Paper | 10 pt | none | floating | 6 / 8 pt | Mono |
| Panel, compact | full width, docked | Paper | 16 pt, top only | none | docked | 12 pt, 8 pt + B / 16 pt + L, 16 pt + R | UI-18 |
| Panel, wide | W | Paper | 16 pt | none | floating | 12 pt, 8 pt / 16 pt | UI-18 |
| Offline, slowed notice | text, at most the column | Ink | 10 pt | none | floating | 6 / 12 pt | Value Paper |
| Transient notice | ≥ 48 pt tall, at most min(safe area − 16 pt, 600 pt) | Ink | 10 pt | none | floating | – / 12 pt | Secondary 600 Paper; action Label Sun |

Floating shadow #3314202B, offset 0, 2 pt down, blur radius 8 pt; docked shadow #2914202B, 2 pt up, blur radius 12 pt (blur radius as CSS `box-shadow`: standard deviation half the radius).

**Map screen graphics.** Crosshair: two lines through the centre reaching 16 pt from it (caps included), Ink 2 pt on Paper 5 pt, round caps. Sun line: nominal 30 % of the shorter side; ends 8 pt before the first floating element within its nominal length plus 8 pt (attribution button: its 32 pt circle); 40 pt where that element begins less than 48 pt from the centre; Sun 3 pt on Ink 6 pt, flat ends; dashed 8 pt drawn, 6 pt gap; dotted 2 pt drawn, 6 pt gap. Position dot: Here disc 14 pt in a 3 pt Paper ring (20 pt); accuracy circle outline 1 pt. Unknown hatching: the point (x, y) pt from the top-left (north-west) corner of the visible area the overlay was computed for (DOM-13), x east and y south, is on a stripe when (⌊x⌋ + ⌊y⌋) mod 8 < 2, at one pixel per pt; on the strip measured from the day's first step's top-left corner, in a swatch from its own; e.g. (4.5, 4.5), (5.5, 4.5), (3.5, 5.5) on a stripe, (6.5, 4.5), (7.5, 7.5) not.

**Layouts.** W = min(360 pt, w/2 − L − 40 pt), Wr = min(360 pt, w/2 − R − 40 pt):

| Window (w × h) | T / B / L / R | W | Wr | Layout |
| --- | --- | --- | --- | --- |
| 360 × 800 | 24 / 34 / 0 / 0 | – | – | compact |
| 400 × 850 | 24 / 34 / 0 / 0 | – | – | compact |
| 412 × 915 | 24 / 34 / 0 / 0 | – | – | compact |
| 599 × 960 | 24 / 0 / 0 / 0 | – | – | compact |
| 600 × 960 | 24 / 0 / 0 / 0 | 260 | 260 | wide |
| 820 × 1180 | 24 / 20 / 0 / 0 | 360 | 360 | wide |
| 800 × 360 | 0 / 0 / 0 / 0 | 360 | 360 | wide |
| 732 × 412 | 0 / 0 / 48 / 0 | 278 | 326 | wide |
| 1280 × 800 | 0 / 0 / 0 / 0 | 360 | 360 | wide |
| 640 × 360 | 0 / 0 / 0 / 0 | 280 | 280 | wide |
| 640 × 360 | 0 / 0 / 48 / 0 | 232 | 280 | compact |

**Compact layout.** Crosshair box x w/2 ± 16, y h/2 ± 16; UI-23's clear margin is the square x w/2 ± 24, y h/2 ± 24, in both layouts. Top column x L + 8 to w − R − 8 (C = w − L − R − 16) from y T + 8; pill C − 56 pt (coordinates C − 112 pt); top column ends by y h/2 − 24. Give-way minimums: attribution card 32 pt, first-run hint 42 pt, status card 34 pt. Panel inner width w − L − R − 32 pt; its top at least y h/2 + 24 and 64 pt below the top column's lowest item. Location button right edge w − R − 8, bottom 8 pt above the panel; attribution touch box x L + 8 to L + 56, bottom 8 pt above the panel. Panel cases, details collapsed: (a) one date/time line, one headline line; (b) one, two; (c) two, two.

| Window, T / B | Crosshair box | Row 1: pill (width, coordinates); Settings | Toggle segments | Top column ends by | Panel top no higher than | Panel top (a) / (b) / (c) |
| --- | --- | --- | --- | --- | --- | --- |
| 360 × 800, 24 / 34 | x 164–196, y 384–416 | x 8–296 (288, 232 pt); x 304–352 | 170 pt | y 376 | y 424 | y 546 / 524 / 476 |
| 400 × 850, 24 / 34 | x 184–216, y 409–441 | x 8–336 (328, 272 pt); x 344–392 | 190 pt | y 401 | y 449 | y 596 / 574 / 526 |
| 412 × 915, 24 / 34 | x 190–222, y 441.5–473.5 | x 8–348 (340, 284 pt); x 356–404 | 196 pt | y 433.5 | y 481.5 | y 661 / 639 / 591 |

- 360 × 800 (row 1 y 32–80, toggle y 88–136): case (b) panel 276 pt (242 + B) from y 524; location button x 304–352, y 468–516; attribution touch box x 8–56, y 468–516, circle x 16–48, y 476–508; with B = 24 the panel starts at y 534. Case (c) (`Sunday 31 Oct 2027`, `02:30 UTC+1`): 324 pt from y 476. Case (b) with details expanded: content 462 pt + B, panel from y 424 (376 pt), the rest scrolling under the date/time row.
- 400 × 850, case (b): panel from y 574, location button x 344–392, y 518–566; a three-line headline puts the panel at y 549. 412 × 915, case (b): panel from y 639, location button x 356–404, y 583–631.
- Below the toggle (y 144 on): status card y 144–178, or 144–200 with a one-line notice; the offline notice below it y 186–216 or 208–238, alone at `Off` y 144–174 (294.1 × 30 pt, x 8–302.1); attribution card (64 pt) y 144–208, or 182–246 below the offline notice; first-run hint (164 pt) y 144–308, or 182–346. Worst case at 360 × 800: status card with notice, offline notice and a reopened attribution card end at y 310; the debug box gets y 318–376, two lines of 16 pt (6 + 32 + 6 = 44 pt). With no top card at `Off` online it has y 144–376: 13 lines, 43 characters a line (7.58 pt per character).
- 640 × 360, L = 48 (compact): column x 56–632; row 1 y 8–56 (pill x 56–576, Settings x 584–632); toggle y 64–112, segments 286 pt; room ends at y 156. With the offline notice (y 120–150) no status card or top card fits and the panel's top is at y 214. Without it the status card fits at y 120–154, or with a notice takes y 120–156 and scrolls; at `Off` the attribution card takes y 120–156 and scrolls, and the first-run hint (minimum 42 pt) is not shown. Panel tops: y 218, 220 or 204; location button y 158–206, 162–210, 164–212 or 148–196.
- A transient notice's bottom is 8 pt above the panel (compact; y 516 at 360 × 800, case (b)) or above the safe area's bottom edge (wide), centred.

**Wide layout.** Left column x L + 8 to L + 8 + W, right column x w − R − 8 − Wr to w − R − 8; uncapped columns end 16 pt from the crosshair's box. Panel W wide, bottom at y h − B − 8, inner width W − 32 pt; location button's bottom-right corner (w − R − 8, h − B − 8), attribution touch box 8 pt left of it.

| Window, insets | Left column | Right column | Gap to the box | Row 1: pill; Settings | Toggle segments | Panel (b): y | Location button | Attribution touch box |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 800 × 360 | x 8–368 | x 432–792 | 16 pt | y 8–56: x 8–312; x 320–368 | 178 pt | 110–352 | x 744–792, y 304–352 | x 688–736 |
| 732 × 412, L 48 | x 56–334 | x 398–724 | 16 pt | y 8–56: x 56–278; x 286–334 | 161 pt | see below | x 676–724, y 356–404 | x 620–668 |
| 1280 × 800 | x 8–368 | x 912–1272 | 256 pt | y 8–56: x 8–312; x 320–368 | 178 pt | 550–792 | x 1224–1272, y 744–792 | x 1168–1216 |
| 820 × 1180, T 24, B 20 | x 8–368 | x 452–812 | 26 pt | y 32–80: x 8–312; x 320–368 | 178 pt | 910–1152 | x 764–812, y 1104–1152 | x 708–756 |

- 800 × 360: panel inner width 328 pt; cases (a), (b) at y 132–352, 110–352. At a launch after the hint was dismissed (`Off`, online, (b)) the attribution card has y 64–102 (38 of 64 pt) and scrolls; with the offline notice (y 64–94) it keeps 32 pt (y 102–134) and the panel takes y 142–352, scrolling 32 pt. With the first-run hint: hint y 64–106 (42 pt), panel y 114–352 scrolling 4 pt; with the offline notice hint y 102–144, panel y 152–352 scrolling 42 pt.
- 732 × 412, L 48: coordinates get 166 pt (`Decimal`, `Swiss grid LV95` on one line; degrees, minutes, seconds wrap after the comma); the offline notice wraps to 48 pt; panel inner width 246 pt, two date/time lines and the headline `Sunshine 10:09–14:51, 15:11–15:52` on three lines (`Sunshine`, `10:09–14:51,`, `15:11–15:52`): 315 pt, y 89–404. Attribution card (four lines, 80 pt) keeps 32 pt (y 64–96), panel y 104–404 scrolling 15 pt; first-run hint (198 pt) keeps 42 pt (y 64–106), panel y 114–404 scrolling 25 pt.
- 1280 × 800: first-run hint y 64–228 above the panel (y 550–792). 820 × 1180: row 1 and the toggle y 32–80.

**Sun line lengths:**

| Map and situation | Length |
| --- | --- |
| Shorter side 400 pt; nearest element in the way begins 60 pt from the centre; or 30 pt | 52 pt; or 40 pt, passing under it |
| 411 × 891 pt, nothing in the way | 123.3 pt |
| 360 × 800, azimuth 90° | (180, 400) to (288, 400), 108 pt |
| 360 × 800, case (b) | 108 pt in every direction |
| 360 × 800, case (c), panel top y 476 | 68 pt at azimuth 180°; shortened between about 131° and 229°; else 108 pt |
| 360 × 800, case (b), details expanded, panel top y 424 | 40 pt southward, its last 16 pt under the panel |
| 400 × 850, case (b), no top card or the attribution card at launch | 120 pt in every direction |
| 400 × 850, three-line headline (panel top y 549) | 116 pt southward |
| 400 × 850, first-run hint y 144–308; or y 182–346 | 109 pt within about 24° of north; or 71 pt |
| 400 × 850, attribution card reopened at y 246–310 | 107 pt within about 26° of north |
| 412 × 915, case (b) | 123.6 pt in every direction |
| 800 × 360 (wide), case (b) | 108 pt from 0° to 180° at `Off`; 56 pt at 210°; 40 pt at 225°, 270°, 315° (left column ends 32 pt left of the centre) |
| 800 × 360, `Sun & shade`, status card y 64–98 from x 432 | shortened between about 16° and 45°, 80 pt at about 21° |
| 800 × 360, status card with a notice y 64–120 from x 432 | 76.9 pt at 45° |
| 732 × 412, L 48; 1280 × 800; 820 × 1180 | nominal 123.6 pt; 240 pt; 246 pt |

**Information panel.** Parts: date/time row 48 pt per line (date chip, 8 pt, time chip, at least 8 pt, `Now`); 8 pt; badge and headline max(28 pt, 25 pt × lines), the headline 10 pt right of the badge, baselines matching; 12 pt; tape 56 pt; footer 48 pt (`Details` in Label, 4 pt, `expand_more`/`expand_less`; progress in Value Slate); details 8 pt below. Height 12 + 48 r + 8 + max(28, 25 n) + 12 + 56 + 48 + 8 pt, plus B when docked: (a) 220, (b) 242, (c) 290 pt; 732 × 412 wide (r 2, n 3) 315 pt. Expanded details add 8 + 4 × 36 + 3 × 8 + 8 + 36 = 220 pt, 26 pt more with the whole-day text; cells (inner width − 12) / 2 wide (158 pt at 360 pt), 12 pt apart, rows 8 pt apart, 36 pt tall, label Secondary Slate over value Value Ink. Pinned row: a 1 pt Rule line under it while content scrolls beneath.

- 360 × 800, Interlaken, 2025-12-21 12:00 (periods 10:09–14:51 and 15:11–15:52), `Off`: date chip `Sunday 21 Dec` x 16–140.1 (124.1 pt), time chip `12:00` x 148.1–210.6, `Now` x 290.2–344; badge x 16–95.5, headline x 105.5–344 (238.5 pt); `Sunshine 10:09–14:51, 15:11–15:52` (295.3 pt) wraps after the comma; panel 276 pt.
- 360 × 800, 2027-10-31, the second 02:30: `Sunday 31 Oct 2027` (162 pt) + 8 + `02:30 UTC+1` (113 pt) + 8 + `Now` (53.8 pt) = 344.8 pt > 328 pt → `Now` on a second line; the row is 96 pt.
- Inner width 246 pt: `Sunday 21 Dec` + `12:00` + `Now` = 256.4 pt → `Now` on a second line; `Sunday 31 Oct 2027` + `02:30 UTC+1` = 283 pt → the time chip moves down too.
- `Sunshine all day` (143.4 pt) fits beside the badge in a 360 pt window.

**Time tape.** 56 pt (40 pt plus the line height of Small); from its top: strip 4–28 pt (a 1 pt Paper line between runs of different states, 1 pt Outline border); hour ticks 28–34 pt, 1.5 pt Slate; hour labels from 36 pt, Small Slate, centred on their ticks; needle 0–34 pt, 3 pt Ink, with a Sun circle 10 pt across and a 1.5 pt Ink edge centred on its top end, drawn above the needle. Visible ends 6 pt corners. A 328 pt tape shows 4 h 41 min.

**Cards and badge.** First-run hint: text (Secondary), attribution lines (Small), `Got it` row; height 12 + 18 × text lines + 8 + 16 × attribution lines + 8 + 40 + 12 pt. At 360 × 800 (inner 320 pt): text on two lines (`Drag the map or tap a point to place the crosshair.`, `Drag the timeline to change the time.`), attribution on three, 164 pt, y 144–308, `Got it` x 277.3–340, y 256–296. At 732 × 412, L 48 (inner 254 pt): three and four lines, 198 pt; above a one-line-headline panel (268 pt, y 136–404) it takes y 64–128 and scrolls. Attribution card: at 360 × 800 three lines, `Map data: © OpenStreetMap contributors, SRTM |` (273.8 pt), `Map style: © OpenTopoMap (CC-BY-SA)`, `Elevation: © Mapterhorn and its sources`, 64 pt (y 144–208); at 732 × 412, L 48 four lines (`Map data: © OpenStreetMap contributors,`, `SRTM |`, …), 80 pt; compact windows at least 536 pt wide (inner 496 pt) fit the first line (495.3 pt), 48 pt. Draft 0.7 gave the links in these lines no touch minimum; for UI-45's 24 × 24 pt, lines that hold links need 24 pt from one to the next (16 pt lines, 8 pt between them), which makes the three-line card 80 pt and the hint at 360 × 800 180 pt (y 182–362 below the offline notice, still above y 376). State badge: fully rounded pill 28 pt tall, Badge role, `Unknown` plus 10 pt each side (79.5 pt); `Unknown` with a 1 pt Ink outline.

**Narrow windows.** 360 pt compact: row 1 x 8–352 (pill x 8–296, 288 pt, 232 pt for the coordinates; Settings x 304–352); toggle x 8–352, segments 170 pt (344 pt less two 1.5 pt outlines and a 1 pt separator, halved). Coordinates of 46.6863° N, 7.8632° E: `46.6863° N, 7.8632° E` 154.7 pt, degrees, minutes, seconds about 181 pt, `Swiss grid LV95` 138.0 pt. `Sun & shade` wraps only in a toggle narrower than 196.4 pt, so never in the wide layout (Wr ≥ 240 pt); segments are 138 pt at 640 × 360 (Wr 280) and 128 pt at 600 × 960 (Wr 260), and both labels stay on one line.

**Pages.** Top bar 64 pt, 4 pt padding left and right, a 1 pt Rule line under it; `arrow_back` 48 pt target, title 4 pt after it in Title. Content padding 16 pt, width min(600, w − L − R − 32) pt, centred above 632 pt (360 × 800: x 16–344; 1280 × 800: x 340–940). Settings: section names in Heading with 24 pt above and 8 pt below, other items 8 pt apart; choice entries label Body over value Secondary Slate; link entries with `chevron_right`, `Offline maps` with `download_for_offline`. Choice dialog rows: radio button, 16 pt, option in Body. Custom resolution: the two slider entries 16 pt apart. Offline page: items 16 pt apart; `delete` icon; delete confirmation with text buttons `Cancel` (Ink) and `Delete` (Here) at its bottom right. Search page: top bar 64 pt, back arrow 4 pt from the left, the field to 8 pt from the right edge with 8 pt above and below, clear button `close`; notices and `No places found` 16 / 8 pt padding in Secondary Slate; entries at least 56 pt tall, title Body 600 over Secondary Slate, distance Value Slate at least 8 pt from the texts; attribution line Small Slate.

**Controls and icons.** Icons Material Symbols Rounded, weight 500, fill 0, grade 0, 24 pt unless stated: back `arrow_back`, clear `close`, delete `delete`, details `expand_more`/`expand_less`, link entries `chevron_right`, `Offline maps` `download_for_offline`, search pill `search` 20 pt, attribution `info` 20 pt.

| Control | Look |
| --- | --- |
| Date chip, time chip | Paper, 1.5 pt Ink outline, 10 pt corners, Label, 40 pt tall (48 pt to touch), padding 12 pt |
| `Now` | Mist, no outline, 10 pt corners, Label, 40 pt tall, padding 12 pt |
| Primary buttons | Sun, Label Ink, 1.5 pt Ink outline, 10 pt corners; `Download visible area` 52 pt tall, padding 16 pt; `Got it` 40 pt tall, padding 12 pt |
| Outlined buttons | Paper, 1.5 pt Ink outline, Label, 10 pt corners, 48 pt tall, padding 16 pt |
| Text buttons | no fill, Label |
| Disabled buttons | Mist, no outline, Slate text |
| Switch | on: Ink track, Sun thumb; off: Paper track, 2 pt Outline edge, Outline thumb |
| Slider | active track Ink 4 pt, inactive Outline 2 pt, thumb an Ink circle 20 pt |
| Radio button | selected: Ink ring with an Ink dot; unselected: Outline ring |
| Search field | single line, Mist, 10 pt corners, 48 pt tall, Body, placeholder Body Slate |
| Dialogs | Paper, title Heading, text Body |

Pressed: Mist at 50 % (#80EEF1F4) over the fill (UI-38 now asks for the platform's pressed feedback). Focus: a 2 pt Ink ring 2 pt outside the edge, following its corners, with a 2 pt Paper ring outside it, so that one of the two rings contrasts with any fill and background.

**Motion.** Details 200 ms; tap to centre and double-tap zoom 300 ms; page transitions the platform's default within 100 ms; the waiting pulse: opacity 100 % to 30 % and back, 500 ms each way; under reduce motion a steady 60 % opacity.

### C.8 A recommended order and way of working (informative)

One way to meet section 9, from web generation 1 (23 h, 23 subagents). Section 9 binds only its invariants (9.3); the agent can change the order, the split, the names and the way of working below.

**Order.** Each step is one OpenSpec change, proposed, applied, verified and archived. Step 2 writes every requirement and scenario; the changes of the later steps change none, set `skip_specs: true` in their `.openspec.yaml` and are archived without spec updates. The first generation does the calculations first, as the cases check them without a map, a screen or a device.

| # | Step | Delivers | Done when |
| --- | --- | --- | --- |
| 0 | Phase 1 (9.9) | What the agent checked, and its questions for the product owner, in one message | The product owner has answered and given the go |
| 1 | Setup with `spec-driven-setup` | The OpenSpec scaffold, CI, the local check script, the roadmap and the instructions for agents | The setup's own check passes |
| 2 | `add-specs` | The requirements and scenarios of every rule, for all three platforms (TEST-3); `openspec/STEPS.md` | Strict validation and the rule check of TEST-2 pass |
| 3 | `add-test-harness` | A generator of the scenarios' runnable copies and the scenario check (TEST-1), the rule check, the lock of TEST-5, the report check of TEST-7, the CI list of trust-critical files and changed scenarios that a pull request touches, the website's case runner | The three self-tests of 9.3 pass |
| 4 | `web-calculations` | Sun, time, elevation, horizon, sunshine at a point, coordinates and LV95 (2, 3.2–3.6, 3.10) | Every case of these kinds passes |
| 5 | `web-map-and-time` | The map, the crosshair, time selection, the sun panel and the sun line (3.1–3.6, 4) | Their scenarios pass |
| 6 | `web-overlay` | `Sun & shade` (3.7) | Its cases and scenarios pass, and so do the CI timing tests of PERF-1 |
| 7 | `web-location-search-settings` | My location, place search, settings, About and debug info (3.9–3.11) | Their scenarios pass |
| 8 | Review and documents | A review by an agent with a fresh context, the fixes, the documents of PROJ-12 | Every point of 9.6 holds, apart from the open pull request |

A spec probe does steps 0 to 4, with the scenarios checked and the website's step definitions written against a stub, and stops (9.3). Web probe 1 took 2 h 11 min after the go and cost $166. Its timed steps: setup and vocabulary 14 min, scenario writing 24 min, checking 12 min, calculations and cases 25 min, step definitions 30 min, consolidation and report 22 min. Web probe 2, on draft 0.9, took about 4 h 50 min and cost $125: about 1 h for the spec work, and about 3 h for runs of the whole suite against the stub (85 min locally, 1 h 36 min in CI), which 9.3 no longer asks for. A later generation skips steps 1 to 3, which `main` already holds, adds its platform's part of the harness, and does steps 4 to 8 for its platform, with the offline regions of 3.8 for an app.

**Way of working.**

- Plan before building: how to split the work, in which order, and how to check each part.
- A team of subagents with different roles: for example an architect, implementers, a test author, a tester and a reviewer with a fresh context.
- Scenarios checked before any app code by agents that did not write them, for example two per group of capabilities. In web generation 1 three checkers fixed 31 scenario defects and found 4 of the 14 gaps that change what a user sees; phase 1, the scenario authors and the checkers together found 61 % of all findings for 22 % of the cost, which is why a probe stops after them. In web probe 1, eight checkers fixed 85 scenario defects and found the most important ones, such as scenarios that a correct app would fail; in web probe 2 the checkers found 105 defects, about 55 of them in scenarios that a correct app would fail.
- OpenSpec 2.2.0's strict validation rejects a requirement text over 500 characters, so a long rule becomes several requirements (TEST-2).
- `openspec/STEPS.md` defines how simulated time passes while the app's own limits hold work back (TEST-6) before the first step definition is written. Web generation 1 lost about 4 h to this question.
- Small contexts: 82 % of web generation 1's spend re-read or re-wrote context. A wait of more than about 5 minutes lets the prompt cache expire, so an agent that waits for a 30–70 min suite pays for its whole context again. Implementers run the scenarios of their task, which take minutes; fixes go to fresh, small agents.
- Full suites in the background or on CI: the functional tests in parallel shards, the timing tests in one serial job. A full web run took 29–38 min; with 4 shards its functional part would take about 10 min.
- Each agent with its own ports and scratch folders, and no reuse of a running preview server: agents collided on test-server ports, a shared scratch folder was overwritten, and a reused `vite preview` served old builds.
- An orchestrator that compacts or restarts its context at step boundaries and keeps a wake-up for each background run; in web generation 1 it ended its turn while a run went on, and the product owner had to nudge it three times.
- Time to fix what the review and the stability runs find. The first full series found most of what repeated runs found (4 app bugs and 3 harness bugs); later series found mainly measurement noise.
- Long series and mutation testing run detached and incrementally, so that a restart of the machine does not lose them: two container restarts cut a series and a mutation run. Mutation testing found no gap in the spec.
- Each finding marked, when it is logged, as a contradiction, an everyday gap or a decision of the agent (PROJ-6), so that the report needs no later sorting, and checked by an agent with a fresh context before the report: web probe 2 marked 7 contradictions and 14 gaps, of which such a check kept 1 contradiction and no everyday gap.
- Web Workers do not see Playwright's simulated clock (TEST-6); web probe 2 therefore timed every rule on the main thread.
