# Roadmap

Ordered list of planned OpenSpec changes. Each row becomes one change under `openspec/changes/`
(proposal → apply → verify → archive); in a generation the approved spec approves the whole run,
so nothing waits for a review between the steps (spec 9.3). The capability names and the
questions under "Open decisions" are drafts until the change is proposed.

Generation: the website, web generation 2 (spec 9.1), from `spec/SPEC.md` draft 0.10; row 9 takes
in draft 0.11. The changes of rows 2 to 8 change no spec: their `.openspec.yaml` sets
`skip_specs: true`. Row 9 changes the specs of the rules that draft 0.11 changed and of the
scenarios that conflicted with the spec.

| # | Change | Capabilities | Scope | Open decisions | Status |
|---|--------|--------------|-------|----------------|--------|
| 1 | `add-specs` | not named yet: one or more per area of the spec, created here | The requirements and scenarios of every rule of sections 1–8 and Appendix A, for all three platforms (TEST-2, TEST-3), and `openspec/STEPS.md`, the one step vocabulary (TEST-1). Pass strict validation; checked by agents that did not write them (9.3). | How the rules are split into capabilities. | done, archived as `openspec/changes/archive/2026-12-10-add-specs` |
| 2 | `add-test-harness` | none (`skip_specs: true`) | The generator of runnable scenario copies, the scenario check (TEST-1), the rule check (TEST-2), the lock (TEST-5), the report check (TEST-7), the check of the manual-checks list (TEST-8), the CI lists of trust-critical files and of changed scenarios (9.3), the web case runner (TEST-4), and self-tests that show each check failing when it should (9.3). | The form of the runnable copies and of the test report that the report check reads. | done, archived as `openspec/changes/archive/2026-12-10-add-test-harness` |
| 3 | `web-calculations` | none (`skip_specs: true`) | The website's calculations of spec section 2, 3.2–3.6 and the coordinates of 3.10, run against their cases (TEST-4). | none named | done, archived as `openspec/changes/archive/2026-12-10-web-calculations` |
| 4 | `web-step-definitions` | none (`skip_specs: true`) | The website's definitions of the steps of `openspec/STEPS.md`. | none named | done, archived as `openspec/changes/archive/2026-12-10-web-step-definitions` |
| 5 | `web-map-and-time` | none (`skip_specs: true`) | Spec 3.1–3.6 and section 4: the map, time selection, sun position, elevation, terrain horizon and sunshine at a point, in the user interface. | none named | done, archived as `openspec/changes/archive/2026-12-10-web-map-and-time` (its open task, the `#map` focus ring, moved to row 8 and done there) |
| 6 | `web-overlay` | none (`skip_specs: true`) | Spec 3.7: the sun and shade overlay. | none named | done, archived as `openspec/changes/archive/2026-12-11-web-overlay` (PERF-10 reported, not met reliably) |
| 7 | `web-location-search-settings` | none (`skip_specs: true`) | Spec 3.9–3.11: my location, place search, settings, About and debug info. | none named | done, archived as `openspec/changes/archive/2026-12-10-web-location-search-settings` |
| 8 | `web-review-and-docs` | none (`skip_specs: true`) | A review of the website, and the documents of PROJ-12 for it. | none named | done, archived as `openspec/changes/archive/2026-12-11-web-review-and-docs` |
| 9 | `follow-spec-0-11` | `my-location`, `test-ids`, `map-screen-layout`, `accessibility-and-language`, `time-selection`, `domain-sun-and-formats`, `android`, `ios`, `web`, `offline-regions`, `sun-and-shade-overlay`, `place-search`, `performance`, `network-etiquette` | The product owner's decisions after the generation report, 2026-12-11. Draft 0.11 of `spec/SPEC.md` (0fb9b3f, PROJ-9): the requirements of the 12 changed rules, NET-2 renamed "(website only)", PERF-10's scenarios at 80 %, one scenario of UI-50's button. The fixes of the 8 approved scenarios that conflicted with the spec (PROJ-2; report section 5: P-1 LOC-15, P-2 step 13, P-3 step 75): 6 scenarios edited, step 75 of `openspec/STEPS.md` as several drags with its web definition, step 136 worded as its definition reads it, STEPS.md 1.2. Proposed as `fix-conflicting-scenarios`. | none | done, archived as `openspec/changes/archive/2026-12-11-follow-spec-0-11` |
| 10 | `android-generation` | decided by that generation | The Android generation (spec 9.1, 9.2): the Android app in `android/`, with its step definitions, case runner, CI job and part of the local check script (9.3). Split into changes by that generation. | Its split into changes. | later generation |
| 11 | `ios-generation` | decided by that generation | The iOS generation (spec 9.1, 9.2): the iOS app in `ios/`, with the same parts as row 10 (9.3). Split into changes by that generation. | Its split into changes. | later generation |

