# Design

## Context

STEPS 3.3 lists `{accuracy}` as `with an accuracy of {distance}`; `without an accuracy` (apps).
Step 27 defaults to 10 m. The value was meant to test that the dot shows no accuracy circle
for a position without one (POS-4). Research on 2026-12-18 found that no test provider on
Android 10 to 17 passes such a location on, and that iOS and the web cannot produce one either.

## Decisions

- **Remove the value, not mark it a limit.** The product owner chose removal (decision 1). A
  value no platform can produce tests nothing.
- **Version 1.5.** Spec draft 0.13 (PR 49) took STEPS 1.4 and merged first, so this change is
  1.5, for draft 0.13.
- **The harness types follow.** The Android `Accuracy` carries a metre value, not a nullable
  one, and `Device.Positions.give` takes a `Double`; the emulator's refusal for a missing
  accuracy goes. The web reader returns a number. The app's own `Position.accuracyM` stays
  nullable (non-goal in the proposal).

## Risks

- The lock job fails on the changed STEPS line until Q merges; that is QA-5 working.
