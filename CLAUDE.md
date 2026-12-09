# Sunshine

Sunshine shows where and when the sun actually shines in the Alps, with the terrain horizon taken
into account. One specification, `spec/SPEC.md`, generates three implementations: a static
website, an Android app and an iOS app. `README.md` is the human-facing overview.

**Status:** the website is generated (spec/SPEC.md section 9); its pull request waits for the product owner. Progress:
`docs/generation/web-progress.md`.

## Read first

- `spec/SPEC.md`: the single source of truth. Section 0 says what binds; section 9 says how a
  generation runs. Never change it, `spec/testdata/` or `spec/cases/` (PROJ-6).
- `spec/DECISIONS.md` is not an input of a generation.
- Never read the first implementation of Sunshine (git tag `v1-final`) or the code of another
  platform than the one you work on (PROJ-7).

## Where things are

| Path | What |
|------|------|
| `openspec/config.yaml` | Project context and rules. |
| `openspec/specs/` | Requirements and scenarios of every rule (TEST-1, TEST-2). |
| `openspec/STEPS.md` | The one vocabulary of scenario steps, for all platforms. |
| `openspec/changes/` | Changes; finished ones under `openspec/changes/archive/`. |
| `spec/cases/`, `spec/extra-cases/` | Approved cases; cases a generation adds (TEST-4). |
| `web/` | The website, with its build, tests, case runner and test report. |
| `scripts/` | The checks, run locally and in CI. |
| `docs/` | The documents of PROJ-12, the roadmap, the generation reports and progress files. |
| `.github/workflows/ci.yml` | CI. It pins the OpenSpec version. |
| `scripts/verify-local.sh` | The same checks as CI, run locally. |
| `.claude/hooks/session-start.sh` | Web sessions only: installs the pinned OpenSpec CLI and the website's dependencies. |

`docs/implementation-overview.md` is the code map of each implementation; a change that adds,
moves or removes a part updates it.

## Workflow

Every piece of work is one OpenSpec change: `/openspec-propose <change-name>`, then
`/openspec-apply-change`, `/openspec-verify-change` and `/openspec-archive-change`
(`/openspec-explore` to think first). After a spec revision, one change per platform (PROJ-9).

Useful CLI: `openspec list`, `openspec show <name>`, `openspec validate --all --strict`.

## Build and verify

- `./scripts/verify-local.sh`: every check of CI, in CI's order. Run before every push; a pull
  request is opened only when it passes (PROJ-11).
- OpenSpec is pinned to 2.3.0 in `.github/workflows/ci.yml` and `.claude/hooks/session-start.sh`.
  Outside web sessions: `npm install -g @fission-ai/openspec@2.3.0`, then
  `openspec config set profile custom` and
  `openspec config set workflows '["propose","explore","apply","update","sync","archive","verify"]'`.
- The website: `docs/user-manual.md`.

## Conventions

- Conventional commits, `type(scope): description`; stage files individually.
- The linter at zero issues; no suppression without a written reason.
- Tests never loosen a tolerance, change an expected value or skip a step (TEST-7); they are
  hermetic (TEST-6).
- English everywhere (PROJ-10). Only the product owner merges (PROJ-5).
