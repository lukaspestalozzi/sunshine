# tools/checks: the shared checks that the trust in a generation rests on

Zero-dependency Node 22 ES modules, beside `tools/spec/` and built on it. They check what no
platform can check for itself: that a test report is complete (QA-3), that the product owner's
expectations are unchanged (QA-5), and that the list of trust-critical files is whole (QA-8).

**Every file in this folder is trust-critical (QA-8):** the commands, `lib/` and the tests.
`docs/trust-critical-files.md` lists them as `tools/checks/**`.

## Commands

Run from anywhere; every command takes `--root <repository>` (default: the repository that holds
this folder). An unknown option is a usage error: no command has an option, a file or an
environment variable that accepts a finding.

| Command | What it does | Exit codes |
| --- | --- | --- |
| `node tools/checks/report-check.mjs --platform <android\|ios\|web> --report <file> [--in-process <file>] [--only cases] [--commit <id>] [--summary <file>]` | The report check of QA-3: compares a platform's test report with its scenarios in `openspec/specs/` (manual checks excluded) and its cases in `spec/cases/` and `spec/extra-cases/`. | 0 complete, all passed; 3 complete, but tests failed; 1 incomplete; 2 could not run |
| `node tools/checks/merge-reports.mjs --out <file> <part.json>…` | Merges the partial reports of shards, the timing job and the case runner into the platform's report. | 0 written; 1 the parts do not merge, nothing written; 2 usage |
| `node tools/checks/lock.mjs --base <ref>` | The lock of QA-5: fails when HEAD changes a locked expectation against its merge base with the base branch. | 0 nothing locked changed; 1 findings; 2 could not run |
| `node tools/checks/ci-plan.mjs --event <name> --ref <ref> [--base <ref>]` | The plan of a CI run (DX-4): prints, for the job `plan`, which platforms' full jobs the run holds (`web`, `android`, `ios`), the emulator's `tier` and whether the emulator's self-test runs. | 0 printed; 2 could not run, nothing printed |
| `node tools/checks/trust.mjs --check` | Checks `docs/trust-critical-files.md` against the files of the repository (QA-8). | 0; 1 findings; 2 could not run |
| `node tools/checks/trust.mjs --list` | Prints every file that the list names. | 0; 2 |
| `node tools/checks/trust.mjs --changed --base <ref> [--max-bytes <n>]` | Prints, as Markdown for a CI job summary, the trust-critical files and the scenarios that HEAD changes against its merge base with the base. | 0 printed; 2 could not run |
| `node --test tools/checks/test/` | The tests of these tools (about 20 s). | 0 pass |

Exit code 2 always means that the command itself could not run (a wrong argument, an unknown base,
specs that cannot be listed): never a verdict.

## The test report (`lib/report.mjs`, `report-check.mjs`, `merge-reports.mjs`)

`docs/test-report.md` defines the format, the results, the merge, the findings of the report check
and what each platform's generation does to produce and check its report. In short:

- A report is one JSON file per platform run: `format`, `platform`, `commit`, `parts`, and one
  entry per scenario (capability, name, result, duration, the failing step) and per case (name,
  result, each failing value with its expected and actual value and tolerance).
- A result is `passed` or `failed`. `skipped`, `pending`, `expected-to-fail` and `retried` can be
  written, and the report check fails on each. The reader refuses any other result and any unknown
  field.
- The report check exits with 0 only for a complete report whose tests all passed. A complete
  report with failed tests exits with 3, so that CI shows "complete, but red" apart from
  "incomplete" (1). The check never turns a red test green (QA-2).
- What a platform must report comes from `tools/spec/list.mjs` (the scenarios tagged with the
  platform, without manual checks) and from the case folders (`lib/expected.mjs`).
- With `--in-process <file>` the check reads two runs of a pull request (DX-4, `openspec/STEPS.md`
  4.8): `--report` is the device's report, and the in-process report gives the result of a
  scenario only where it is no device scenario (`device` in the listing), no timing scenario and
  no case scenario. A scenario in both reports with two results is the finding `runs-differ`.
- Without it, on a platform that has device scenarios, the failed scenarios that are none are
  also named on their own: no pull request ran them on the device.

## The plan of a run (`ci-plan.mjs`)

A push to `main` runs everything. A pull request runs the full jobs of the platforms that its
changed files touch; the files are those that differ between HEAD and its merge base with
`--base`, read as the lock reads them. Each file is sorted by the first row that holds it:

| Path | Touches |
| --- | --- |
| `web/`, `android/`, `ios/` | that platform |
| `docs/`, `openspec/changes/`, `.claude/`, `.agents/`, and in the root `*.md`, `LICENSE`, `NOTICE` | nothing |
| every other path | every platform |

A path that the table does not name runs everything, so the table can only err towards more
tests. The fast jobs run on every push whatever the plan says. `tier` is `pull-request` or
`main` (`openspec/STEPS.md` 4.8), and `none` for a run that holds no full job. The emulator's
self-test (`android-device-selftest`) runs on `main`, and in a pull request when a changed file
touches every platform or lies in `android/` outside the app's own sources: `android/core/src/`,
`android/applib/src/` and `android/app/src/main/`, without the seam, the hook and `:app`'s
Kotlin, which belong to the harness. A new platform adds its folder to `PLATFORMS` in the
command and its output to the job `plan`.

