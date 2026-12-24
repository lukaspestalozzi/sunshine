#!/bin/bash
# Local verification: every check that CI runs (.github/workflows/ci.yml), in the same order and
# with the same pinned tools (GEN-9). Trust-critical (QA-8).
#
#   1. openspec validate --all --strict       - OpenSpec specs and changes (CI job `specs`)
#   2. node --test tools/spec/test/           - the spec tooling's own tests (CI job `specs`)
#   3. node tools/spec/lint.mjs               - format and steps of every scenario (CI job `specs`)
#   4. node tools/spec/rule-check.mjs         - every rule has its requirements (CI job `specs`)
#   5. node tools/spec/manual-checks.mjs --check - docs/manual-checks.md (CI job `specs`)
#   6. node --test tools/checks/test/         - the tests of the checks (CI job `specs`)
#   7. node tools/checks/trust.mjs --check    - docs/trust-critical-files.md (CI job `specs`)
#   8. pnpm --dir web install --frozen-lockfile - the website's pinned dependencies (CI job `web-checks`)
#   9. pnpm --dir web lint                    - Biome and the boundary check (CI job `web-checks`)
#  10. pnpm --dir web typecheck               - the website's types (CI job `web-checks`)
#  11. pnpm --dir web test:unit               - the website's unit tests (CI job `web-checks`)
#  12. pnpm --dir web build                   - the website's static files (CI job `web-checks`)
#  13. pnpm --dir web test:cases              - the website's cases (CI job `web-cases`)
#  14. node tools/checks/report-check.mjs --only cases - the part of the cases (CI job `web-cases`)
#  15. node android/scripts/run.mjs setup     - JDK 21, the Android SDK and Gradle's cache (CI jobs
#                                               `android-checks`, `android-unit`,
#                                               `android-unit-harness`, `android-build`,
#                                               `android-lint` and `android-cases`)
#  16. node android/scripts/run.mjs style     - the Android boundary check and ktlint (CI job `android-checks`)
#  17. node android/scripts/run.mjs unit --modules applib-ui - the unit tests of applib's package
#                                               sunshine.app.ui and its packages (CI job `android-checks`)
#  18. node android/scripts/run.mjs unit --modules core,applib-other,scripts - the unit tests of
#                                               core and of applib's other packages, and node --test
#                                               android/scripts/ (CI job `android-unit`)
#  19. node android/scripts/run.mjs unit --modules harness,app - the unit tests of harness and app
#                                               (CI job `android-unit-harness`); 17 to 19 are
#                                               `run.mjs unit`
#  20. node android/scripts/run.mjs apks      - the APKs and their checks (CI job `android-build`)
#  21. node android/scripts/run.mjs lint      - Android Lint, Licensee, the notices (CI job `android-lint`)
#  22. node android/scripts/run.mjs cases     - the Android cases on the JVM (CI job `android-cases`)
#  23. node tools/checks/report-check.mjs --platform android --only cases - their part (CI job `android-cases`)
#  24. node ios/scripts/run.mjs setup         - Swift as ios/.swift-version pins it, SQLite's header,
#                                               the vendored sources (every iOS CI job)
#  25. node ios/scripts/run.mjs style         - the iOS boundary check, swift format, the licence
#                                               notices (CI job `ios-checks`)
#  26. node --test ios/scripts/               - the tests of the iOS scripts (CI job `ios-checks`)
#  27. node ios/scripts/run.mjs build         - the portable package of the iPhone app (CI job `ios-checks`)
#  28. node ios/scripts/run.mjs unit          - the unit tests of all its modules (CI jobs
#                                               `ios-unit-core`, `ios-unit-app` and
#                                               `ios-unit-harness`, by module)
#  29. node ios/scripts/run.mjs cases         - the iOS cases and their report check (CI job
#                                               `ios-cases`), when ios/harness/ci.json has the job
#  30. node ios/scripts/run.mjs selftest --complete - the self-test of the iOS harness on the model device
#                                               (CI job `ios-model-selftest`)
#   and, as CI does for a pull request only, when BASE_REF names the pull request's base:
#   - node tools/checks/ci-plan.mjs --event pull_request - which platforms' full jobs the pull
#                                               request runs on CI, printed (CI job `plan`, DX-4);
#                                               this script still runs every step below, whatever
#                                               the plan says
#   - pnpm --dir web test:selftest            - the self-test of the scenario harness (CI job `web-scenarios`)
#   - pnpm --dir web test:scenarios           - every scenario, as one shard (CI job `web-scenarios`);
#                                               about 40 min on 4 cores. Outside CI, a run whose only
#                                               failures are scenarios of a browser engine that is not
#                                               installed here passes this step with a [NOTE]; the
#                                               report check at the end decides on them (D9 gap 2)
#   - node tools/spec/scenario-check.mjs --platform web --dir web/tests/.features - the copies
#                                               that ran are the specs' scenarios (QA-1; CI job `web-scenarios`, shard 1)
#   - pnpm --dir web test:timing              - the timing scenarios (CI job `web-timing`)
#   - node tools/checks/merge-reports.mjs     - the three parts as one report (CI job `report-web`)
#   - node web/scripts/verify-report.mjs      - the report check on it (CI job `report-web`); the
#                                               scenarios of a browser engine that is installed in
#                                               CI only may fail here, and are named in a [NOTE]
#   - node android/scripts/run.mjs selftest   - the self-test of the Android harness (CI job `android-jvm`, shard 1)
#   - node android/scripts/run.mjs scenarios  - every Android scenario on the JVM, as one part `jvm`
#                                               (CI job `android-jvm` in two shards); one JVM, see
#                                               android/README.md for its duration
#   - node android/scripts/verify-jvm-report.mjs - every JVM scenario ran once and passed (CI job
#                                               `android-jvm-report`)
#   and, where this machine has KVM (/dev/kvm readable and writable), the emulator's steps, which
#   make the Android test report (design D6.3, D7); without KVM the script says so in a [NOTE]
#   and does not fail on it: `[NOTE] no KVM: the emulator run, which is the Android test report,
#   runs in CI only`:
#   - android/scripts/emulator.sh default     - the emulator of the profile `default`
#   every scenario, the self-test and the cases from the driver (change emulator-driver):
#   - node android/scripts/emulator-run.mjs --shard 1/1 - its scenarios as one part
#                                               `shard-1` (CI job `android-emulator`, in shards)
#   - node android/scripts/emulator-run.mjs --restarts - the restarts set, whose scenarios
#                                               restart the device (CI job `android-restarts`)
#   - node android/scripts/emulator-run.mjs --selftest --complete - the harness's whole
#                                               self-test on it and its checks with `--complete`
#                                               (CI jobs `android-emulator-selftest`, in parts,
#                                               `android-restarts`, its restarts set's part, and
#                                               `android-emulator-selftest-complete`, their union)
#   - node android/scripts/emulator-run.mjs --timing - the timing scenarios (CI job `android-timing`)
#   - the other profiles one after another, into the part `shard-2` (CI job `android-devices`)
#   - node android/scripts/emulator-run.mjs --cases and its report check (CI job `android-timing`, after the timing scenarios)
#   - node android/scripts/app-start.mjs      - the delivered APK alone, started offline by its
#                                               launcher intent: its process lives, no crash or
#                                               ANR, the map screen (same job, after the cases)
#   - node tools/checks/merge-reports.mjs and report-check.mjs - the Android test report (CI job
#                                               `report-android`): complete, every test passed
#   - node ios/scripts/run.mjs scenarios      - every iOS scenario that the model device can run, and
#                                               the check of its report (CI jobs `ios-model`,
#                                               `ios-model-report`), when ios/harness/ci.json has it
#   and, on a Mac with the app's Xcode, the simulator's steps, which make the iOS test report; on
#   another machine the script names them in a [NOTE] and does not fail on them. Those of a job that
#   ios/harness/ci.json does not have say so and pass (ios/scripts/ci-plan.mjs):
#   - node ios/scripts/run.mjs app            - the app, the harness app, Hands (CI job `ios-build`)
#   - node ios/scripts/run.mjs sim selftest, scenarios, process, timing, cases, devices, restarts,
#     gallery                                   (CI jobs `ios-selftest`, `ios-scenarios`,
#                                               `ios-process`, `ios-timing`, `ios-devices`,
#                                               `ios-restarts`)
#   - node tools/checks/merge-reports.mjs and report-check.mjs - the iOS test report (CI job
#                                               `report-ios`). The job `ios27` needs another Xcode, and
#                                               the delivered app's start (`sim start`, CI job
#                                               `ios-restarts`) a machine without the map servers: CI only
#   - node tools/checks/lock.mjs --base       - the lock of QA-5 (CI job `lock`)
#   - node tools/checks/trust.mjs --changed   - the listing of QA-8 (CI job `review-list`)
#
# Usage:
#   ./scripts/verify-local.sh          # the steps that CI runs on every push
#   BASE_REF=origin/main ./scripts/verify-local.sh
#                                      # all steps, as CI runs them for a pull request into main:
#                                      # to reproduce CI's pull request run locally (GEN-9)
#   ./scripts/verify-local.sh --quick  # the quick local check (DX-3: at most 1 min); the website's
#                                      # dependencies (step 8), the Android toolchain (step 15)
#                                      # and the Swift toolchain (step 24) must be installed once
#                                      # before it
#
# BASE_REF must be the base branch as the remote has it now (git fetch origin main): the lock and
# the listing compare HEAD with its merge base with that commit.
#
# Requirements: Node in the version of .node-version, which CI installs (the tools run on Node
# 22.20 or newer, but the local check runs on CI's Node, so this script refuses another), and
# pnpm, then `pnpm install --frozen-lockfile` in the repository root. The OpenSpec CLI is taken
# from node_modules/.bin; its version must be the one pnpm-lock.yaml records, which is what CI
# installs. The website's tools are installed by step 8 from web/pnpm-lock.yaml. The Android steps
# need JDK 21 and the Android SDK (ANDROID_HOME, else /opt/android-sdk); step 15 checks both and
# installs the SDK platform when it is missing (android/README.md). The emulator's steps need KVM
# and the SDK's emulator, which android/scripts/emulator.sh installs (android/README.md). The iOS
# steps need libsqlite3-dev and Swift; step 24 checks both and installs the pinned Swift when the
# PATH has another (ios/README.md).
#
# Adding a step: one line in STEPS below (and in QUICK_STEPS if it belongs to the quick check),
# or in PR_STEPS for a job that CI runs for pull requests only, in the same commit as its CI job.

