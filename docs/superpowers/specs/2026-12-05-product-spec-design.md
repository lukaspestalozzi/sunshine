# Design: one product spec for three generated apps

Date: 2026-12-05. Status: spec draft 0.2 under review. The open questions are decided and the
interface is redesigned; the Gherkin scenarios are not written yet.

## Intent

Sunshine gets one detailed specification from which AI agents generate the code of three
implementations without supervision: an Android app, an iOS app and a static website. The spec
holds the features, the behaviour and the test cases that every implementation must pass. Q
reviews the test cases, never the code. So the cases carry all the weight: what no case checks is
unchecked.

## Goals

- One spec, `spec/SPEC.md`: a common part (product, domain, features, UI, non-functional) and one
  part per platform with only the differences.
- Gherkin test scenarios inside the spec, each with a stable tag, run by every implementation.
- Precise enough that an agent that has never seen this repository can build each app from it.

## Non-goals

- Prescribing technology. Each implementation chooses languages, frameworks and architecture.
- Keeping today's Android code or stack. It is source material for the spec only.
- Offline use of the website.
- A public website. It is for Q's own use and is not announced or indexed.

## Anti-goals (failure even if it "works")

- Cases that pass while the app is wrong: loosened tolerances, skipped steps, scenarios that
  encode today's implementation instead of the product's behaviour.
- A spec that silently fills gaps with defaults that contradict "unknown is never guessed".
- Drift: generated code, OpenSpec specs or tests that say something `spec/SPEC.md` does not.

## Decisions

| # | Decision | Alternatives considered | By |
|---|----------|-------------------------|----|
| D1 | The spec states behaviour, features and test cases only; the agent picks all technology. | Pinning a stack per platform; a shared Kotlin Multiplatform core; one Flutter codebase | Q |
| D2 | The website is online only: browser cache, no region download, no offline guarantee. | Same features as the apps, with browser storage | Q (1b) |
| D3 | Data sources are pinned: OpenTopoMap, Mapterhorn, Photon. | Free choice with quality criteria only (real-terrain cases could not have fixed values) | Q (1a) |
| D4 | An informative appendix of known approaches and pitfalls (convex-hull sweep, measured costs, failure modes of the first implementation). | Behaviour only | Q (2a) |
| D5 | The interface is pinned in detail: palette, one bundled typeface, layout geometry, components, texts, states and minimum sizes. Platform date and time dialogs stay native. | Pixel-identical; behaviour only; native controls everywhere | Q (overhaul, see D11) |
| D6 | `spec/SPEC.md` is the single source of truth. Agents generate the code with the OpenSpec workflow, unsupervised. The OpenSpec specs are generated from `SPEC.md` by a script, and CI fails on any drift between them, the change deltas, the test report and the spec. | One hand-kept `SPEC.md` with OpenSpec retired; OpenSpec kept per capability with a merge script | Q |
| D7 | Gherkin scenarios are written by a fresh agent that has no context of the current app, from the spec text only. | Scenarios converted from today's OpenSpec scenarios | Q |
| D8 | The spec is drafted first as an editable Claude Doc for Q to review and edit, then exported to the repository. | Drafting in the repository | Q |
| D9 | Validation by pilot build: a fresh agent builds the website from `SPEC.md` alone in a clean workspace; every guess and failing scenario is a spec gap; repeat until clean. A read-through by a fresh agent precedes each round. | Today's Android app as oracle; read-through only | Q (A) |
| D10 | Conformance: hermetic tests, a report listing every scenario tag (missing or skipped = fail), `@manual` scenarios as a checklist, `SPEC-GAPS.md` for anything the spec left open. | Trusting the generated tests | Claude, in spec section 0 |
| D11 | A complete overhaul of the interface, its interaction and its palette, independent of the first design. Light palette built from sun and shade, Atkinson Hyperlegible Next everywhere, a compact and a wide layout, labelled overlay modes, a state badge, the time tape as the main control. | Keep the shipped look and only fix its colours | Q |
| D12 | The code of all three implementations is licensed Apache-2.0. The repository was relicensed in PR #37. | GPL-3.0-or-later as before | Q |
| D13 | All 1055 Mapterhorn tiles that Appendix B uses are pinned in git under `spec/testdata/` (about 160 MiB), with an attribution file. | Only the 397 tiles of the spec's own scenarios, the rest optional | Q |
| D14 | The website limits its own request rates per page (OpenTopoMap and Mapterhorn 150 per 10 s, Photon 1 per second) and shows a notice when it slows down. | Rely on caching and the shared limits only | Q |
| D15 | iOS 18 and newer, iPhone and iPad. Browsers: the latest two major versions of Chrome, Edge, Firefox and Safari. | iOS 17; browsers of the last 24 months | Q |
| D16 | The performance budgets stay as first written, all MUST, although the first app missed some of them on a phone. | Loosening the horizon, sun-period and zoom-11 budgets | Q |
| D17 | The map shows its attribution: a card at each launch until the first interaction or 5 s, then an (i) button. | No attribution on the map, as the first app did | Claude: the OpenStreetMap Foundation's attribution guidelines require it |

