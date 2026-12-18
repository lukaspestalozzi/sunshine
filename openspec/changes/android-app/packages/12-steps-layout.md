# Package 12: steps of layout and drawing

Wave 3. Read `00-common.md` first; design D5.2 to D5.4, D6.2; `openspec/STEPS.md` sections 3 to
5 and 6.11 in full, with every scenario that uses your steps (`node tools/spec/list.mjs
--platform android` prints each scenario with its step numbers: filter it with a line of Node).

## Goal

Steps 124 to 140, 226 to 233 and 250 work: boxes, the layout in use, safe areas, scrolling, and
everything read from pixels: colours, contrast, hatching, typefaces, symbols.

## Files you own

- `android/harness/src/main/kotlin/sunshine/harness/steps/Layout.kt`,
  `android/harness/src/main/kotlin/sunshine/harness/ui/Boxes.kt`, `Pixels.kt`, `Fonts.kt`,
  `Contrast.kt`; `android/app/src/test/kotlin/sunshine/jvm/device/JvmScreen.kt` (the composed
  screen); `selftest/layout.feature`; unit tests

## What to build

1. Each step gets its definition in your steps file, registered by number, and at least one
   passing and one `@fails-at-<n>` self-test scenario in your feature file, with the stub's
   stages they need. A check reads the world, the tree or the screen at idle and never waits;
   its failure sentence names expected and actual.
2. `JvmScreen.shot()` as D6.2 and spike S6: every window's own drawing (`captureToImage` of its
   root, or a software draw of the decor view), placed by its layout parameters' gravity and
   size, with a dialog's `dimAmount` applied behind it, the system bars drawn as the profile's
   insets. Unit tests with a dialog over a known pattern. Document it as a model.
3. Pixel checks on the shot only (web report R3): a point, a target's background and foreground
   (the two dominant colours inside its box, the foreground being the text's or icon's),
   contrast by WCAG's formula, the hatching of LOOK-3 by its period and angle, with the
   tolerances of STEPS 3. A check on an area where nothing of the expected kind is drawn fails.
4. Typefaces (138, 232): compare the rendered glyphs of the node's text with the same text drawn
   by the harness in the named bundled font at the node's size; the font file's `cmap` for 232.
   Icons (139, 233): the semantics property of the hook's icon set and name, and a pixel
   comparison with the named symbol drawn by the harness.
5. Layout (128 to 131): from boxes and the window's insets; the crosshair's box as its row says.

## Rules

VIEW-10, VIEW-11, LOOK-1 to LOOK-5, PRIN-3.

## Checks (beside the common ones)

- `node android/scripts/run.mjs selftest --feature <yours>` passes, three times with the same
  results; every step of yours ran, passing and failing.
- List each model you wrote for the JVM (STEPS 4.8) and each step whose emulator form is left to
  package 32.
- A self-test draws each primitive the app will use (text, a path, an image scaled with nearest
  neighbour, alpha over a pattern, the hatching) and reads it back exactly: risk R8.

## Out of scope

Other sections' steps. The emulator's device parts (33, 32). The app.