set -u
PROJECT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$PROJECT_DIR"

# The file that pins the OpenSpec version. CI installs that version, so this script refuses another.
PIN_FILE="pnpm-lock.yaml"
# The file that pins Node (GEN-9). CI installs that version (.github/actions/setup-tools), so this
# script refuses another.
NODE_PIN_FILE=".node-version"
# The root devDependencies come first, as with `pnpm exec` on CI.
export PATH="$PROJECT_DIR/node_modules/.bin:$PATH"

if [ -t 1 ]; then
    RED=$'\033[0;31m' GREEN=$'\033[0;32m' YELLOW=$'\033[1;33m' NC=$'\033[0m'
else
    RED='' GREEN='' YELLOW='' NC=''
fi

# One shell command line per step, in CI's order. Put a step that contains $ or backticks in
# single quotes, so that it is expanded when the step runs and not when this script starts.
STEPS=(
    "openspec validate --all --strict --no-interactive"
    "node --test tools/spec/test/"
    "node tools/spec/lint.mjs"
    "node tools/spec/rule-check.mjs"
    "node tools/spec/manual-checks.mjs --check"
    "node --test tools/checks/test/"
    "node tools/checks/trust.mjs --check"
    "pnpm --dir web install --frozen-lockfile"
    "pnpm --dir web lint"
    "pnpm --dir web typecheck"
    "pnpm --dir web test:unit"
    "pnpm --dir web build"
    "pnpm --dir web test:cases"
    "node tools/checks/report-check.mjs --platform web --report web/reports/cases.json --only cases"
    "node android/scripts/run.mjs setup"
    "node android/scripts/run.mjs style"
    "node android/scripts/run.mjs unit --modules applib-ui"
    "node android/scripts/run.mjs unit --modules core,applib-other,scripts"
    "node android/scripts/run.mjs unit --modules harness,app"
    "node android/scripts/run.mjs apks"
    "node android/scripts/run.mjs lint"
    "node android/scripts/run.mjs cases"
    "node tools/checks/report-check.mjs --platform android --report android/reports/cases.json --only cases"
    "node ios/scripts/run.mjs setup"
    "node ios/scripts/run.mjs style"
    "node --test ios/scripts/"
    "node ios/scripts/run.mjs build"
    "node ios/scripts/run.mjs unit"
    "node ios/scripts/ci-plan.mjs --has cases --run 'node ios/scripts/run.mjs cases'"
    "node ios/scripts/run.mjs selftest --complete"
)
# The emulator's steps (design D6.3, D7), every one from the driver (change emulator-driver), in the
# order of CI's jobs android-emulator, android-restarts (the restarts set), android-emulator-selftest
# with android-emulator-selftest-complete, android-timing (the timing scenarios, then the cases),
# android-devices and report-android, where this machine has KVM. One
# emulator at a time: the profile `default` runs all its scenarios as the one shard `shard-1` and
# the whole self-test as one run, the other profiles (`emulator-run.mjs --plan`) write `shard-2`.
KVM_DEVICE="${KVM_DEVICE:-/dev/kvm}"
EMULATOR_STEPS=()
NO_KVM=0
if [ -r "$KVM_DEVICE" ] && [ -w "$KVM_DEVICE" ]; then
    EMULATOR_STEPS=(
        "bash android/scripts/emulator.sh stop && bash android/scripts/emulator.sh default"
        "rm -f android/reports/shard-*.json; node android/scripts/emulator-run.mjs --shard 1/1"
        "node android/scripts/emulator-run.mjs --restarts --compiled"
        "node android/scripts/emulator-run.mjs --selftest --complete --compiled"
        "node android/scripts/emulator-run.mjs --timing --compiled"
        "node android/scripts/emulator-run.mjs --cases"
        "node tools/checks/report-check.mjs --platform android --report android/reports/device-cases.json --only cases"
        "node android/scripts/app-start.mjs"
        'code=0; for p in $(node android/scripts/emulator-run.mjs --plan --compiled | sed -n "s/^device-profiles=//p"); do bash android/scripts/emulator.sh stop; if bash android/scripts/emulator.sh "$p"; then node android/scripts/emulator-run.mjs --compiled --profile "$p" --part shard-2 --append || code=1; else code=1; fi; done; bash android/scripts/emulator.sh stop; exit "$code"'
        "bash android/scripts/emulator.sh stop"
        "node tools/checks/merge-reports.mjs --out android/reports/android-test-report.json android/reports/cases.json android/reports/shard-1.json android/reports/restarts.json android/reports/shard-2.json android/reports/timing.json"
        "node tools/checks/report-check.mjs --platform android --report android/reports/android-test-report.json"
    )
