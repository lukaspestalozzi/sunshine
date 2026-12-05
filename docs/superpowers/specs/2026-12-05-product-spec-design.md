# Design: one product spec for three generated apps

Date: 2026-12-05. Status: in progress (spec draft under review).

## Intent

Sunshine gets one detailed specification from which AI agents generate the code of three
implementations without supervision: an Android app, an iOS app and a static website. The spec
holds the features, the behaviour and the test cases that every implementation must pass. Q
reviews the test cases, never the code. So the cases carry all the weight: what no case checks is
unchecked.

## Goals

- One spec, `SPEC.md`: a common part (product, domain, features, UI, non-functional) and one part
  per platform with only the differences.
- Gherkin test scenarios inside the spec, each with a stable tag, run by every implementation.
- Precise enough that an agent that has never seen this repository can build each app from it.

## Non-goals

- Prescribing technology. Each implementation chooses languages, frameworks and architecture.
- Keeping today's Android code or stack. It is source material for the spec only.
- Offline use of the website.

## Anti-goals (failure even if it "works")

- Cases that pass while the app is wrong: loosened tolerances, skipped steps, scenarios that
  encode today's implementation instead of the product's behaviour.
- A spec that silently fills gaps with defaults that contradict "unknown is never guessed".

## Decisions

| # | Decision | Alternatives considered | By |
|---|----------|-------------------------|----|
| D1 | The spec states behaviour, features and test cases only; the agent picks all technology. | Pinning a stack per platform; a shared Kotlin Multiplatform core; one Flutter codebase | Q |
| D2 | The website is online only: browser cache, no region download, no offline guarantee. | Same features as the apps, with browser storage | Q (1b) |
| D3 | Data sources are pinned: OpenTopoMap, Mapterhorn, Photon. | Free choice with quality criteria only (real-terrain cases could not have fixed values) | Q (1a) |
| D4 | An informative appendix of known approaches and pitfalls (convex-hull sweep, measured costs, failure modes of the first implementation). | Behaviour only | Q (2a) |
| D5 | UI: texts, colours, states, layout structure and minimum sizes are pinned; controls are native per platform. | Pixel-identical; behaviour only | Claude's recommendation, not objected to |
| D6 | One hand-kept `SPEC.md` replaces `openspec/specs/`; changes are PRs to it; OpenSpec is retired. | OpenSpec kept per capability with a merge script | Claude's recommendation, **to confirm** |
| D7 | Gherkin scenarios are written by a fresh agent that has no context of the current app, from the spec text only. | Scenarios converted from today's OpenSpec scenarios | Q |
| D8 | The spec is drafted first as an editable Claude Doc for Q to review and edit, then exported to the repository. | Drafting in the repository | Q |
| D9 | Validation by pilot build: a fresh agent builds the website from `SPEC.md` alone in a clean workspace; every guess and failing scenario is a spec gap; repeat until clean. A read-through by a fresh agent precedes each round. | Today's Android app as oracle; read-through only | Q (A) |
| D10 | Conformance: hermetic tests, a report listing every scenario tag (missing or skipped = fail), `@manual` scenarios as a checklist, `SPEC-GAPS.md` for anything the spec left open. | Trusting the generated tests | Claude, in spec section 0 |

## Workflow

1. Draft the prose of every section from the OpenSpec specs, the archived designs, the
   investigations and the code, by section agents following a shared drafting guide, then
   harmonize ids, terms and test ids. Open questions collected at the end of the doc.
2. Q reviews and edits the doc and answers the open questions.
3. Export the doc to `spec/SPEC.md`; pin the real-terrain test data (DEM tiles listed in
   Appendix B) under `spec/testdata/`.
4. A fresh agent with only `SPEC.md` writes the Gherkin scenarios per feature section. Expected
   values of numeric cases are computed independently from the spec's definitions and checked
   against Appendix B. Disagreements become spec fixes or questions for Q.
5. Q reviews the scenarios.
6. Read-through: a fresh agent reads the spec as a builder and lists its questions.
7. Pilot: a fresh agent builds the website from `SPEC.md` alone; its `SPEC-GAPS.md` and failing
   scenarios drive spec fixes. Expect 2–3 rounds.
8. Retire `openspec/`, update `CLAUDE.md` and `README.md`.
9. Generate the Android and iOS apps. iOS needs macOS and Xcode (a macOS CI runner or Q's Mac).

## Constraints found

- Mapterhorn, OpenTopoMap and Photon answer with `Access-Control-Allow-Origin: *` (checked
  2026-12-05), so a static website can call them directly.
- A browser cannot set the User-Agent header; the website identifies itself by its origin.
- `add-place-search` is implemented; its device checks (tasks 7.1–7.4) are open. The spec
  describes it as built.

## Left to the builder

Everything the spec does not pin: technology, architecture, internal data structures and
algorithms (Appendix C gives hints), within the performance budgets of section 5.