## The lock (`lock.mjs`)

`lock.mjs --base <ref>` compares the commit HEAD with its merge base with `<ref>` (with each of
them, if there are several). The working tree is not read.

| Change between the merge base and HEAD | Verdict |
| --- | --- |
| `spec/SPEC.md` added, changed or removed | fails |
| A file in `spec/testdata/` or `spec/cases/` added, changed or removed (also `spec/cases/README.md`) | fails |
| A file in `spec/extra-cases/<name>/` changed or removed, or added while the merge base already holds the case | fails |
| A file in `spec/extra-cases/` outside a case folder | fails |
| A new case in `spec/extra-cases/` with the name of a case in `spec/cases/` | fails (QA-4) |
| Any other file under `spec/` added, changed or removed, such as `spec/notes.md` | fails (GEN-5) |
| A line that the merge base's `openspec/STEPS.md` holds changed, deleted or moved | fails |
| A new case: a folder `spec/extra-cases/<name>/` of which the merge base holds no file, with a name that `spec/cases/` does not hold | passes |
| A case moved unchanged from `spec/extra-cases/<name>/` to `spec/cases/<name>/` | passes |
| Lines added to `openspec/STEPS.md` | passes |
| Anything outside `spec/` and `openspec/STEPS.md` | passes |

- **Changed** means another content or another mode (executable, symbolic link). A renamed file is
  removed in one place and added in the other.
- **Moved unchanged** means: the merge base holds no `spec/cases/<name>/`, HEAD holds no
  `spec/extra-cases/<name>/`, and `spec/cases/<name>/` in HEAD holds exactly the files of
  `spec/extra-cases/<name>/` in the merge base, each with the same content and mode. A case that is
  copied, renamed, or moved with one file changed, missing or added fails.
- **A line that the base holds.** `openspec/STEPS.md` is read as bytes and cut at every line feed;
  a missing line feed at the end of the file changes no line. The lock passes exactly when the
  merge base's lines, every occurrence of each, in their order, are found in HEAD's file in the
  same order: HEAD's file is the base's file with lines inserted, and nothing else. So an edited
  line (also in its white space or its line ending), a deleted line and a line moved to another
  place each fail. Of a line that the base holds several times (an empty line, a table's
  separator), HEAD must hold every occurrence between the same lines of the base as before:
  adding the same text elsewhere does not make up for a deleted one. The lines named in the output
  are the base's lines outside a longest common subsequence of the two files (at most 40 are
  named, the rest counted).
- **No way to accept.** The lock is not a required check: the product owner merges such a change
  knowing that it fails (QA-5).

## The trust-critical list (`trust.mjs`)

`docs/trust-critical-files.md` holds the list and describes its own format. `trust.mjs --check`
fails when a listed glob matches no file, when a file whose kind shows in its path is not listed
(`derivedKind` in `trust.mjs`), and when a kind that every platform adds (`PLATFORM_KINDS`: step
definitions, case runner, report writer, test configuration) has no row for a platform or still
reads "added by the platform's generation" although the platform's folder exists. It reads the
files that git tracks or would track in the working tree, so its verdict is the same before and
after a commit.

`trust.mjs --changed --base <ref>` counts a changed file as trust-critical when the list of HEAD
or of the merge base names it, or its kind shows in its path. A scenario is its capability and
name; it is changed when its requirement, its tag line or one of its steps (keyword, text, data
table) differs. Paths, names and tags are written in backticks, because GitHub notifies the
account of a bare `@name` (`openspec/STEPS.md` 2.7). The globs: `lib/glob.mjs`.

## Where the checks run

| Check | CI (`.github/workflows/ci.yml`) | `scripts/verify-local.sh` |
| --- | --- | --- |
| `node --test tools/checks/test/` | job `specs`, every push | always |
| `trust.mjs --check` | job `specs`, every push | always |
| `lock.mjs --base origin/<base branch>` | job `lock`, pull requests only, not a required check | when `BASE_REF` names the base |
| `trust.mjs --changed --base origin/<base branch>` | job `review-list`, pull requests only, written to the job summary | when `BASE_REF` names the base |
| `report-check.mjs`, `merge-reports.mjs` | wired by each platform's generation (`docs/test-report.md` section 6) | the same |

## Tests

`node --test tools/checks/test/` (Node 22 loads the folder through `test/index.js`, which imports
every `*.test.mjs`).

- `harness-proof.test.mjs`: the shared part of GEN-13 point 2, cited by the generation report:
  "harness proof (GEN-13 point 2): a scenario missing from a report fails the report check" and
  "harness proof (GEN-13 point 2): a changed case fails the lock".
- `report.test.mjs`, `merge-reports.test.mjs`, `report-check.test.mjs`: the format, the merge and
  the check, on the fixture capability of `tools/spec/test/fixtures/valid/` and, once, on the real
  specs and cases of the repository.
- `lock.test.mjs`: each class of change, failing and passing, in real git repositories in
  temporary folders.
- `trust.test.mjs`: the globs, the list's format, the check and the listing, in git repositories
  in temporary folders, and the check on the real repository.
