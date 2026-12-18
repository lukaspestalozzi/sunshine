# Emulator keyboard in a dialog

## Why

The self-test "Step 81 closes an open dialog" failed now and then on CI, also on `main` (push runs
50316437634 and 50362445345; PR 53's run 50362964242): after the back, `#choice-dialog` was
still shown. The logcat shows why. The dialog opened while the on-screen keyboard was still
hiding (`IME_INSETS_HIDE_ANIMATION`), and the back went to the keyboard
(`onRequestHide … HIDE_SOFT_INPUT_REQUEST_HIDE_WITH_CONTROL fromUser true`) instead of the dialog.
A step waits for the keyboard's motion (STEPS.md 5.2), but the emulator's device read it only on
the activity's window. An open dialog's window holds the input, and its keyboard motion went
unseen.

Off-roadmap: a harness fix; no roadmap row.

## What Changes

- `EmuDevice.platformMotion` reads the keyboard's motion on every window of the app's process
  (`WindowManagerGlobal.mViews`, hidden API): the window with the input counts as before (asked
  for and not shown, asked away and shown, or running), and every other window counts while a
  motion runs there.

## Non-goals

- No change to the app, the spec, STEPS.md or what step 81 does.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

None. Tooling only (`skip_specs: true`).

## Impact

- Spec rules touched: STEPS.md 5.2 (the wait for the platform's motions) is met on the emulator
  when a dialog is open.
- Trust-critical files (QA-8): the harness code of the step definitions
  (`android/app/src/*/kotlin/**`).
