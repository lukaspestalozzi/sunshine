# Sunshine

Sunshine shows where and when the sun actually shines, with mountains and valleys taken into
account. It is built for hikers planning trips in the Alps.

Most sun apps give the astronomical sunrise, which assumes a flat horizon. In a valley the sun
may appear hours later. Sunshine traces the real terrain horizon from elevation data and tells you
when the sun clears it.

## What is here

The app shows a topographic map with a crosshair. For the point under the crosshair it says whether the sun
shines there, until when, and in which periods of the day. A switch lays sun and shade over the whole map.
Drag the sun to change the time, or pick any day from 2000 to 2100. Mountains up to 150 km away count.

In Switzerland, the map can also be swisstopo's winter map, and the ski routes of swisstopo and the Swiss Alpine
Club can lie over either map.

You can search for a place or let the app go to where you are. The phone apps keep the tiles they have
fetched and can download an area, so that they work there without a network. The settings offer three
formats for the coordinates, among them the Swiss grid. Four switches under `Debug` show how smoothly the
map moves, how long the calculations take, where the height tiles come from, how far the overlay of the
day is, and how well the overlay agrees with the calculation for single points.

The website is at <https://lukaspestalozzi.github.io/sunshine/>. The Android app is a trial version: the key
that signs it is public in this repository. The iPhone app runs only in Apple's simulator so far.

| Path | What |
|------|------|
| `app/` | The app: one set of web files for the website and for both phones. |
| `android/`, `ios/` | The phone apps around it. They ask the map server for the tiles. |
| `spec/SPEC.md` | What Sunshine does and the limits it works within. |
| `spec/cases/` | The approved test cases of the calculations with their expected values. Its README defines the format. |
| `spec/testdata/` | The elevation tiles that the cases read, with their `ATTRIBUTION.md`; `SETS.md` defines the tile sets. |
| `_bmad/` | BMad's settings and scripts. `_bmad/custom/rules.toml` points every BMad agent at the specification. |
| `_bmad-output/` | The plans and tickets that BMad writes. |
| `.claude/skills/` | The BMad skills for Claude Code, version 7.3.0. |
| `skills-lock.json` | The exact commit each skill comes from. |

## Building and testing

The app needs Node 26 and pnpm:

```
pnpm --dir app install
pnpm --dir app build
pnpm --dir app types
pnpm --dir app unit
pnpm --dir app browser --project=chromium
pnpm --dir app browser:alone --project=chromium
```

The phone apps include `app/dist`, so build the app first. For Android you need Java 21 and the Android
SDK; `android/phone.sh` starts a simulated phone:

```
android/gradlew -p android :app:assembleRelease
android/phone.sh start "android-37.2;aosp_atd"
node app/tests/tile-server.ts &
android/gradlew -p android :app:connectedCheckedAndroidTest \
  -Pandroid.testInstrumentationRunnerArguments.notClass=com.sunshine.app.OldWebViewTest,com.sunshine.app.LocationTest,com.sunshine.app.NoticeTest
android/gradlew -p android :app:connectedCheckedAndroidTest \
  -Pandroid.testInstrumentationRunnerArguments.class=com.sunshine.app.LocationTest,com.sunshine.app.NoticeTest \
  -Pandroid.testInstrumentationRunnerArguments.clearPackageData=true
android/restarts.sh android/app/build/outputs/apk/checked/app-checked.apk
```

`LocationTest` and `NoticeTest` need a phone that forgets the app before each test. `OldWebViewTest` passes
only on a phone whose web view is too old for the app, such as Android 11 as it was delivered; `build.yml`
has the phones and the groups of tests that run for a pull request.

For the iPhone you need Xcode 26 and XcodeGen, which writes the Xcode project from `ios/project.yml`.
`.github/workflows/build.yml` runs all tests for every pull request and for every push to `main`. When those
of the website and the Android app pass on `main`, it publishes both. The iPhone's tests can wait long for a
Mac, so publishing doesn't wait for them.

## Working with BMad

[BMad](https://docs.bmad-method.org/) needs Node 22 and [uv](https://docs.astral.sh/uv/). Open Claude
Code in this folder and type `/bmad` to ask what to do next.

`npx bmad-method status` shows what is installed. The skills are pinned to the tag `v7.3.0`. To move to
another version, run this with the new tag, then `/bmad setup`:

```
npx bmad-method install -m core-tools#v7.3.0,method#v7.3.0 -t claude-code -y
```

## Earlier versions

Sunshine was built three times before, and git's history keeps it all: the first Android app (tag `v1-final`),
a website generated from the specification (tag `v2-final`), and a website, an Android app and an iPhone app
generated from later drafts of it (commit `912b21e`). This version was built anew.

## Data sources

- Map: © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, SRTM | Map style:
  © [OpenTopoMap](https://opentopomap.org) (CC-BY-SA).
- Swiss winter map: © [swisstopo](https://www.swisstopo.admin.ch).
- Ski routes: © [swisstopo](https://www.swisstopo.admin.ch), [Swiss Alpine Club SAC](https://www.sac-cas.ch).
- Elevation: © [Mapterhorn and its sources](https://mapterhorn.com/attribution/).
- Search: [Photon](https://photon.komoot.io/) by komoot, on © OpenStreetMap contributors' data.
- Icons: Material Symbols (Apache License 2.0).

SRC-2 of the specification gives the exact attribution texts.

## Licence

Sunshine is licensed under the Apache License, Version 2.0 (SPDX: `Apache-2.0`). See
[`LICENSE`](LICENSE) for the full text and [`NOTICE`](NOTICE). Commits before the one titled
"chore(license): relicense under Apache-2.0" were published under the GNU General Public
License, version 3 or later.

The map and elevation data and the icons keep their own licences (see "Data sources").
