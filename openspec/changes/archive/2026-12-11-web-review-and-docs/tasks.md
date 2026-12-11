# Tasks

Recorded after the work. Done tasks are `[x]` with the verification as run; open tasks are `[ ]`.
This change is not archived: it is in progress.

## 1. Documents

- [x] 1.1 The website's documents for the product owner: `docs/README.md` index, `docs/web-guide.md`
  and the corrections (merge 2d4122b, c0c460f, 7aac941). Verified: every path in the index exists;
  `./scripts/verify-local.sh --quick` passes.
- [x] 1.2 `docs/manual-checks.md` (1d54f9b) and `docs/trust-critical-files.md` (current to
  `web-acceptance`). Verified: `node tools/manual-checks-check.mjs` passes.
- [x] 1.3 Keep the B.9 results as a CI artifact and link the index from the README (a54f94c).

## 2. Open

- [x] 2.1 Describe the overlay in `docs/implementation-overview.md` and `docs/web-guide.md` once it
  is final. Verified when: each delegated detail a user could notice is named there (PROJ-14).
  Done (31677f7 and the review rounds): the overview names D57, D71–D77 and every user-noticeable
  decision; the guide names the licence notices and the mutation runs.
- [x] 2.2 Fresh-context review of the website against the spec; fix or list findings. Verified
  when: the review's findings are in `docs/generation/web-findings.md`. Done: reviews A (15) and B
  (28); every finding fixed except A10 (not reproduced) and B26 (fixed in the document); see the
  findings log and section 10 of the report.
- [x] 2.3 Findings check by a fresh agent (C, G, D). Verified when: each item of section 11 and the
  findings log has a class the checker agrees with. Done: the checker's classes are in sections 4
  to 8 of the report; its two departures from rules were corrected (0ed4570).
- [x] 2.4 Mutation testing of `web/src/core`; report the survivors. Verified when: the Stryker
  report is read and its survivors listed in the report; no test is changed to kill a mutant
  without a spec reason. Done, not finished (spec 9.5 allows it): six of seven calculation folders,
  overlay in part; `docs/generation/web-mutation.md` and section 11 of the report.
- [x] 2.5 Generation report `docs/generation/web-report.md` (9.5), then the pull request as ready,
  not merged (PROJ-5). Verified when: `./scripts/verify-local.sh` passes on the final head. Done:
  the report is written; the verify script's 17 steps without a browser pass on the final head, and
  CI runs the browser steps; the pull request is opened from this head.
- [x] 2.6 Update `docs/roadmap.md` (row 8) when done.
- [x] 2.7 The `#map` focus ring under the docked panel (WEB-11 scenario "The focused tape and the
  focused map show the focus ring"; moved from `web-map-and-time` 4.1), with the other failures of
  the full CI run after the overlay. Verified when: CI's scenario shards pass that scenario. Done:
  fixed in 411236e; the scenario passes in every CI run since 26c257b.
