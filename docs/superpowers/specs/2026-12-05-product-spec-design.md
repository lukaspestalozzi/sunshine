# Design: one product spec for three generated apps

Date: 2026-12-05, updated 2026-12-06. Status: spec draft 0.3 under review. The open questions are
decided, the interface is redesigned, and the spec follows the method of the Weyerguet energy
pipeline (D18). The cases and the Gherkin scenarios are not written yet.

## Intent

Sunshine gets one detailed specification from which AI agents generate the code of three
implementations without supervision: an Android app, an iOS app and a static website. The spec
holds the features, the behaviour and the test cases that every implementation must pass. Q
reviews the test cases, never the code. So the cases carry all the weight: what no case checks is
unchecked.

## Goals

- One spec, `spec/SPEC.md`: a common part (product, domain, features, UI, non-functional) and one
  part per platform with only the differences.
- Approved cases with expected values (`spec/cases/`) and Gherkin scenarios written from the spec
  alone (`openspec/specs/`), run by every implementation.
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
| D4 | An informative appendix of known approaches and pitfalls (convex-hull sweep, measured costs, failure modes of the first implementation). Confirmed on 2026-12-06 against the Weyerguet method's binding recommendations. | Behaviour only; recommendations that a generation follows unless it has a reason | Q (2a; 2b on 2026-12-06) |
| D5 | The interface is pinned in detail: palette, one bundled typeface, layout geometry, components, texts, states and minimum sizes. Platform date and time dialogs stay native. | Pixel-identical; behaviour only; native controls everywhere | Q (overhaul, see D11) |
| D6 | `spec/SPEC.md` is the single source of truth. Agents generate the code with the OpenSpec workflow, unsupervised. The agent that writes the scenarios also writes the OpenSpec requirements; each requirement's name starts with its rule's id, a check fails when a rule has none, and where a requirement differs from its rule, the rule applies. | OpenSpec specs copied from `SPEC.md` by a script (13 of 409 rules have no MUST or SHALL and fail strict validation; 263 exceed the 500 characters above which OpenSpec advises splitting); one hand-kept `SPEC.md` with OpenSpec retired | Q (1a on 2026-12-06) |
| D7 | Gherkin scenarios are written from the spec text only, before any code, by an agent that has not seen any implementation. Q approves them by merge; later generations take them as input. | Scenarios converted from today's OpenSpec scenarios | Q |
| D8 | The spec is drafted first as an editable Claude Doc for Q to review and edit, then exported to the repository. | Drafting in the repository | Q |
| D9 | Validation by pilot build: a fresh agent builds the website from `SPEC.md` alone in a clean workspace; every guess and failing scenario is a spec gap; repeat until clean. A read-through by a fresh agent precedes each round. | Today's Android app as oracle; read-through only | Q (A) |
| D10 | Conformance: hermetic tests, a report check that sees every scenario and case (missing or skipped = fail), the approved cases locked by CI, `@manual` scenarios as a checklist, and a generation report that records the gaps the spec left open. | Trusting the generated tests; `SPEC-GAPS.md` next to each implementation | Claude, in spec section 0; Q (D18) |
| D11 | A complete overhaul of the interface, its interaction and its palette, independent of the first design. Light palette built from sun and shade, Atkinson Hyperlegible Next everywhere, a compact and a wide layout, labelled overlay modes, a state badge, the time tape as the main control. | Keep the shipped look and only fix its colours | Q |
| D12 | The code of all three implementations is licensed Apache-2.0. The repository was relicensed in PR #37. | GPL-3.0-or-later as before | Q |
| D13 | All 1055 Mapterhorn tiles that Appendix B uses are pinned in git under `spec/testdata/` (about 160 MiB), with an attribution file. | Only the 397 tiles of the spec's own scenarios, the rest optional | Q |
| D14 | The website limits its own request rates per page (OpenTopoMap and Mapterhorn 150 per 10 s, Photon 1 per second) and shows a notice when it slows down. | Rely on caching and the shared limits only | Q |
| D15 | iOS 18 and newer, iPhone and iPad. Browsers: the latest two major versions of Chrome, Edge, Firefox and Safari. | iOS 17; browsers of the last 24 months | Q |
| D16 | The performance budgets stay as first written, all MUST, although the first app missed some of them on a phone. | Loosening the horizon, sun-period and zoom-11 budgets | Q |
| D17 | The map shows its attribution: a card at each launch until the first interaction or 5 s, then an (i) button. | No attribution on the map, as the first app did | Claude: the OpenStreetMap Foundation's attribution guidelines require it |
| D18 | The spec follows the method of the Weyerguet energy pipeline: the spec and the approved cases go in; one unattended generation per platform after one round of questions; scenarios before code; Q reviews the scenarios, the cases and the trust-critical files (PROJ-3); a generation report closes each run (spec section 9). | The pilot-build loop of D9 alone | Q |
| D19 | The first implementation is not an input. It stays in git's history under the tag `v1-final`, and `main` holds only `spec/`, the licence and a short README before the first generation. | A new repository; keeping `app/` and `core/` until the generated Android app passes | Q (3a) |
| D20 | Commits and pull requests of a generation carry no attribution line and no link to a session. | The default attribution | Q (4a) |

