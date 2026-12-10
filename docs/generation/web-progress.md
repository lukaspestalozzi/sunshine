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

## In progress (state at 18:10 UTC)

Running agents (each in /home/user/wt/<branch>; ids in /tmp/claude-0/s/192040648349/scratchpad/agents.md):

- `web-step-definitions`: definitions, runner, reporter; told to build on the infra's e2e world
  (`web/test/world/`, now owned by it with `web/test/bdd/`).
- `web-calc-terrain`: elevation, horizon, point sunshine, overlay core and 7 case kinds.
- Wave 1 of features: `web-map` (ports 47200–47299: renderer, camera, gestures, crosshair, layout of
  4.2, attribution card), `web-time-panel` (47300–47399: chips, tape, dialogs, sun panel, altitude,
  horizon and headline wiring, sun line), `web-search-settings` (47400–47499: Search, Settings, Custom
  resolution, About, debug box, search pill). Each merges web-generation-2 when told that the step
  definitions (and, for web-time-panel, the terrain core) are merged.

Done in code: `web-calc-sun` (34/34 cases of its kinds), `web-app-infra` (merged 385cd7c: builds, lint,
clock S, idle, network NET-5/6/10/11 and WEB-22, storage, workers, shell, e2e world, test API; 191 unit
tests, 63 harness self-tests; decisions D16–D18 in docs/web-architecture.md section 11).

## Next

1. Merge `web-calc-terrain` (all 96 cases should pass) and `web-step-definitions`; tell the wave-1 agents to merge web-generation-2.
   Wave 2 after them: overlay drawing, workers, strip and legend (3.7); my location (3.9); remaining states of 4.4–4.6.
2. CI web jobs (one agent): lint, typecheck, unit, harness, cases + report check, e2e build, scenarios in
   4 shards + timing serial + report check over the merged reports, static-files artifact (9.4); extend
   `scripts/verify-local.sh` likewise; trust-critical list updated.
3. Feature agents, each running the scenarios of its capabilities: map renderer and camera (3.1, 4.2
   map parts); time tape, chips, sun panel, sun line (3.2–3.6, 4.2); overlay drawing, workers, strip,
   legend (3.7); location (3.9); search (3.10); settings, About, debug (3.11); pages and states (4.3–4.6).
4. Full suite in CI, fix rounds, stability (9.6), REF-60 at Interlaken in the app headline, fresh-context
   review, PROJ-12 documents (docs index, implementation-overview.md, trust-critical-files.md,
   manual-checks.md), extra cases if any (spec/extra-cases + second-agent check), B.9 smoke test,
   mutation testing in the background, findings check by a fresh agent, report (9.5), pull request.

## Findings log (PROJ-6)

Each finding marked as contradiction (C), everyday gap (G) or decision of the agent (D).

(none yet)