else
    NO_KVM=1
fi
# The steps of the iPhone app on the simulator (design D7.1 of the change ios-app): on a Mac only.
SIMULATOR_STEPS=(
    "node ios/scripts/run.mjs app"
    "node ios/scripts/ci-plan.mjs --has selftest --run 'node ios/scripts/run.mjs sim selftest'"
    "node ios/scripts/ci-plan.mjs --has scenarios --run 'node ios/scripts/run.mjs sim scenarios'"
    "node ios/scripts/ci-plan.mjs --has process --run 'node ios/scripts/run.mjs sim process'"
    "node ios/scripts/ci-plan.mjs --has timing --run 'node ios/scripts/run.mjs sim timing && node ios/scripts/run.mjs sim cases'"
    "node ios/scripts/ci-plan.mjs --has devices --run 'rm -f ios/reports/devices*.json; node ios/scripts/run.mjs sim devices'"
    "node ios/scripts/ci-plan.mjs --has restarts --run 'node ios/scripts/run.mjs sim restarts'"
    "node ios/scripts/ci-plan.mjs --has devices --run 'node ios/scripts/run.mjs sim gallery'"
    "node ios/scripts/ci-plan.mjs --has scenarios --run 'node tools/checks/merge-reports.mjs --out ios/reports/ios-test-report.json ios/reports/cases.json ios/reports/shard-1.json ios/reports/process.json ios/reports/timing.json ios/reports/devices*.json ios/reports/restarts.json && node tools/checks/report-check.mjs --platform ios --report ios/reports/ios-test-report.json'"
)
NO_XCODE=()
if [ "$(uname -s)" != Darwin ]; then
    NO_XCODE=("${SIMULATOR_STEPS[@]}")
    SIMULATOR_STEPS=()
