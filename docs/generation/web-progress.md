# Web generation 2: progress record

The state of the run, kept so that a fresh context can resume it (9.9). The orchestrator updates it
at each step boundary.

## Run

- Full generation of the website (9.1), from spec draft 0.10 (`main` at 4b3df51).
- Branch: `web-generation-2`. Base branch (TEST-5): `main`.
- Go: 2026-12-10 14:38 UTC.

## Phase 1 answers of Q

1. Budget: the run may go on until 10 % of the weekly usage budget is left. No separate cap on time
   or CI minutes was given; the orchestrator keeps CI lean (the repository is public).
2. Base branch: `main`.
3. Permission mode: go in the session's auto mode.

## Engineering decisions (PROJ-4)

- Node 22.23.5, npm 11.21.3 (npm 10.9.9 crashes on Vitest 5's peer set), pinned in the root
  `package.json` and `.nvmrc`.
- OpenSpec CLI 2.3.0, pinned exactly.
- Web: TypeScript 6.0.3, Vite 8.4.0, Vitest 5.1.1, fast-check 4.10.3, ESLint 10.15.0 with
  typescript-eslint 8.74.0, Prettier 3.10.1, Playwright 1.65.1 (Chromium 159.0.8154.6, revision
  1255) with playwright-bdd 9.2.1, smol-toml 1.9.1, Stryker 10.1.1 (late, background).
- Local browser runs use the Chromium build that Playwright 1.65.1 installs, never the
  preinstalled `/opt/pw-browsers` (Chrome 158).
- Layout: `tools/` platform-neutral checks (Node ESM, node:test self-tests); `scripts/verify-local.sh`
  the one local check script; `web/` the website with its tests, case runner and step definitions;
  `docs/` the documents of PROJ-12 and `docs/generation/`.

## Plan (steps; each agent in its own worktree from `web-generation-2`)

| # | Step | Agents | State |
| --- | --- | --- | --- |
| 1 | Setup with spec-driven-setup | setup | done, merged 7178551 |
| 2a | `openspec/STEPS.md` and the scenario format | steps author | done, merged 7330545 |
| 2b | Requirements and scenarios of every rule (TEST-3) | 13 writers by section | done: 31 files, 695 requirements, 1845 scenarios |
| 2c | Scenario check by agents that did not write them; STEPS.md extension with the writers' missing steps | 7 checkers, completion agent | done: about 200 defects fixed; STEPS.md 1.1 (250 steps); 701 requirements, 1936 scenarios; all checks pass |
| 3 | Harness: lock, case engine, generator, scenario check, rule check, report check, manual-check list check, CI lists | harness | done (web step definitions and case adapters come with the code) |
| 4 | Web calculations, cases | implementer | – |
| 5 | Step definitions against test ids | test author | – |
| 6 | Map, time, sun panel; overlay; location, search, settings, About, debug | implementers | – |
| 7 | Stability in CI, fresh-context review, documents, report, pull request | – | – |

## Done

- Phase 1 (checks and questions), answers received.
- **Scenarios final at b01fd42** (after the last check): 701 requirements, 1936 scenarios (1889 automated: android 1650, ios 1589, web 1544; 47 manual checks; 239 case scenarios). App code starts after this commit (9.3 point 2); from here the run changes no scenario of `openspec/specs/` and no step of STEPS.md 1.1, and may only add scenarios of its own.
- Step 1: scaffold (OpenSpec 2.3.0, CI `specs` job, `scripts/verify-local.sh`, hook, CLAUDE.md, roadmap). OpenSpec 2.3.0 facts: strict validation rejects requirement text > 500 chars and a proposal "Why" > 1000 chars; `skip_specs: true` in a change's `.openspec.yaml` works.

## In progress (state at 19:30 UTC)

The container restarted at 19:19 UTC (files kept, processes lost); agents were resumed.

Running agents (each in /home/user/wt/<branch>; ids in /tmp/claude-0/s/192040648349/scratchpad/agents.md):

- `web-time-panel` (47300–47399): chips, tape, dialogs, sun panel, altitude, horizon and headline
  wiring, sun line; also built the DEM tile service and the engine worker (`services/tiles/dem-bytes.ts`,
  `services/workers/engine.worker.ts`, `start.ts`, `app/terrain.ts`).
- `web-search-settings` (47400–47499): Search, Settings, Custom resolution, About, debug box.
- `web-calc-terrain` Part B (47600–47699): the overlay feature (3.7), extending web-time-panel's
  worker after that merges.
- `web-bdd-fixes` (47700–47799): step definition defects (pinch on floating elements, `%` tolerances,
  bounds markers); collects further definition defects.
- `web-location` (47800–47899): My location (3.9).

Merged: web-calc-sun, web-app-infra, web-step-definitions, web-calc-terrain (core and PERF-18 fix
98025d6), web-ci (CI jobs web, cases, scenarios ×4, timing, report; first run 48617683880: the report is
complete, 1640 of 1640 entries), web-map (46eb3d4).

## Next

1. Merge web-time-panel, web-search-settings, web-bdd-fixes as they deliver; tell web-calc-terrain when
   the worker is merged. Then wave 3: the remaining states of 4.4–4.6 and whatever the full CI run shows.
2. Full suite in CI, fix rounds, stability (9.6), REF-60 at Interlaken in the app headline, fresh-context
   review, PROJ-12 documents (docs index, implementation-overview.md, trust-critical-files.md,
   manual-checks.md), extra cases if any (spec/extra-cases + second-agent check), B.9 smoke test,
   mutation testing in the background, findings check by a fresh agent, report (9.5), pull request.
3. Run `./scripts/verify-local.sh --no-browser` before every push (a push once skipped it and CI failed
   on the manual-check list).

## Findings log (PROJ-6)

Each finding marked as contradiction (C), everyday gap (G) or decision of the agent (D), in
`docs/generation/web-findings.md`.
