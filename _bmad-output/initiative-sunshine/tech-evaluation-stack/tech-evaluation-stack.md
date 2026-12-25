---
title: "The stack of Sunshine"
template: tech-evaluation
version: 1.0.0
status: draft
created: "2026-12-25"
updated: "2026-12-25"
sources:
  - spec/SPEC.md
  - _bmad-output/initiative-sunshine/prd-sunshine/prd-sunshine.md
  - _bmad-output/initiative-sunshine/ux-system-sunshine/DESIGN.md
---

# The stack of Sunshine

## Decision scope and disqualifiers

This settles OQ-1: what Sunshine is built with on Android, iPhone and the web. Q decides. Q allows one stack for all three. Agents write the code, so their effort does not count against an option; Q's own effort does (OKR-4).

An option is out when it fails one of these:

| | Must be possible |
| --- | --- |
| D1 | Android 10 and newer, iOS 26 and newer, and the latest two versions of Chrome, Edge, Firefox and Safari (ANDROID-1, APPLE-1, SITE-1) |
| D2 | A website of static files, with every calculation in the browser (SITE-1) |
| D3 | Free of charge, under an open licence, without an account or a paid service |
| D4 | The iPhone app builds and starts on GitHub's hosted Macs without an Apple account |
| D5 | The heavy calculations run beside the user interface on every platform (INV-3) |

The criteria, fixed before anything was measured or scored:

| Criterion | Weight | 1 means | 5 means |
| --- | --- | --- | --- |
| Phone apps: how good they can get | 25 | A user notices that something is off | Nothing to tell it from the best map apps |
| Website: how good it can get | 20 | Slow to open, breaks with keyboard, zoom or screen reader | A website as SITE-4 describes it |
| Q's effort | 20 | Q has to look at everything three times | Q approves a thing once, and it is the same everywhere |
| Calculation: right and fast | 20 | Written three times, or near the limits of BUDGET-4 | Written once, with much room below the limits |
| How long it lasts | 10 | One vendor or a beta part carries the app | Stable parts, easy to replace |
| Agents can check it | 5 | Only on a real device or a Mac | Almost everything runs in the cloud session |