fi
# The steps of the jobs that CI runs for a pull request only: the scenario suites, the report,
# and the two jobs that need the pull request's base. They run when BASE_REF names that base.
# The listing goes to the job summary on CI; here only its exit code counts.
PR_STEPS=(
    'node tools/checks/ci-plan.mjs --event pull_request --ref HEAD --base "$BASE_REF"'
    "pnpm --dir web test:selftest"
    'rm -f web/reports/shard-1.json; pnpm --dir web test:scenarios; rc=$?; if [ "$rc" -eq 1 ] && [ -z "${CI:-}" ] && node -e "$ENGINES_ONLY" web/reports/shard-1.json; then rc=0; fi; exit "$rc"'
    "node tools/spec/scenario-check.mjs --platform web --dir web/tests/.features"
    "pnpm --dir web test:timing"
    "node tools/checks/merge-reports.mjs --out web/reports/web-test-report.json web/reports/cases.json web/reports/shard-1.json web/reports/timing.json"
    "node web/scripts/verify-report.mjs"
    "node android/scripts/run.mjs selftest"
    "rm -f android/reports/jvm.json android/reports/jvm-shard-*.json; node android/scripts/run.mjs scenarios"
    "node android/scripts/verify-jvm-report.mjs"
    ${EMULATOR_STEPS[@]+"${EMULATOR_STEPS[@]}"}
    "node ios/scripts/ci-plan.mjs --has model --run 'node ios/scripts/run.mjs scenarios && node ios/scripts/verify-model-report.mjs ios/reports/model.json'"
    ${SIMULATOR_STEPS[@]+"${SIMULATOR_STEPS[@]}"}
    'node tools/checks/lock.mjs --base "$BASE_REF"'
    'node tools/checks/trust.mjs --changed --base "$BASE_REF" > /dev/null'
)
# The steps of --quick: the fastest checks, together at most 1 min (DX-3).
QUICK_STEPS=(
    "openspec validate --all --strict --no-interactive"
    "node --test tools/spec/test/"
    "node tools/spec/lint.mjs"
    "node tools/spec/rule-check.mjs"
    "node tools/spec/manual-checks.mjs --check"
    "node --test tools/checks/test/"
    "node tools/checks/trust.mjs --check"
    "pnpm --dir web lint"
    "pnpm --dir web typecheck"
    "node --test android/scripts/"
    "node android/scripts/run.mjs style"
    "node --test ios/scripts/"
    "node ios/scripts/run.mjs style"
)

