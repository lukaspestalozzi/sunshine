# Package 18: shell, navigation and look

Wave 3 (needs only packages 01 and 04). Read `00-common.md` first; design D1 (fonts, icons),
D4.10 (`router.ts`), D4.11 (look), D5.3 (readable states under the hook's switch), D8, D9 gaps 1
and 10; SPEC VIEW-1 to VIEW-5, LOOK-1 to LOOK-6, SITE-1, SITE-3, SITE-4, PRIN-7, in full; the
findings about VIEW, LOOK and SITE.

## Goal

The router works with the browser's history; the look exists as tokens, type, icons and the
primitives that every page and dialog of the later packages uses.

## Files you own

- `web/src/state/router.ts` and its tests
- `web/src/ui/look/**`: `tokens.css`, `tokens.ts`, `type.css`, `fonts.css`, `icons.ts`,
  `Icon.tsx`, `controls.tsx`, `context.ts` (`useApp`, `testStates`), `base.css`
- `web/src/ui/App.tsx`, `web/index.html` (title, the style entry)

## What to build

1. **Router** (D4.10): pages and at most one dialog as history entries without an address
   (SITE-3, step 121); `back` one level, from the browser's back and from Escape (SITE-4);
   `backToMap` (VIEW-3); `onLeave`; what VIEW-4 and VIEW-5 say a page keeps.
2. **Tokens**: every colour of LOOK-1 once, as CSS custom properties and as numbers for the
   canvases; no colour literal anywhere else (a unit test greps for it). Dark mode changes
   nothing unless LOOK-1 says so.
3. **Type**: the two bundled families from the packages of D1, and the face of two glyphs of
   D9 gap 1 under the family name `Atkinson Hyperlegible Next` with `unicode-range: U+2032-2033`;
   sizes in `rem` (SITE-6); the minimum sizes of LOOK-2; `font-display: block` is not used.
4. **Icons**: Material Symbols Rounded from `@material-symbols/svg-500`, imported as raw SVG
   for the symbols in use only; `Icon` with the readable states of 10.3.
5. **Primitives** (D4.11, D8's contract): button, icon button, switch, slider, dialog
   (`<dialog>`, modal, Escape and outside tap as VIEW-2 says, focus returned), page frame with
   its back arrow and title; touch targets and focus indicator of LOOK-5; motion only as
   LOOK-4 allows, none with reduced motion.
6. **`App`**: the map screen under the open page; what is behind a page is inert.

## Rules

VIEW-1 to VIEW-5, LOOK-1 to LOOK-6, SITE-1 (own origin for fonts and icons), SITE-3, SITE-4,
PRIN-7.

## Checks (beside the common ones)

- The built files request nothing from another origin; the fonts are in `web/dist`.
- `pnpm --dir web test:scenarios --rule LOOK-2`, `--rule VIEW-2`, `--rule SITE-3`: report
  which pass now and what the others wait for.

## Out of scope

The content of any page or of the map screen (21 to 29); the layout of VIEW-11 (25).
