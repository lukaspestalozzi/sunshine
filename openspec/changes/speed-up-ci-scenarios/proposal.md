# Proposal

## Why

A CI run took about 39 minutes, almost all of it in the 4 scenario shards (20 to 37 minutes each).
Measured on run 48754718833 of `main` and locally:

- About 6 s of every launch of the app went to the scenario harness drawing the simulated
  elevation tiles in Node, pixel by pixel, about 60 ms per tile and about 89 tiles per launch, the
  same tiles of the same plain in almost every scenario.
- Playwright's `--shard` cuts the list into 4 consecutive pieces, so the slow features fell into one
  shard: 2441 s against 4441 s of scenario time.
- Pushes to `web-generation-*` ran every job, also when the branch's pull request ran them again.

The product owner asked for the three fixes below on 2026-12-11.

## What Changes

- Harness: `drawTile` computes each column's longitude and each row's latitude once and writes the
  bytes directly (same pixels); each worker keeps the tile answers it made by their request.
- Sharding: a reporter `test/bdd/support/shard.ts` deals the scenarios of a `--shard=i/n` run out
  in turn (test k to shard k mod n + 1) instead of in consecutive pieces, and CI runs 6 shards
  instead of 4.
- CI: a push to a branch other than `main` runs only the fast jobs (`specs`, `checks`, `web`,
  `cases`); pull requests and `main` run every job.

## Capabilities

### New Capabilities
None.

### Modified Capabilities
None. No spec-level behaviour changes: `skip_specs: true`. Every scenario still runs as written,
once, in exactly one shard (TEST-7).

## Impact

- Implements `spec/SPEC.md` draft 0.11 at commit f46d443 (PROJ-9), PROJ-11 and TEST-7. Off-roadmap:
  a request of the product owner after web generation 2, between rows 9 and 10.
- Platform folder: `web/` only (its scenario harness); reads no code of another platform (PROJ-7).
- Trust-critical files (PROJ-3): `.github/workflows/ci.yml`, `web/playwright.config.ts`,
  `web/test/bdd/support/terrain.ts`, `web/test/bdd/support/tile-bodies.ts`, the new
  `web/test/bdd/support/shard.ts` and `web/test/bdd/unit/{tiles,shard}.test.ts`,
  `scripts/verify-local.sh` (a comment), `docs/trust-critical-files.md`.
