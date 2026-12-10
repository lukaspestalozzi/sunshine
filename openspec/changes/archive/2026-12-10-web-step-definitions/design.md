# Design

## Context

Architecture §4 (simulated time, idle, seams) and §5 (test seam contract, `window.__sunshineTest`)
define what the definitions can use; §9 defines the Playwright and playwright-bdd setup. The
definitions are the product owner's review scope (PROJ-3).

## Goals / Non-Goals

**Goals:** every step of STEPS.md 1.1 defined (bddgen: 0 missing, 0 ambiguous); a definition fails
only for a reason the step names; a defect of a definition is fixed in the definition, never
worked around in the app.
**Non-Goals:** changing a step or a scenario (frozen at b01fd42).

## Decisions

- **One definitions agent, separate from the feature agents.** Found by the features: step 66
  pinched on floating elements; step 240 rejected `(±1 %)`; steps 186, 132, 136, 137 read
  `valuetext`, below-the-fold text and unscrolled elements wrongly; step 27 screenshot a dot
  outside the window; step 136 took the most common fringe colour as foreground; step 230's
  stripe edges; the sample capture failed in Chromium. Each was fixed in `web-bdd-fixes` rounds
  1–4, not in the app.
- **Readings of the steps (D, G in the findings log):** step 27 without an accuracy is "not
  available" on the web (no web scenario uses it); step 51 hides the running tab and freezes its
  clock (G); step 239 checks only the current launch's frames (G); one idle limit of 600 s;
  step 175 half-open windows; step 136 background exact, foreground ±8; step 140 focus ring ±8;
  step 193 Tab round the whole order; step 250 scrollability from CSS.
- **Browsers:** Chromium is the default (4.1); step 216 runs a scenario in Firefox or WebKit.
  Pinned Playwright 1.65.1, playwright-bdd 9.2.1, Chromium 159.0.8154.6 (revision 1255), never the
  container's preinstalled browser.
- **Hit testing and pixels:** step 101 does not see covers with `pointer-events: none`; step 230
  judges hatching by agreement of neighbouring pixels.
- **STEPS conflicts with the spec (PROJ-2), not changed:** STEPS 6.2/NET-5 against 4 scenarios
  that hold every tile and answer once (step 13) and expect `Sun`; UI-19 and step 75 against 2
  overlay scenarios (see `web-overlay`).

## Risks / Trade-offs

- A definition that is too lenient passes a wrong app; the self-tests (`test:bdd-support`) check
  that each definition fails on a wrong world, and that every STEPS.md section 6 step is covered.
