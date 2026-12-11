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

## In progress (state at 01:05 UTC)

The container restarted at 19:19, 23:44 and about 00:48 UTC (files kept, processes lost; agents
told to restart their runs). Since then: at most 2 Playwright workers per agent, one run at a time.

Every feature is merged. CI run 48676231521 (88aa9dc): 1533 of 1544 scenarios pass; 8 of the 11
failures are logged PROJ-2 conflicts (4 step-13, 2 LOC-15, 2 tape drags). Merged since: the terrain
fixes (74bd5fd: legend swatch D57, horizon ulp, exact sun periods D19) and `web-mutation` (Stryker
config and driver). The fresh-context review has run: findings in
`/home/user/wt/shared/review-a-findings.md` (15) and `review-b-findings.md` (B1–B28), split between
two fix agents.

Running agents (ids in /tmp/claude-0/s/192040648349/scratchpad/agents.md):

- `web-fixes-a` (ports 48300–48349): review A 1–15, B1, B2, B7, B15, B19, B21, B22, B27, B28.
- `web-fixes-b` (ports 48350–48399): B3–B6, B8–B14, B17, B18, B20, B23 (part), B24–B26.
- `web-calc-terrain`: B16 (overlay pictures on worker B, crosshair lookups cached).
- `web-map` fix round (`web-map-fixes`): `#map` focus ring under the docked panel; the coordinates
  lagging a drag.
- `web-bdd-fixes` (`web-bdd-fixes-5`): window steps 44/45 wait until the page has the new size.

Mutation testing runs detached, without an agent: driver `web/scripts/mutation-by-folder.sh` in the
throw-away clone /home/user/wt/web-mutation-run (pid 23937 from 00:57 UTC, log
`web/reports/driver.log` there), folders sun, time, geo, sunshine, elevation, horizon, overlay; one
JSON per folder in `web/reports/mutation/`. After a restart start it again (it skips finished
folders). Resume agent `web-mutation` to turn the JSON files into the tables of
`docs/generation/web-mutation.md`; stop the driver when the rest of 9.6 holds.

## Next

1. Merge the fix agents' branches as each delivers (verify `--no-browser` first); full CI run on the
   head with every fix.
2. Stability (9.6): two more full CI runs on the final head with the same verdicts; a failure that
   comes and goes gets at most 2 fix attempts, then it is reported.
3. Findings check by a fresh agent (C/G/D classification of web-findings.md and the review findings).
4. Open changes `web-overlay` and `web-review-and-docs`: finish their tasks (docs for the overlay in
   implementation-overview.md and web-guide.md), archive, update docs/roadmap.md.
5. Mutation results into docs/generation/web-mutation.md (found so far, if not finished).
6. Report docs/generation/web-report.md (9.5), humanized, linked from docs/README.md; pull request
   as ready (no draft), subscribe to it.
Run `./scripts/verify-local.sh --no-browser` before every push; hold doc-only pushes while a CI run
is in progress (a push cancels it).

## Findings log (PROJ-6)

Each finding marked as contradiction (C), everyday gap (G) or decision of the agent (D), in
`docs/generation/web-findings.md`.
