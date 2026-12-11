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
| 4 | Web calculations, cases | implementer | done: 96 of 96 cases |
| 5 | Step definitions against test ids | test author | done (217 definitions; fixes in five rounds) |
| 6 | Map, time, sun panel; overlay; location, search, settings, About, debug | implementers | done, every feature merged at 2683010 |
| 7 | Stability in CI, fresh-context review, documents, report, pull request | orchestrator, reviewers, fix agents | done: S1–S3 the same verdicts; report written |
| 8 | After the pull request: Copilot review fixes; the product owner's decisions (spec draft 0.11 through pull request #40, `follow-spec-0-11`, UI-50 app change, rule check) | orchestrator, 3 agents | done: see the state below and report section 17 |

## Done

- Phase 1 (checks and questions), answers received.
- **Scenarios final at b01fd42** (after the last check): 701 requirements, 1936 scenarios (1889 automated: android 1650, ios 1589, web 1544; 47 manual checks; 239 case scenarios). App code starts after this commit (9.3 point 2); from here the run changes no scenario of `openspec/specs/` and no step of STEPS.md 1.1, and may only add scenarios of its own.
- Step 1: scaffold (OpenSpec 2.3.0, CI `specs` job, `scripts/verify-local.sh`, hook, CLAUDE.md, roadmap). OpenSpec 2.3.0 facts: strict validation rejects requirement text > 500 chars and a proposal "Why" > 1000 chars; `skip_specs: true` in a change's `.openspec.yaml` works.

## State at 05:40 UTC: done

The final code is c807126. Stability runs S1 (48707550963, c807126), S2 (48711087860, 77f4475) and
S3 (48714711694, 03d1de7): each 1536 of 1544 scenarios with the same 8 PROJ-2 failures, 96 of 96
cases, timing green. `./scripts/verify-local.sh --no-browser` passed all 17 steps on 0755a1f.
Mutation testing stopped at 04:38 (6 of 7 folders, overlay partial). Every OpenSpec change of the
roadmap up to row 8 is archived. The report is `docs/generation/web-report.md`. Pull request #39
(`web-generation-2` to `main`) is open as ready; the session watches its activity. No agent and no
background process is running. What remains is the product owner's (report section 15).

## State after the product owner's decisions: done

- Copilot reviewed pull request #39 (5 findings). The agent web-review-copilot fixed all 5 (merged
  as ca9518a), and the 5 threads are resolved.
- The product owner decided the open items in an interview (report 17.2). At the product owner's
  explicit request the orchestrator wrote spec draft 0.11 (0fb9b3f). The same commit went to `main`
  as pull request #40 (merged as f46d443), so that the lock of TEST-5 passes. `main` was merged
  into this branch at b2a5d60.
- Agent web-spec-0-11 (merged as ff4ee20): UI-50 shows the button at once while the card or the
  hint has no room (1b16916, D72 revised), and the rule check reads "(website only)" (c056d95).
- Agent web-scenario-fixes (merged as 309ad52): the change `follow-spec-0-11` (roadmap row 9,
  archived) with draft 0.11's requirement texts, the 8 scenario fixes, PERF-10 at 80 %, STEPS.md
  1.2 (steps 75 and 136), and one new `@web` scenario for UI-50. The specs hold 701 requirements
  and 1937 scenarios (1545 for the web).
- CI on 309ad52 is green in every job of both runs (48741973255 push, 48741979479 pull
  request): 1545 of 1545 web scenarios, 96 of 96 cases, and the report check with 1641 of 1641
  entries.
- No agent and no background process is running. What remains is the product owner's (report
  section 15).

## For the report (collected during the run)

- Process deviation: the OpenSpec changes were recorded after the work (agents worked from the
  plan; web-openspec-records wrote the 8 changes later).
- Process deviation: 7 commits of the agent web-bdd-fixes carry attribution and session-link lines
  against the run prompt (764c090, ce738db, 2683587, aa8b225, 798eb03, a264193, 826df50; the brief
  said "no attribution lines"). Not rewritten: a rewrite would change every hash after 19:25 that
  the records cite and that the agents' branches build on. The product owner may squash-merge or ask
  for a rewrite.
- Three container restarts (19:19, 23:44, about 00:48 UTC); mutation runs lost each time until the
  driver ran one folder per Stryker run.
- Findings check (fresh agent, at 0c4e3c7): draft in `/home/user/wt/shared/report-findings-draft.md`
  (outside the repository; copy into the report). 6 C, 0 G after reclassification, 3 PROJ-2
  conflicts in 8 scenarios (all real), 2 departures from rules introduced by the review B fixes (G4
  5 s pause against ABOUT-1, G5 unpinning below 96 pt against UI-18), sent back to web-fixes-b.
  Step 136's definition (798eb03) reads the drawn colour, not STEPS.md's "colour of most of its
  other pixels": a TEST-7 question for the product owner; D32's reason may be stale.
- PERF-10 failed in CI on 26c257b (0.71) and 72e4f0d (0.72); passed on 88aa9dc. With web-calc-terrain.

## Findings log (PROJ-6)

Each finding marked as contradiction (C), everyday gap (G) or decision of the agent (D), in
`docs/generation/web-findings.md`.