Off-roadmap, after row 9: `publish-web-pages` (no spec change, `skip_specs: true`), the product
owner's request of 2026-12-11 to publish the website of `main` on GitHub Pages from CI. Done,
archived as `openspec/changes/archive/2026-12-11-publish-web-pages` after the first deploy from
`main` (7b302ee).

Off-roadmap, after row 9: `speed-up-ci-scenarios` (no spec change, `skip_specs: true`), the product
owner's request of 2026-12-11 to make CI faster: faster simulated tiles, scenarios dealt out evenly
to the shards, and only the fast jobs on pushes outside `main`. Open under `openspec/changes/` until
its pull request's CI run is checked.

Recorded after the work: the run did the work of rows 1–8 on agent branches, merged into
`web-generation-2`, and recorded the changes at the end of the run, from the progress record, the
findings log, the architecture and the merge commits (spec 9.3 point 4). Each proposal names the
merge commits that hold its work. The archive folders carry the date of the recording; the
work took the same day. Rows 6 and 8 were still open then and stay under `openspec/changes/`.

v1 is not decided in the brief. The website's generation is done when spec 9.6 holds; rows 1–8
are its changes, and row 9 brings its requirements and scenarios to draft 0.11 after the
generation report. Rows 10 and 11 are later generations (spec 9.1).

Decided while drafting (given in the orchestrator's brief for this run, 2026-12-10):
- **The rows 1–8, their names, scope and order, and the Android and iOS generations as later
  rows.** Given as decided.
- **The changes after `add-specs` change no spec and set `skip_specs: true`.** Given as decided,
  on the condition that OpenSpec 2.3.0 supports it. Verified with 2.3.0: a change whose
  `.openspec.yaml` says `skip_specs: true` passes `openspec validate --strict` with no spec
  deltas, `openspec status` marks its specs artifact as skipped, and `openspec archive` archives
  it without touching `openspec/specs/`. Without the line, strict validation fails such a change.

Drafted by the setup, not decided in the brief (2026-12-10). Check each when the change is
proposed:
- The Capabilities column, the questions under "Open decisions", the scope text of row 8 beyond
  its name, and the names `android-generation` and `ios-generation`.
- That row 2 creates `web/` and `tools/`, as `CLAUDE.md` says (the web case runner and the
  checks are its scope).
- Which change first writes each document with a fixed name (PROJ-12), as `CLAUDE.md` names it:
  `docs/trust-critical-files.md` and `docs/manual-checks.md` in row 2, whose CI listing and list
  check need them; `docs/implementation-overview.md` in row 3, the first change with app code.

## Investigations

None planned. The reference values are the approved cases in `spec/cases/` (TEST-4) and the
pinned test data in `spec/testdata/`, both the product owner's.

## Open, not assigned to a change

No planned change is named for these; each is asked by the first change that needs the answer.

- Which change adds the CI job that builds the website and keeps its static files as a CI
  artifact (spec 9.4).
- The follow-up change that moves the cases a generation adds in `spec/extra-cases/` unchanged
  into `spec/cases/` after the merge (TEST-4).