PR_STEPS_LEFT_OUT=0
case "${1:-}" in
    "")
        if [ -n "${BASE_REF:-}" ]; then
            export BASE_REF
            STEPS+=("${PR_STEPS[@]}")
        else
            PR_STEPS_LEFT_OUT=${#PR_STEPS[@]}
        fi
        ;;
    --quick) STEPS=("${QUICK_STEPS[@]}") ;;
    --help | -h)
        # The comment block above, without the shebang line.
        awk 'NR > 1 && /^#/ { sub(/^# ?/, ""); print; next } NR > 1 { exit }' "$0"
        exit 0
        ;;
    *)
        echo "Unknown option: $1 (see --help)"
        exit 1
        ;;
esac

# Every step runs Node: it must be the version CI installs, so that both run the same tools (GEN-9).
NODE_VERSION="$(tr -d '[:space:]' < "$NODE_PIN_FILE" 2> /dev/null || true)"
if [ -z "$NODE_VERSION" ]; then
    echo "${RED}[FAIL]${NC} no pinned Node version found in $NODE_PIN_FILE"
    exit 1
fi
installed="$(node --version 2> /dev/null || true)"
if [ "$installed" != "v$NODE_VERSION" ]; then
    echo "${RED}[FAIL]${NC} node ${installed:-not found}, CI uses v$NODE_VERSION:" \
        "install that version (it is pinned in $NODE_PIN_FILE) and put it first on the PATH"
    exit 1
