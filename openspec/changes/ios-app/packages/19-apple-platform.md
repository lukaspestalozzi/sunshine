# Package 19: apple-platform

Wave 3. Read `00-common.md` first; then design D5.1, D5.6, D5.7, D8 (I7, I9, I11), D9 (G2); S3 and
S4 in `docs/generation/ios-spikes.md`; the rules below, in full, with their scenarios.

## Goal

The real platform is complete: clock, HTTP, connectivity, storage, location, background work,
system services, the scene with restoration.

## Files you own

- `ios/Apple/Sources/SunshineApple/**`
- `ios/Apple/Tests/SunshineAppleTests/**`

## What to build

1. Each row of D5.7. `Storage`: the folders, their exclusion from backup, the second defaults
   suite. `HttpEngine`: events in order, cancellation, no cache, no cookies. `LocationSystem`:
   when in use only, best accuracy, no heading, no background.
2. `BackgroundWork` with `BGContinuedProcessingTask`: submit at the user's tap, progress,
   expiration to `onStop`, refusal to `nil` (the simulator always refuses: the code path is still
   compiled and unit-tested up to the system's call).
3. `SceneController`: launch or return by S4's decision, saving on background, the zone's refresh,
   memory warnings to the graph. XCTests: the HTTP engine against a loopback server; storage paths
   and resource values; the scene's activity encoding.

## Rules and cases

Rules: APPLE-1 (8 scenarios), KEEP-1 (9 scenarios), PRIVACY-3 (3 scenarios).

## Checks on Linux (beside the common ones)

- `run.mjs style` (the boundary check knows your module's rules).
- A careful read against Apple's documentation for every API you call; list each API with its
  availability (iOS 26.0 or lower).

## What only macOS CI shows

All of it: you cannot compile this module on Linux. `ios-build` compiles it and runs its XCTests;
expect a fix round with CI's log. Keep each file small and each API use plain.

## Out of scope

The agent's Apple side (42). Views.
