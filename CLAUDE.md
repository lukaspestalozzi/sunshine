# Sunshine

Sunshine shows where and when the sun actually shines, with mountains and valleys taken into
account, for hikers planning trips in the Alps. AI agents generate its three implementations
(website, Android, iOS) from one product spec, one platform per generation.

**Status:** web generation 2 is done (spec 9.1) and waits for the product owner's merge: the
website is in `web/`, the specs of every rule in `openspec/specs/`, and every change of
`docs/roadmap.md` up to row 9 is archived. The generation report is
`docs/generation/web-report.md`; the record of the run is `docs/generation/web-progress.md`.
`README.md` is the human-facing overview.

## Spec first

- `spec/SPEC.md` is the single source of truth (PROJ-1). Read its section 0 before anything else:
  it is binding (what is binding, conventions, the project rules PROJ-1 to PROJ-14, the tests
  TEST-1 to TEST-8, where things live). Section 9 says how a generation runs.
- Agents never change anything under `spec/` (PROJ-6, TEST-5). Where the spec has a gap or a
  contradiction, follow PROJ-6; a detail the spec leaves to the agent is decided and recorded as
  PROJ-14 says.
- Where an OpenSpec requirement, a scenario or a case disagrees with the spec, the spec applies
  (PROJ-2).
- Never read the tag `v1-final` (the first implementation) or the git history before commit
  4b3df51, which holds it (spec 9.2).
- One platform per generation: never read the code of another platform; its documents in `docs/`
  may be read (PROJ-7).

## Where things are

| Path | What |
|------|------|
| `spec/SPEC.md` | The product spec. Changed only by the product owner. |
| `spec/testdata/` | The pinned elevation tiles and tables of Appendix B. The product owner's. |
| `spec/cases/` | The approved cases with their `spec/cases/README.md` (TEST-4). The product owner's, by merge. |
| `spec/extra-cases/` | Cases a generation adds (TEST-4); a generation adds, nobody changes. Created by the first change that adds a case. |
| `openspec/config.yaml` | Project context and the rules of every artifact. Read it before proposing a change. |
| `openspec/specs/` | The requirements and scenarios of every rule (TEST-1 to TEST-3). |
| `openspec/STEPS.md` | The one step vocabulary of the scenarios, for all three platforms (version 1.2). |
| `openspec/changes/` | Changes in progress; finished ones are under `openspec/changes/archive/`. |
| `web/` | The website with its build, tests, case runner, step definitions and test report. |
| `android/`, `ios/` | The apps. Created by the later generations; never read during another platform's generation. |
| `tools/` | Platform-neutral checks in Node ESM, with node:test self-tests. |
| `scripts/verify-local.sh` | The one script that runs every check of CI locally (PROJ-11). |
| `.github/workflows/ci.yml` | CI. |
| `package.json`, `package-lock.json`, `.nvmrc` | The pinned toolchain: Node 22.23.5, npm 11.21.3, `@fission-ai/openspec@2.3.0`. |
| `.claude/settings.json`, `.claude/hooks/session-start.sh` | The agents' permissions and the session start hook of web sessions (trust-critical, PROJ-3). |
| `docs/roadmap.md` | The changes of the current generation, in order, with their status. |
| `docs/generation/` | The progress record of a run (`docs/generation/web-progress.md`) and the generation reports. |
| `docs/` | The documents of PROJ-12, linked from one index, `docs/README.md`: among them `docs/implementation-overview.md`, `docs/trust-critical-files.md` and `docs/manual-checks.md`. |

`docs/implementation-overview.md` says where each part of an implementation is (PROJ-12); there is
no code map here.

## Workflow: no code without a change

Every piece of work is one OpenSpec change. The workflows are Claude Code skills:

1. `/openspec-explore` (optional): think an idea through, run spikes.
2. `/openspec-propose <change-name>`: creates `openspec/changes/<change-name>/` with the proposal,
   the spec deltas, the design and the tasks, under the rules of `openspec/config.yaml`.
3. Decisions are recorded in the design with the alternatives considered. In a generation,
   nothing waits for approval after the go: the approved spec approves the run (spec 9.3).
