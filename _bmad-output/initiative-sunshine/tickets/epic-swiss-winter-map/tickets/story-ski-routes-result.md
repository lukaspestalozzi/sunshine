---
title: "Ski routes"
ticket: 2
status: built
interactive: true
review: high
baseline_revision: "cd376250"
---

# Result: Ski routes

The card `Map` has a switch `Ski routes` under the two maps. It lays the ski routes of swisstopo and the SAC over either map, above sun and shade. Where nothing is known of them, or a tile failed, the map is hatched and a notice says why. The phones keep the tiles that were looked at. Version 0.18.0.

The story began with a second layer, the slopes over 30°. Q dropped it while it was built, and nothing of it is left in the app.

## Verification & AC Proof

Paths of tests: B = `app/tests/browser/ski-routes.spec.ts`, W = `app/tests/browser/winter-map.spec.ts`, U = `app/tests/unit/`, A = `android/app/src/androidTest/java/com/sunshine/app/`, I = `ios/`. Paths of code are below `app/src/`. Run on 1 January 2027 on the developer's computer: all unit tests, the type check, and every browser test in Chromium. The tests of the gate and the storage also ran there, for Android in Robolectric and for the iPhone with Swift on Linux. Pull request 75 shows all tests in three engines and on the phones. Nobody waits for the iPhone's own tests, which need GitHub's Mac.

| ID | Implementation | Executed Test / Command | Observed Result |
| --- | --- | --- | --- |
| E09-REQ-02, E09-REQ-03, E09-REQ-15, OKR-1 | `ui/MapLayers.tsx`, `ui/MapView.tsx` | B "the switch shows the ski routes at once, and everything else stays"; A`OfflineTest` and I`MapUITests` "the Swiss winter map and the ski routes are there after a restart without a network" | Passed in the browser; the phones: see pull request 75 |
| E09-REQ-02, INV-6, VIEW-2 | `ui/Switch.tsx` | W "the card works with the keyboard, Escape closes it, and a screen reader hears it"; `pages.spec.ts` in all windows and text sizes | Passed |
| E09-REQ-04 | `state/settings.ts` | B "the ski routes are there after a restart"; U`settings.test.ts` | Passed |
| E09-REQ-08 | `state/maps.ts`, `ui/texts.ts`, `ui/MapInformation.tsx`, `ui/Sources.tsx` | B "their sources are named while they are on"; W "the texts of the winter map and the ski routes at …"; `settings.spec.ts` for the page | Passed |
| E09-REQ-09 | `ui/MapView.tsx`, `ui/route-tiles.ts` | B "the ski routes lie above sun and shade", "beyond tile zoom 17, the ski routes show enlarged"; pictures with swisstopo's server at Adelboden and Gsteig, with either map, in sun and shade | Passed. The routes and the map can be read, see [20-ski-routes](../../../ux-system-sunshine/mockups/20-ski-routes.png) |
| E09-REQ-12, INV-1 | `core/ski-routes.ts`, `core/ski-routes-area.ts`, `core/outline.ts`, `ui/route-tiles.ts` | U`ski-routes.test.ts`; B "where nothing is known of ski routes the map is hatched …"; pictures with the real server at the eastern edge | Passed, without a request outside the area |
| E09-REQ-13, INV-1 | `ui/route-tiles.ts`, `ui/Notice.tsx` | B "a tile that failed is hatched, and the notice stays until it is there", "ski routes that take more than a second are announced" | Passed |
| E09-REQ-14, INV-4 | `platform/website.ts`, `platform/gate.ts`, `android/…/Sunshine.kt`, `ios/App/Services.swift` | B "the winter map and the ski routes share the limits and the pause of their server"; U`gate.test.ts`; A`GateTest` and I`GateTests` | Passed |
| E09-REQ-16 | `android/…/TileSource.kt`, `android/…/KeptTiles.kt`, `ios/App/TileSource.swift`, `ios/App/KeptTiles.swift` | A`GateTest` "aTileOfSwisstopoIsFreshFor7Days", "noKindTakesRoomFromTheOthers"; A`OfflineTest` "aTileOfSwisstopoComesFromTheNetworkAndThenFromTheStorage"; the same on the iPhone | Passed |
| E09-REQ-17 | `android/…/Regions.kt`, `ios/App/Regions.swift` | A`LoaderTest` and I`LoaderTests` "a region is complete without swisstopo"; `offline-maps.spec.ts` for the text | Passed |
| E09-REQ-19 | `ui/route-tiles.ts` | B "offline, a tile that isn't stored is hatched, and a stored one shows"; A`OfflineTest` and I`MapUITests` "… and missing ski routes are named" | Passed in the browser; the phones: see pull request 75 |
| E09-REQ-20 | `ui/app.css`, DESIGN.md | W "the texts of the winter map and the ski routes at …" (30 windows and text sizes, online, offline and with the card), "the button and the rows of the card can be tapped on 48 pt" | Passed |
| E09-REQ-21 | `ui/tiles.ts`, `ui/route-tiles.ts` | B "no pause over 100 ms while the ski routes move, come and go over the winter map, with sun and shade", at the edge of both areas with new cut tiles in each round | Passed in Chromium |
| INV-5 | `platform/gate.ts`, spec PRIVACY-2 | A`MapTest` "onlyItsServersAreAskedAndTheAppSaysWhoItIs" | See pull request 75 |
| INV-7 | One page for all three apps | The builds and the phones' tests | See pull request 75 |
| INV-8 | SPEC.md draft 0.29, AD-4, AD-14, DESIGN.md | A reviewer compared the code with these documents | No rule of the spec is broken. Seventeen outdated or unclear places in documents and comments, corrected |

## Review

Level high: four reviewers (Opus), each with one angle: control flow, removed behaviour and callers, tests, and the contract with the spec. After the fixes, a fifth one looked at the final change for gaps. All findings were checked before they were fixed.

- **The app:** the reviewers found no defect that a user would notice.
- **The tests:** one point of the iPhone's test lay on the ski route of the tests; the test for pauses showed neither sun and shade nor a tile of the routes; nothing tested that the website puts both kinds of swisstopo behind one gate; the phones had no case with missing routes; the tests' picture maker was slow enough to disturb other tests. All fixed. The fifth reviewer found two tests whose result depended on the time of day, because the line to the sun went over the map or the night left nothing to compute. They now have a fixed time.
- **GitHub's first round:** in WebKit, the stripes of the hatching were far too bright, on the iPhone and in Safari. WebKit gives WebGL the full colour of what is half clear when the picture comes from `transferToImageBitmap`. `createImageBitmap` of the same canvas is right in every engine. Fixed, and measured in WebKit: the stripes have the colour that DESIGN.md gives them.
- **Accepted:** the winter map and the ski routes share the wait after a failed renewal, because they share the server. When the server fails for one kind only, tiles of the other kind that are older than 7 days are renewed later. They show meanwhile.
- **Copilot:** three remarks, none a fault. An old tile that was shown can still be renewed for a few seconds after the switch went off; VIEW-16 says so now. In a small window with large text only the first notice has room, as before; the hatching shows there, too. The server never answers 404 for a tile of the area: for a layer that is gone it answers 400, and then the notice shows.

## Rulings

- Where the ski routes are known was measured on the server, and both kinds of swisstopo's tiles share 900 requests in 60 s. Both were decided while the story was built. The epic's notes give the reasons. Q has to confirm them.
- The hatching for missing routes has no Fog under it, unlike every other unknown, because the map itself is known there.
- The card has no legend for the kinds of lines (solid, dashed, dotted). swisstopo draws them, and no requirement asks for it.
