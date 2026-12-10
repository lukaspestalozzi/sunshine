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

- [ ] 2.1 Describe the overlay in `docs/implementation-overview.md` and `docs/web-guide.md` once it
  is final. Verified when: each delegated detail a user could notice is named there (PROJ-14).
- [ ] 2.2 Fresh-context review of the website against the spec; fix or list findings. Verified
  when: the review's findings are in `docs/generation/web-findings.md`.
- [ ] 2.3 Findings check by a fresh agent (C, G, D). Verified when: each item of section 11 and the
  findings log has a class the checker agrees with.
- [ ] 2.4 Mutation testing of `web/src/core`; report the survivors. Verified when: the Stryker
  report is read and its survivors listed in the report; no test is changed to kill a mutant
  without a spec reason.
- [ ] 2.5 Generation report `docs/generation/web-report.md` (9.5), then the pull request as ready,
  not merged (PROJ-5). Verified when: `./scripts/verify-local.sh` passes on the final head.
- [ ] 2.6 Update `docs/roadmap.md` (row 8) when done.
- [ ] 2.7 The `#map` focus ring under the docked panel (WEB-11 scenario "The focused tape and the
  focused map show the focus ring"; moved from `web-map-and-time` 4.1), with the other failures of
  the full CI run after the overlay. Verified when: CI's scenario shards pass that scenario.
