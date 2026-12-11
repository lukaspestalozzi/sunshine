# Tasks

## 1. Harness

- [x] 1.1 `web/test/bdd/unit/tiles.test.ts`: `drawTile` against the drawing pixel by pixel, and kept
  answers. Verify: `npx vitest run --config vitest.bdd.config.ts test/bdd/unit/tiles.test.ts` in
  `web/` passes on the old `drawTile`.
- [x] 1.2 Faster `drawTile` and kept answers in `tileBody` (D1). Verify: the test of 1.1 passes, and
  fails when the column's longitude is shifted by one.
- [x] 1.3 `web/test/bdd/support/shard.ts` with `web/test/bdd/unit/shard.test.ts`, and the reporter in
  `web/playwright.config.ts` (D2). Verify: the unit test passes; `npx playwright test
  --project=functional --shard=i/4 --list` for i = 1 to 4 lists 382 tests each, whose union is the
  1528 of the unsharded list.

## 2. CI

- [x] 2.0 6 shards instead of 4 (D2). Verify: `npx playwright test --project=functional
  --shard=i/6 --list` for i = 1 to 6 lists 254 or 255 tests each, whose union is the 1528.

- [x] 2.1 The jobs `scenarios`, `timing` and `report` run on pull requests and `main` only (D3).
  Verify: the YAML parses and lists those conditions; `npx openspec validate --all --strict
  --no-interactive` passes.

## 3. Documents

- [x] 3.1 `docs/web-guide.md`, `docs/web-architecture.md`, `docs/trust-critical-files.md`,
  `CLAUDE.md`, the comment of `scripts/verify-local.sh` and `docs/roadmap.md`. Verify:
  `./scripts/verify-local.sh --no-browser` passes.

## 4. After the pull request

- [ ] 4.1 The pull request's CI run: every job green and the shards within a few minutes of each
  other. Verify: the job times of that run.