4. `/openspec-apply-change`: implement the tasks in order; each ends with its verification step.
5. `/openspec-verify-change`: check the implementation against the change.
6. `/openspec-archive-change`: merge the spec deltas into `openspec/specs/`; update
   `docs/roadmap.md`.

Also installed: `/openspec` (where a change stands, what to do next), `/openspec-update-change`
(revise a change's artifacts) and `/openspec-sync-specs` (merge spec deltas without archiving).

OpenSpec 2.3.0 installs these skills at user level, in `~/.agents/skills/` with links from
`~/.claude/skills/`, not in this repository. In a web session the session start hook installs
them; elsewhere run, once per machine, the two `openspec config set` commands below and then
`openspec init --tools claude` in the repository root (it keeps `openspec/config.yaml`).

A change that changes no spec, such as tooling or code under approved specs, sets
`skip_specs: true` in `openspec/changes/<change-name>/.openspec.yaml`; without it strict
validation fails a change that has no spec deltas. Every change after `add-specs` in this
generation is such a change, except `follow-spec-0-11`, which takes in spec draft 0.11 and the
product owner's fixes of conflicting scenarios.

Useful CLI: `openspec list`, `openspec show <name>`, `openspec status --change <name>`,
`openspec validate --all --strict` (also run by CI), `openspec instructions <artifact> --change
<name>` (what the author of an artifact is told: the context and rules of `openspec/config.yaml`).

## Build and verify

- Install the root dependencies with npm 11.21.3, never with the image's npm 10.9.9, which crashes
  on later installs: `npx -y npm@11.21.3 ci` (Node 22.23.5, see `.nvmrc`). This installs the
  pinned OpenSpec CLI into the root node_modules; `npx openspec <command>` runs it.
- `./scripts/verify-local.sh`: every check of CI, in CI's order. Run it before opening a pull
  request or pushing to a branch that has one (PROJ-11). It refuses to run when the OpenSpec CLI
  is not the version `package.json` pins. `./scripts/verify-local.sh --quick` runs the fastest
  step (today the same OpenSpec validation).
- CI (`.github/workflows/ci.yml`) runs on every pull request, whatever its base, and on pushes to
  `main` and to `web-generation-*`; a push to a branch other than `main` runs only the fast jobs,
  without the browser scenarios (`docs/web-guide.md`). Its one job today, `specs`, validates the
  specs and changes.
  Each later change that adds a check adds its CI job and the same step to the verify script.
- Pins: OpenSpec in `package.json` and `package-lock.json` (CI, the verify script and the hook
  read them); npm 11.21.3 in `packageManager` and in the CI step that installs it; Node in
  `.nvmrc` and `engines`; GitHub actions by commit SHA. To change the OpenSpec version: update
  the devDependency with `npx -y npm@11.21.3 install --save-exact -D @fission-ai/openspec@<version>`,
  run `openspec init --tools claude` again, and commit what changes.
- Global OpenSpec configuration, which the skills are generated from:
  `openspec config set profile custom` and
  `openspec config set workflows '["propose","explore","apply","update","sync","archive","verify"]'`.
- Web sessions: `.claude/hooks/session-start.sh` installs npm 11.21.3, the root dependencies,
  the pinned OpenSpec CLI globally, that configuration and the skills. When it cannot finish, it
  says so in one line at the start of the session; then run the install above yourself.

## Conventions

- Conventional commits: `type(scope): description` (feat, fix, refactor, test, docs, chore,
  build, ci, style). Stage files by name, never with `git add .` or `git add -A`. No attribution
  lines and no session links in commits or pull requests.
- Push branches, never `main`; never merge a pull request: only the product owner merges into
  `main` (PROJ-5).
- Tests are hermetic (TEST-6) and run exactly as written: no loosened tolerance, no changed
  expected value, no skipped step (TEST-7). Calculations are tested by cases within the tolerance
  each case gives (TEST-4).
- English everywhere: specs, scenarios, documents, code, comments, commit messages (PROJ-10).
