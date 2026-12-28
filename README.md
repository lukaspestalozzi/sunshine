# Sunshine

Sunshine shows where and when the sun actually shines, with mountains and valleys taken into
account. It is built for hikers planning trips in the Alps.

Most sun apps give the astronomical sunrise, which assumes a flat horizon. In a valley the sun
may appear hours later. Sunshine traces the real terrain horizon from elevation data and tells you
when the sun clears it.

## What is here

This branch restarts the work from the specification. So far the app says for one place, the point under
the crosshair of its map, whether the sun shines there, until when, and in which periods of the day. It
counts the mountains up to 150 km away. Drag the sun to choose the time, or pick any day from 2000 to 2100.
What is missing is the picture of sun and shade on the map itself.

The settings offer three formats for the coordinates, among them the Swiss grid. The phone apps keep the
tiles and work without network where you have been before; the settings limit and clear them. Two switches
under `Debug` show how smoothly the map moves, how long the calculations take and where the height tiles
come from.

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
android/gradlew -p android :app:connectedCheckedAndroidTest
android/restarts.sh android/app/build/outputs/apk/checked/app-checked.apk
```

For the iPhone you need Xcode 26 and XcodeGen, which writes the Xcode project from `ios/project.yml`.
`.github/workflows/build.yml` runs all tests at every push. When those of the website and the Android app
pass, it publishes both. The iPhone's tests can wait long for a Mac, so publishing doesn't wait for them.

## Working with BMad

[BMad](https://docs.bmad-method.org/) needs Node 22 and [uv](https://docs.astral.sh/uv/). Open Claude
Code in this folder and type `/bmad` to ask what to do next.

`npx bmad-method status` shows what is installed. The skills are pinned to the tag `v7.3.0`. To move to
another version, run this with the new tag, then `/bmad setup`:

```
npx bmad-method install -m core-tools#v7.3.0,method#v7.3.0 -t claude-code -y
```

## Data sources

- Map: © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, SRTM | Map style:
  © [OpenTopoMap](https://opentopomap.org) (CC-BY-SA).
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