The decision on each of the 93 open questions is recorded in the spec's Appendix D.

## Repository layout and build

One repository with one OpenSpec setup:

| Path | What |
|------|------|
| `spec/SPEC.md` | The product spec, the only hand-kept source |
| `spec/testdata/` | The pinned DEM tiles and their attribution |
| `openspec/` | Generated from `spec/SPEC.md`, plus the build changes `build-web`, `build-android`, `build-ios` |
| `web/`, `android/`, `ios/` | The generated implementations |

The old `openspec/` moves to `docs/history/openspec-v1/` before the first build. The current
`app/` and `core/` are removed once the generated Android app passes every scenario. Section 0.5
of the spec (BUILD-1 to BUILD-5) states this as rules.

## Workflow

1. Draft the prose of every section from the OpenSpec specs, the archived designs, the
   investigations and the code. Done.
2. Q reviews the doc and answers the open questions. Done: interview on 2026-12-05.
3. Apply the decisions and redesign the interface. Done in draft 0.2; Q reviews the doc again,
   with an HTML mockup of the new interface.
4. Export the doc to `spec/SPEC.md`; pin the 1055 tiles under `spec/testdata/`; write the script
   that generates the OpenSpec specs and the CI drift checks.
5. A fresh agent with only `SPEC.md` writes the Gherkin scenarios per feature section. Expected
   values of numeric cases are computed independently from the spec's definitions and checked
   against Appendix B. Disagreements become spec fixes or questions for Q.
6. Q reviews the scenarios.
7. Read-through: a fresh agent reads the spec as a builder and lists its questions.
8. Pilot: a fresh agent builds the website from `SPEC.md` alone, through the OpenSpec workflow;
   its `SPEC-GAPS.md` and failing scenarios drive spec fixes. Expect 2–3 rounds.
9. Generate the Android and iOS apps. iOS needs macOS and Xcode (a macOS CI runner or Q's Mac).

## Constraints found

- Mapterhorn, OpenTopoMap and Photon answer with `Access-Control-Allow-Origin: *` (checked
  2026-12-05), so a static website can call them directly.
- A browser cannot set the User-Agent header; the website identifies itself by its origin.
- `add-place-search` is implemented; its device checks (tasks 7.1–7.4) are open. The spec
  describes it as built.
- The OpenStreetMap Foundation's attribution guidelines ask for attribution on the map itself,
  not only on an About page. Hence D17.
- OpenTopoMap's site asks to be told about uses of its tiles. Q decides whether to write to them.

## Known risks

- The first app missed some budgets that D16 keeps: the horizon took 1.1–2.0 s against 300 ms,
  the sun periods 146 ms against 50 ms. A generated app may miss them too; the device checks will
  show it.
- The 99 % agreement of the overlay at map zoom 11 to 12 was never measured.
- The slopes of three villages in Appendix B were not measured, so their ±1 m tolerance is an
  assumption until they are.
- The sun-period oracles REF-60 to REF-62 must be recomputed on the pinned tiles with the spec's
  sun model before the scenarios are written. REF-66 is derived, not measured.

## Left to the builder

Everything the spec does not pin: technology, architecture, internal data structures and
algorithms (Appendix C gives hints), within the performance budgets of section 5.