The decision on each of the 93 open questions is recorded in the spec's Appendix D; D.4 there
records the decisions of D18 to D20.

## Repository layout and build

One repository with one OpenSpec setup:

| Path | What |
|------|------|
| `spec/SPEC.md` | The product spec, the only hand-kept source |
| `spec/testdata/` | The pinned DEM tiles and their attribution |
| `spec/cases/` | The approved cases, locked by CI |
| `spec/extra-cases/` | Cases a generation adds, until they move to `spec/cases/` |
| `openspec/` | Requirements and scenarios written from the spec, `STEPS.md`, generated feature files, the changes |
| `web/`, `android/`, `ios/` | The generated implementations |
| `scripts/` | The checks, run locally and in CI |

Before the first generation, the first implementation is tagged `v1-final` and `main` is reduced
to `spec/`, the licence and a short README (D19). Sections 0.5 and 9.2 of the spec state this.

## Workflow

1. Draft the prose of every section from the OpenSpec specs, the archived designs, the
   investigations and the code. Done.
2. Q reviews the doc and answers the open questions. Done: interview on 2026-12-05.
3. Apply the decisions and redesign the interface. Done in draft 0.2; Q reviews the doc again,
   with an HTML mockup of the new interface.
4. Adapt the spec to the Weyerguet method (D18 to D20). Done in draft 0.3.
5. Export the doc to `spec/SPEC.md`; pin the 1055 tiles under `spec/testdata/`; measure the open
   slopes and recompute REF-60 to REF-62 on the pinned tiles.
6. Read-through: a fresh agent reads the spec as a builder and lists its gaps.
7. An agent writes the cases of `spec/cases/` from Appendix B; Q reviews and merges them.
8. Tag `v1-final`, reduce `main` to `spec/`, protect `main`.
9. Generate the website with the first prompt of spec section 9.9. Its first step writes the
   requirements and scenarios from the spec alone, before code; Q reviews them with the pull
   request. Each gap in the generation report becomes a spec fix, and the website is generated
   again until no gap changes what a user sees.
10. Generate Android, then iOS. iOS needs macOS and Xcode (a macOS CI runner or Q's Mac).

## Constraints found

- Mapterhorn, OpenTopoMap and Photon answer with `Access-Control-Allow-Origin: *` (checked
  2026-12-05), so a static website can call them directly.
- A browser cannot set the User-Agent header; the website identifies itself by its origin.
- `add-place-search` is implemented; its device checks (tasks 7.1–7.4) are open. The spec
  describes it as built.
- The OpenStreetMap Foundation's attribution guidelines ask for attribution on the map itself,
  not only on an About page. Hence D17.
- OpenTopoMap's about page asks for a short note about each use of its tiles (checked
  2026-12-06). Q writes to them once the website runs; the draft is in the spec doc's "Finishing
  this spec".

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