fi

# Only where a step runs the OpenSpec CLI: it must be the version CI installs, so that both
# validate by the same rules.
if printf '%s\n' "${STEPS[@]}" | grep -q '^openspec '; then
    OPENSPEC_VERSION="$(grep -oE '@fission-ai/openspec@[0-9][0-9.]*' "$PIN_FILE" 2> /dev/null | head -n 1 | cut -d@ -f3)"
    if [ -z "$OPENSPEC_VERSION" ]; then
        echo "${RED}[FAIL]${NC} no pinned OpenSpec version found in $PIN_FILE"
        exit 1
    fi
    installed="$(openspec --version 2> /dev/null || true)"
    if [ "$installed" != "$OPENSPEC_VERSION" ]; then
        echo "${RED}[FAIL]${NC} openspec ${installed:-not found}, CI uses $OPENSPEC_VERSION:" \
            "run pnpm install --frozen-lockfile in $PROJECT_DIR"
        exit 1
    fi
fi
export OPENSPEC_TELEMETRY=0

# D9 gap 2: Firefox and WebKit are installed in CI only, and the local run never skips their
# scenarios; where an engine is missing they fail with "browser not installed". The scenario step
# passes outside CI when these are its only failures, so that the report check of the last web
# step (web/scripts/verify-report.mjs) decides on them as it does in CI's job `report-web`: it
# tolerates exactly these failures with its own [NOTE], and nothing else. Reads the part
# web/reports/shard-1.json; exits 1 for any other failure, or when no part was written.
export ENGINES_ONLY='
const part = JSON.parse(require("node:fs").readFileSync(process.argv[1], "utf8"));
const failed = (part.scenarios ?? []).filter((s) => s.result !== "passed");
const missingEngine = (s) => s.result === "failed" && (s.failedStep?.message ?? "").startsWith("browser not installed");
if (failed.length === 0 || !failed.every(missingEngine)) process.exit(1);
for (const s of failed)
  console.log(`[NOTE] ${s.capability}: ${s.name}: browser not installed here; CI runs it, the report check below decides (D9 gap 2)`);
'

# Every step runs, so that one run shows all failures.
failed=0
for i in "${!STEPS[@]}"; do
    echo
    echo "${YELLOW}=== Step $((i + 1))/${#STEPS[@]}: ${STEPS[$i]} ===${NC}"
    if bash -c "${STEPS[$i]}"; then
        echo "${GREEN}[PASS]${NC} ${STEPS[$i]}"
    else
        echo "${RED}[FAIL]${NC} ${STEPS[$i]}"
        failed=$((failed + 1))
    fi
done

echo
if [ "$NO_KVM" -eq 1 ] && [ "${1:-}" != "--quick" ]; then
    echo "${YELLOW}[NOTE]${NC} no KVM: the emulator run, which is the Android test report, runs in CI only"
fi
if [ "${#NO_XCODE[@]}" -gt 0 ] && [ "${1:-}" != "--quick" ]; then
    echo "${YELLOW}[NOTE]${NC} no Mac: these steps of the iPhone app, which make its test report, run in CI only:"
    printf '         %s\n' "${NO_XCODE[@]}"
fi
if [ "$failed" -gt 0 ]; then
    echo "${RED}[FAIL]${NC} $failed of ${#STEPS[@]} steps failed"
    exit 1
fi
echo "${GREEN}[PASS]${NC} All ${#STEPS[@]} steps passed"
if [ "$PR_STEPS_LEFT_OUT" -gt 0 ]; then
    echo "${YELLOW}[NOTE]${NC} The $PR_STEPS_LEFT_OUT steps that CI runs for a pull request only (the website's scenarios," \
        "its timing scenarios and its test report, the Android self-test and JVM scenarios, the iOS scenarios on the model, the lock of QA-5, the listing of QA-8) did not run: no BASE_REF. CI runs them on the draft pull request; to run them here:" \
        "BASE_REF=origin/main $0 (GEN-9)."
fi
