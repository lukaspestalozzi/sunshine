---
title: "Architecture of Sunshine"
template: arch-spine
version: 1.5.0
status: final
created: "2026-12-25"
updated: "2027-01-01"
sources:
  - spec/SPEC.md
  - _bmad-output/initiative-sunshine/prd-sunshine/prd-sunshine.md
  - _bmad-output/initiative-sunshine/tech-evaluation-stack/tech-evaluation-stack.md
  - _bmad-output/initiative-sunshine/ux-system-sunshine/DESIGN.md
---

# Architecture of Sunshine

## Table of Contents

- [Context and inherited invariants](#context-and-inherited-invariants)
- [Design paradigm and boundaries](#design-paradigm-and-boundaries)
- [Invariants and decisions](#invariants-and-decisions)
- [Consistency conventions](#consistency-conventions)
- [Stack](#stack)
- [Structural seed and operations](#structural-seed-and-operations)
- [Contract index](#contract-index)
- [Capability map](#capability-map)
- [Explicitly deferred decisions](#explicitly-deferred-decisions)

## Context and inherited invariants

This document fixes what the epics must agree on, and leaves the rest to them. It builds on Q's decision for [one web app in a small native shell](../tech-evaluation-stack/tech-evaluation-stack.md#decision).

The eight [invariants of the plan](../prd-sunshine/prd-sunshine.md#invariants) (INV-1 to INV-8) apply. These shape the architecture most:

| Rule | What it forces |
| --- | --- |
| Approved cases (INV-2) | The calculation code that ships is the code that the cases test (AD-5). |
| Never in the way (INV-3), and the 100 ms condition of E01 | Heavy work runs beside the user interface (AD-8). |
| Free servers (INV-4), private position (INV-5) | One place sends every request (AD-4). |
| Honest results (INV-1) | "Loading" and "unknown" are values of their own (AD-9). |

## Design paradigm and boundaries

A pure core, with everything that touches the outside behind one port. The app is a set of web files. A shell carries the same files on each phone.

```mermaid
flowchart TD
  subgraph app["The app: one set of web files, TypeScript"]
    ui["ui: screens, map, panel"] --> state["state: what the user chose, what is known"]
    state --> work["work: background workers"]
    work --> core["core: sun, terrain, horizon, time"]
    state --> core
    state --> port["platform: the port"]
    work --> port
  end
  port --> web["website: browser"]
  port --> android["Android shell, Kotlin"]
  port --> ios["iPhone shell, Swift"]
```

An arrow means "uses". Nothing points back: `core` knows nothing of the browser, the map or the phone.

| Part | Owns | Never does |
| --- | --- | --- |
| `core` | All formulas of section 2 of the spec, coordinate formats, tile lists | Read a clock, a file or the network |
| `work` | Workers that compute horizons, sun periods and overlays | Touch the screen |
| `state` | Selected location, time and day, settings, results | Draw |
| `ui` | Screens, MapLibre, everything the user sees | Calculate |
| `platform` | The port and its website version | Decide what the app does |
| Shells | Requests, tile storage, downloads, position, stored data, permissions, back, start and return | Calculate, or show screens of their own, except the platform's date and clock pickers (INFO-4) |

## Invariants and decisions

### AD-1 — One app, delivered three times

- **Binds:** all
- **Prevents:** three versions that drift apart (INV-7).
- **Rule:** The build makes one set of web files. The shells pack that set unchanged. Code outside `platform` asks the port what the platform can do, such as "has offline maps", and never which platform it is.
- [ADOPTED] by Q's stack decision.

### AD-2 — Our own shells, without Capacitor

- **Binds:** E01, E06, E07
- **Prevents:** a framework that dictates the Xcode version and still leaves the hard parts to us.
- **Rule:** Each shell is a native app with one web view, written in Kotlin or Swift against the system's own interfaces.
- **Rule:** On Android the app needs web view 124 or newer. On an older one it says so instead of showing the map, because the older ones can't pass tiles to the page as bytes.
- **Why:** The spec rules out Google Play services for the position (ANDROID-3) and asks for our own tile storage, request limits and background downloads. Those would be our own code under Capacitor too. Capacitor 9 needs Xcode 27, and GitHub's Macs with it were often not available in December 2026. Maintenance of Capacitor 8 ends in May 2027. The price is a bridge between page and shell that we write and test ourselves.

### AD-3 — One port to the outside

- **Binds:** all
- **Prevents:** each epic building its own way to the phone.
- **Rule:** `app/src/platform/port.ts` is the only way from the app to the network, to stored data, to the position and to the system. An epic extends the port and changes no existing entry without naming the epics that use it. One set of contract tests runs against the website version and both shells.

### AD-4 — One gate for every request

- **Binds:** E01, E03, E04, E05, E07, E09
- **Prevents:** two features that each keep the limits and break them together (INV-4), and a request that leaks the position (INV-5).
- **Rule:** Each platform has one gate that sends every request and applies NETW-1 to NETW-9. On the website the gate is part of `platform`, one per tab. In the apps it is native and also owns the tile storage. MapLibre gets its tiles from the gate too. The gate answers a tile request with the tile and where it came from (the network or the storage), "not published" or "unavailable", and nothing else. It answers a search with the text that Photon sent, or with "unavailable".
- **Rule:** A content security policy enforces the gate. It allows the website the four servers of SRC-1 and allows the page in the apps no server at all.
- **Why native in the apps:** a download goes on after the system has stopped the page.
- **Rule:** In the apps, each kind of tile (OpenTopoMap, elevation, winter map, ski routes) has one SQLite database, outside every backup, and REG-7 limits its size. Every change to it is a single statement, so a failure on the way (damage, a full phone) leaves a storage that works. A tile that a region uses carries a mark there and never makes room for others.
- **Rule:** The list of the regions is a file of its own beside these databases, outside every backup too. It holds each region's name, area, day and ranges of tiles. Whether a region is complete follows from the tiles that are stored, so that a damaged storage leads to a new download and never to a wrong "complete".
- **Rule:** The gate has a second line for downloads, with limits of its own (NETW-4), and one pause for each server that holds both lines (NETW-9). There is one download, in the shell. What the system offers for work in the background only keeps the app alive for it.

### AD-5 — Calculations exist once

- **Binds:** E01, E03, E04, E07
- **Prevents:** different sun times on different platforms (INV-2, INV-7).
- **Rule:** Every calculation with terrain, sun, time or coordinates is a pure function in `core`. Kotlin and Swift code calculates none of it. For a download, `core` works out the ranges of tiles and the shell only fetches them.
- **Rule:** The approved cases run on the built files in the engines of Chrome, Safari and Firefox at every change, and in both shells' web views before an epic ends.

### AD-6 — Heights never pass through a canvas

- **Binds:** E01, E03, E04
- **Prevents:** wrong heights that nobody notices. Some browsers change the pixels that a page reads back from a canvas, to stop tracking. A height is made of exact pixel values.
- **Rule:** One WebAssembly decoder reads every elevation tile, on every platform.
- **Why it costs nothing:** on 60 of the pinned tiles, on the cloud server in Chromium, the decoder took 7.4 ms a tile and the canvas 7.9 ms, with the same result for every pixel.

### AD-7 — No shared memory between workers

- **Binds:** E03, E04
- **Prevents:** a design that works on one platform only. Shared memory needs special headers from the web host, which GitHub Pages can't send, and I found no reliable source that Android's web view supports it.
- **Rule:** The app works without `SharedArrayBuffer`. A worker holds its own copy of the terrain it needs.
- **Rule:** On a phone, all decoded heights together take at most 256 MiB (BUDGET-6): 128 MiB in the worker for horizons, 16 MiB for the height at the crosshair, and about 70 MiB (128 tiles in 16 bits) in the worker for the overlay. In a larger window the overlay keeps up to 512 tiles, about 280 MiB, and computes a view that needs more in parts. Days that are kept take at most 128 MiB more (set in E04).

### AD-8 — The main thread only draws

- **Binds:** all
- **Prevents:** pauses while a finger moves the map (INV-3, BUDGET-3).
- **Rule:** No piece of the app's own work on the main thread takes longer than 50 ms on Q's phone. Decoding, horizons and overlays run in workers. The sun periods of one place are the exception: from a finished horizon they take 1 to 3 ms, so they stay on the main thread and follow the date without a message to a worker (measured in E03).
- **Rule:** Every job carries the input it belongs to. `state` drops an answer whose input is no longer current.
- **Rule:** The app measures the longest time between two frames itself, as the trial did. E01's first story shows that number on the map, so that Q's phone tests the condition of 100 ms before much is built on it.

### AD-9 — "Loading" and "unknown" are values

- **Binds:** all
- **Prevents:** a missing height that turns into 0 m, or an old result under a new place (INV-1).
- **Rule:** Each result in `state` is one of three things: loading, unknown with its reason, or known with its value. No function returns 0, an empty list or nothing in place of "unknown".

### AD-10 — Only the settings go into a backup

- **Binds:** E01, E02, E05, E06, E07
- **Prevents:** saved places and the user's position in a backup (PRIVACY-3), and data that the system throws away with the web view's own storage (KEEP-1).
- **Rule:** The port has three boxes: one for the settings, which backups include; one for the snapshot of the page (AD-11), whose last view is often the user's position; and one for places and searches. Backups include neither of the last two. In the apps all are native storage, and the page keeps nothing in the web view. Settings and snapshot are there before the first frame of the map (STATE-4). The box for places is a database of its own: SQLite in the apps, beside the ones for the tiles, and IndexedDB on the website. The page reads all saved places from it when the search first opens, and matches them itself. A storage that fails holds nothing up; the search then works without it. On the website, every stored name starts with `sunshine2:`, because the old website uses the same storage and its values must not be read by mistake.

### AD-11 — The shell decides what a launch is

- **Binds:** E01 and every epic that adds a page
- **Prevents:** a lost view after the system stopped the app, or an old view after a real launch (VIEW-4, VIEW-5).
- **Rule:** The page hands the shell a snapshot of its state when the map comes to rest and after every other change. At the start the shell says whether it is a launch and hands back the last snapshot in both cases. After a launch the page takes only the view from it (VIEW-5) and leaves the card closed (STATE-3). A crash of the web view counts as a return with the last snapshot, not as a launch.

### AD-12 — The overlay is a layer of the map

- **Binds:** E04
- **Prevents:** a shade that lags behind the terrain while the map moves (OVL-5), and a computation for every change of its look.
- **Rule:** The map draws the overlay itself, in the same frame, from the state of each cell (sun, shade or unknown). Opacity, colours and hatching are added while it draws, so they compute nothing.
- **Rule:** A worker of its own computes one time after the other, along one ray for each cell. `state` decides which time is next and keeps the finished ones.

### AD-13 — The page decides what happens with a position

- **Binds:** E06
- **Prevents:** three platforms that treat a position differently (INV-7), and one that is asked for or kept without need (INV-5).
- **Rule:** The port says what access there is, asks for it, and gives positions as the platform reports them: latitude, longitude, accuracy and age. `state` alone decides which one counts, how long it is fresh, and when the map moves.
- **Rule:** The page asks for positions only while the map is visible, and a shell gives none while its app isn't in front, whatever the page has asked for. No part writes a position to a log, and only the snapshot (AD-10) holds one, as the last view.
- **Rule:** The dot is a layer of the map, as the overlay is (AD-12), so that both move in the same frame.

### AD-14 — The page knows where the winter map and the ski routes end

- **Binds:** E09
- **Prevents:** white areas that look like a map without anything on it (INV-1), and requests for pictures that the server doesn't have (INV-4).
- **Why:** swisstopo's server answers with a white picture beyond its map, and no list says where that begins. White can't be told from a map either, because fields and lakes are white on it, too. Of the ski routes, an empty picture can mean that there is no route or that nothing is known.
- **Rule:** `app/src/core/winter-area.ts` holds the outline of the map for each group of tile zooms, as measured on the server, and the tiles that lie wholly inside the border. `core` answers from it alone: what a tile shows, and whether there is a picture of a place. The page asks for no tile beyond the outline and cuts those on it, so that Fog shows there. `app/src/core/ski-routes-area.ts` does the same for the ski routes, where the hatching takes the place of Fog.
- **Rule:** From the bottom up, the map draws: the stored images of OpenTopoMap, OpenTopoMap, the winter map, its finer images inside the border, sun and shade, the ski routes, the position. Of both maps, only the chosen one is visible and loads, and the ski routes load only while they are on. The stored images show under the winter map only while an app is offline.
- **Rule:** The shells know swisstopo as a third server with limits of its own, which the winter map and the ski routes share. Each of the two has a database of its own and no part in the regions.

## Consistency conventions

| Concern | Convention |
| --- | --- |
| Names | The nouns of the [plan](../prd-sunshine/prd-sunshine.md#shared-nouns-and-seams), in code too: `selectedLocation`, `horizon`, `overlay` |
| Units | Degrees, metres, and instants as milliseconds since 1970 in UTC. A name says so when it holds anything else. |
| Time zone | Comes from the port as an IANA name. Only `core` turns instants into wall-clock times. |
| Tiles | Source, zoom, x and y, in this order |
| Failures | Expected ones (no network, 404, no permission) are values. Anything else is a bug, stops loudly and is never swallowed. |
| Look | Colours, sizes and type come from DESIGN.md through one file of CSS variables |
| Texts | All in one file, in the words of the spec and the design |
| Tests | Named after the rule they check, such as `VIEW-7` |
| Version | One number in `app/package.json`, below 1.0.0, read by both shells |
| Libraries | Free licences only, exact versions, each listed in the licence notices (CFG-3) |

## Stack

Read from the registries on 25 December 2026. E01 pins the exact versions.

| Name | Version | Used for |
| --- | --- | --- |
| TypeScript | 7.1.2 | the app |
| MapLibre GL JS | 6.23.1 | the map |
| Preact, with Signals | 11.3.0, 2.12.0 | the screens |
| Vite | 8.4.6 | the build |
| @jsquash/webp | 1.5.0 | reading elevation tiles |
| Vitest | 5.1.2 | tests of `core` and `state` |
| Playwright | 1.66.1 | tests in Chromium, WebKit and Firefox |
| Node.js | 26 (long-term support) | tools |
| Kotlin, Android Gradle plugin, AndroidX WebKit | 2.5.0, 9.5.3, 1.18.0 | the Android shell |
| WorkManager | 2.12.0 | downloads in the background on Android 10 to 13 |
| Android's job scheduler | part of Android | downloads in the background from Android 14 on: since Android 16, WorkManager gets only about 20 minutes in an hour |
| Xcode | 26.6 | the iPhone shell |

Preact, because it is small and Signals change only the parts of the screen whose value changed, which suits values that follow every frame. React or Svelte would work as well. [ASSUMPTION: no measured difference.]

## Structural seed and operations

```text
app/        the web app: src/core, src/work, src/state, src/ui, src/platform
android/    the Android shell
ios/        the iPhone shell
spec/       the spec, the cases and the pinned tiles
```

**Tests**

| When | What runs |
| --- | --- |
| Every push | Types, tests of `core` and `state`, all approved cases, the app in the three browser engines with the pinned tiles |
| Every story that touches a shell | The app on a simulated Android phone and in the iPhone simulator |
| Before an epic ends | The cases in both shells' web views, and Q's phone for speed and feel |

Tests send no request to the real servers.

**What Q gets for each story.** A link to the website, a link to the Android app when the story touches it, and pictures or a recording from the iPhone simulator.

Q decided the first two on 26 December 2026.

| | How it gets there |
| --- | --- |
| Website (OQ-2) | GitHub Pages at `/sunshine/`. Every pull request is tested. A push to `main` is tested again and then published by the same workflow. `/sunshine/next/`, the address before the work came to `main` on 29 December 2026, sends its visitors there. |
| Android (OQ-3) | A download link beside the website, `/sunshine/sunshine.apk`. The app is called `Sunshine`, has the id `com.sunshine.app` (ANDROID-1) and replaces the old app, which Q uninstalls once. One fixed test key in the repository signs it, so that each version installs over the last. |
| iPhone (OQ-3) | GitHub's hosted Macs build the app and run it in the simulator. No Apple account, as Q decided on 24 December. |

The fixed test key is public, like the repository. Anyone could sign an app with it, so it is replaced before a public release (ANDROID-1).

**Cost.** Nothing: GitHub is free for public repositories, and the four servers are free.

**Measuring the OKRs.** The speed of an answer and of the shade is measured in the app and shown in the debug box (CFG-4). Nothing leaves the device (PRIVACY-1).

## Contract index

| Contract | Status | Owning epic | Path |
| --- | --- | --- | --- |
| Port to the platform | to be written | E01, extended by E02, E03 and E05 to E07 | `app/src/platform/port.ts` |
| Page and shell: the messages between them | to be written | E01 | `app/src/platform/shell.ts` |
| Results: loading, unknown, known | to be written | E01 | `app/src/state/result.ts` |
| Tile ranges of a region | to be written | E07 | `app/src/core/region.ts` |

## Capability map

| Epic | Lives in | Governed by |
| --- | --- | --- |
| E01 Map and height | all parts, both shells | AD-1 to AD-9, AD-11 |
| E02 Settings and debug | `state`, `ui`, both shells for storage | AD-3, AD-10, AD-11 |
| E03 Sun at one place | `core`, `work`, `state`, `ui`, both shells for the time zone and the pickers | AD-3 to AD-9, AD-11 |
| E04 Sun and shade map | `core`, `work`, `state`, `ui` | AD-5 to AD-9, AD-12 |
| E05 Place search | `core`, `state`, `ui`, both shells for the gate, the database and the keyboard | AD-3, AD-4, AD-5, AD-10, AD-11 |
| E06 My location | `core`, `state`, `ui`, both shells for the position and the snapshot | AD-3, AD-9, AD-10, AD-11, AD-13 |
| E07 Offline maps | both shells, `core` for the ranges of tiles and the names, `state` and `ui` for the page | AD-3, AD-4, AD-5, AD-10, AD-11 |
| E08 Slope | `core`, `state`, `ui` | AD-5, AD-8, AD-9 |
| E09 Swiss winter map | `core` for the outlines, `state` and `ui`, both shells for the third server | AD-3, AD-4, AD-5, AD-12, AD-14 |

## Explicitly deferred decisions

None is left. E04 settled the last two on 28 December 2026: AD-7 holds the bound for the memory, and AD-12 says how the overlay is drawn and computed.
