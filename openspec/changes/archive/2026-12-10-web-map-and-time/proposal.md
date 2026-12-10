# Proposal

## Why

The map, the time selection and the sunshine at the crosshair are what a hiker uses first (spec
3.1–3.6, section 4). The step definitions exist and judge them; the calculations exist. This
change connects them into the user interface so that the map, time and sun scenarios can pass and
the app shows REF-60 (spec 9.6).

## What Changes

- Map: own renderer (canvas tiles, SVG marks), camera, gestures, tile loading with the network
  etiquette, the floating layout, attribution card, crosshair, scale, coordinates.
- Time: date field, clock dialog, `Now`, step and zoom controls, the time tape, the sun panel,
  headline, badge, sun line, details, the altitude, horizon and sun-period wiring on the engine
  worker, and the debug `Memory` line's decoded tiles.
- The B.9 and REF-60 acceptance checks: the headline reads `Sunshine 10:09–14:51, 15:11–15:52`
  at 46.6863° N, 7.8632° E on 2025-12-21 (Europe/Zurich).

## Capabilities

### New Capabilities
None.

### Modified Capabilities
None. No spec-level behaviour changes: `skip_specs: true`.

## Impact

- Implements row 5 of `docs/roadmap.md`, for `spec/SPEC.md` draft 0.10 at commit 4b3df51 (PROJ-9).
- Platform folder: `web/`; it reads no code of another platform (PROJ-7).
- Trust-critical files added: `web/test/acceptance/**` (the REF-60 headline check) and the
  `timing` CI job step (PROJ-3).
- Recorded after the work, at the end of the run. Merge commits: 46eb3d4 (map), 6c45330, 2da3638
  (time panel), 6a01c5b (Memory line), 2ac8ab6 (acceptance), 34f4b27 and the earlier fix rounds.
