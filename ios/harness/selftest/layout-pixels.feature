# The self-test of the layout and drawing checks (STEPS 6.11, design D6.7): for each step at least one
# scenario that passes and one that must fail. The commands of the stub are in
# Sources/SunshineAgent/Stub/StubApp.swift: `frame` gives an element its bounds, `fill` draws on the
# scene. Only the simulator draws; its window is 402 × 874 pt, with the crosshair at (201, 437), and
# the scene is free of the stub's list to the right of x = 241.
Feature: layout and pixels

@ios
Scenario: Step 124 sees each side and its gap
Given the app is launched
And the stub does `frame a 100 100 50 20`
And the stub does `frame b 100 130 50 20`
And the stub does `frame c 160 100 50 20`
Then `#a` lies above `#b` at least 10 pt apart
And `#b` lies below `#a`
And `#a` lies left of `#c` at least 10 pt apart
And `#c` lies right of `#a`

@ios
@expect-fail: #a does not lie above #b: -5 pt
Scenario: Step 124 fails for two that overlap
Given the app is launched
And the stub does `frame a 100 100 50 20`
And the stub does `frame b 100 115 50 20`
Then `#a` lies above `#b`

@ios
@expect-fail: they are 10 pt apart
Scenario: Step 124 fails for a gap that is too small
Given the app is launched
And the stub does `frame a 100 100 50 20`
And the stub does `frame b 100 130 50 20`
Then `#a` lies above `#b` at least 12 pt apart

@ios
Scenario: Step 125 compares every edge
Given the app is launched
And the stub does `frame a 100 100 50 20`
And the stub does `frame b 100 100 50 20.4`
Then `#a` and `#b` share their left edge
And `#a` and `#b` share their right edge
And `#a` and `#b` share their top edge
And `#a` and `#b` share their bottom edge

@ios
@expect-fail: the right edges are at 150 and 151 pt
Scenario: Step 125 fails for another edge
Given the app is launched
And the stub does `frame a 100 100 50 20`
And the stub does `frame b 100 100 51 20`
Then `#a` and `#b` share their right edge

@ios
Scenario: Step 126 measures the size
Given the app is launched
And the stub does `frame a 100 100 50.4 20`
Then `#a` is 50 × 20 pt
And `#a` is 48 × 21 pt (±3 pt)

@ios
@expect-fail: it is 50 × 20 pt
Scenario: Step 126 fails for another size
Given the app is launched
And the stub does `frame a 100 100 50 20`
Then `#a` is 50 × 21 pt

@ios
Scenario: Step 127 measures what a finger can touch
Given the app is launched
And the stub does `frame a 100 100 48 48`
And the stub does `frame stub-line 100 200 200 30`
Then `#a` is at least 48 × 48 pt to touch
And `CC-BY` is at least 24 × 24 pt to touch

@ios
@expect-fail: it is 48 × 40 pt to touch
Scenario: Step 127 fails for a small target
Given the app is launched
And the stub does `frame a 100 100 48 40`
Then `#a` is at least 48 × 48 pt to touch

@ios
Scenario: Step 128 sees the compact layout
Given the window is 402 × 874 pt
And the app is launched
And the stub does `frame crosshair 180 405 40 40`
And the stub does `frame coordinates-label 8 67 320 48`
And the stub does `frame overlay-toggle 8 123 200 48`
And the stub does `frame location-button 344 540 48 48`
And the stub does `frame sun-panel 0 600 402 274`
Then the compact layout is shown

@ios
Scenario: Step 128 sees the wide layout
Given the app is launched
And the stub does `frame crosshair 180 405 40 40`
And the stub does `frame coordinates-label 8 67 160 48`
And the stub does `frame overlay-toggle 8 123 160 48`
And the stub does `frame location-button 344 540 48 48`
And the stub does `frame sun-panel 230 100 162 400`
Then the wide layout is shown

@ios
@expect-fail: the layout is not compact: #sun-panel ends at 500 pt, the window at 874 pt
Scenario: Step 128 fails for the wide layout in the compact one's place
Given the window is 402 × 874 pt
And the app is launched
And the stub does `frame crosshair 180 405 40 40`
And the stub does `frame coordinates-label 8 67 160 48`
And the stub does `frame overlay-toggle 8 123 160 48`
And the stub does `frame location-button 344 540 48 48`
And the stub does `frame sun-panel 230 100 162 400`
Then the compact layout is shown

@ios
@expect-fail: the layout is not wide: #coordinates-label lies neither left nor right of the crosshair's box
Scenario: Step 128 fails for the compact layout in the wide one's place
Given the app is launched
And the stub does `frame crosshair 180 405 40 40`
And the stub does `frame coordinates-label 8 67 320 48`
And the stub does `frame overlay-toggle 8 123 200 48`
And the stub does `frame location-button 344 540 48 48`
And the stub does `frame sun-panel 0 600 400 250`
Then the wide layout is shown

@ios
Scenario: Step 129 measures between the floating elements
Given the app is launched
And the stub does `frame crosshair 180 405 40 40`
And the stub does `frame coordinates-label 8 67 320 48`
And the stub does `frame overlay-toggle 8 123 200 48`
And the stub does `frame location-button 344 540 48 48`
And the stub does `frame sun-panel 0 600 400 250`
Then the floating elements are at least 8 pt apart and do not overlap

@ios
@expect-fail: #coordinates-label and #overlay-toggle are 8 pt apart
Scenario: Step 129 fails for two that are too near
Given the app is launched
And the stub does `frame crosshair 180 405 40 40`
And the stub does `frame coordinates-label 8 67 320 48`
And the stub does `frame overlay-toggle 8 123 200 48`
And the stub does `frame location-button 344 540 48 48`
And the stub does `frame sun-panel 0 600 400 250`
Then the floating elements are at least 9 pt apart and do not overlap

@ios
@expect-fail: #location-button and #sun-panel overlap
Scenario: Step 129 fails for two that overlap
Given the app is launched
And the stub does `frame crosshair 180 405 40 40`
And the stub does `frame coordinates-label 8 67 320 48`
And the stub does `frame overlay-toggle 8 123 200 48`
And the stub does `frame location-button 344 540 48 48`
And the stub does `frame sun-panel 0 600 400 250`
And the stub does `frame location-button 344 580 48 48`
Then the floating elements are at least 0 pt apart and do not overlap

@ios
Scenario: Step 130 sees the safe area
Given the app is launched
And the stub does `frame crosshair 180 405 40 40`
And the stub does `frame coordinates-label 8 70 160 48`
And the stub does `frame overlay-toggle 8 126 160 48`
And the stub does `frame location-button 344 540 48 48`
And the stub does `frame sun-panel 230 100 162 400`
Then every floating element lies inside the safe area, at least 8 pt from its edges

@ios
@expect-fail: #coordinates-label at (8, 50, 160 × 48) is not 0 pt inside (0, 62, 402 × 778)
Scenario: Step 130 fails for an element under the status bar
Given the window is 402 × 874 pt
And the app is launched
And the stub does `frame crosshair 180 405 40 40`
And the stub does `frame coordinates-label 8 67 160 48`
And the stub does `frame overlay-toggle 8 123 160 48`
And the stub does `frame location-button 344 540 48 48`
And the stub does `frame sun-panel 230 100 162 400`
And the stub does `frame coordinates-label 8 50 160 48`
Then every floating element lies inside the safe area, at least 0 pt from its edges

@ios
Scenario: Step 131 keeps the crosshair's box clear
Given the app is launched
And the stub does `frame crosshair 180 405 40 40`
And the stub does `frame coordinates-label 8 67 160 48`
And the stub does `frame overlay-toggle 8 123 160 48`
And the stub does `frame location-button 344 540 48 48`
And the stub does `frame sun-panel 230 100 162 400`
Then no floating element lies within 10 pt of the crosshair's box

@ios
@expect-fail: #sun-panel is 10 pt from the crosshair's box
Scenario: Step 131 fails for an element that is too near
Given the app is launched
And the stub does `frame crosshair 180 405 40 40`
And the stub does `frame coordinates-label 8 67 160 48`
And the stub does `frame overlay-toggle 8 123 160 48`
And the stub does `frame location-button 344 540 48 48`
And the stub does `frame sun-panel 230 100 162 400`
Then no floating element lies within 11 pt of the crosshair's box

@ios
@expect-fail: #location-button covers a part of the crosshair's box
Scenario: Step 131 fails for an element on the crosshair
Given the app is launched
And the stub does `frame crosshair 180 405 40 40`
And the stub does `frame coordinates-label 8 67 160 48`
And the stub does `frame overlay-toggle 8 123 160 48`
And the stub does `frame location-button 344 540 48 48`
And the stub does `frame sun-panel 230 100 162 400`
And the stub does `frame location-button 200 400 48 48`
Then no floating element lies within 0 pt of the crosshair's box

@ios
Scenario: Steps 133 and 250 see a list that scrolls
Given the app is launched
And the stub does `page settings-page`
And the stub does `frame settings-page 0 0 400 850`
And the stub does `text row-1 Row 1`
And the stub does `text row-2 Row 2`
And the stub does `text row-3 Row 3`
And the stub does `text row-4 Row 4`
And the stub does `text row-5 Row 5`
And the stub does `text row-6 Row 6`
And the stub does `text row-7 Row 7`
And the stub does `text row-8 Row 8`
And the stub does `text row-9 Row 9`
And the stub does `text row-10 Row 10`
And the stub does `text row-11 Row 11`
And the stub does `text row-12 Row 12`
And the stub does `text row-13 Row 13`
And the stub does `text row-14 Row 14`
And the stub does `text row-15 Row 15`
And the stub does `text row-16 Row 16`
And the stub does `text row-17 Row 17`
And the stub does `text row-18 Row 18`
And the stub does `text row-19 Row 19`
And the stub does `text row-20 Row 20`
And the stub does `text row-21 Row 21`
And the stub does `text row-22 Row 22`
And the stub does `text row-23 Row 23`
And the stub does `text row-24 Row 24`
Then the content of `#settings-page` does scroll
And `#settings-page` can be scrolled

@ios
Scenario: Steps 133 and 250 see a list that has room
Given the app is launched
And the stub does `page settings-page`
And the stub does `frame settings-page 0 0 400 850`
And the stub does `text row-1 Row 1`
And the stub does `text row-2 Row 2`
Then the content of `#settings-page` does not scroll
And `#settings-page` cannot be scrolled

@ios
@expect-fail: does not fit, and no list holds it: #row-1 at (0, 840, 400 × 44) reaches out of
Scenario: Step 133 fails for content that is cut off without a list
Given the app is launched
And the stub does `page settings-page`
And the stub does `frame settings-page 0 0 400 850`
And the stub does `text row-1 Row 1`
And the stub does `frame row-1 0 840 400 44`
Then the content of `#settings-page` does not scroll

@ios
@expect-fail: the content of #settings-page fits
Scenario: Step 133 fails for a list that has room
Given the app is launched
And the stub does `page settings-page`
And the stub does `frame settings-page 0 0 400 850`
And the stub does `text row-1 Row 1`
And the stub does `text row-2 Row 2`
Then the content of `#settings-page` does scroll

@ios
@expect-fail: a drag moves the content of #settings-page
Scenario: Step 250 fails for a list that moves
Given the app is launched
And the stub does `page settings-page`
And the stub does `frame settings-page 0 0 400 850`
And the stub does `text row-1 Row 1`
And the stub does `text row-2 Row 2`
And the stub does `text row-3 Row 3`
And the stub does `text row-4 Row 4`
And the stub does `text row-5 Row 5`
And the stub does `text row-6 Row 6`
And the stub does `text row-7 Row 7`
And the stub does `text row-8 Row 8`
And the stub does `text row-9 Row 9`
And the stub does `text row-10 Row 10`
And the stub does `text row-11 Row 11`
And the stub does `text row-12 Row 12`
And the stub does `text row-13 Row 13`
And the stub does `text row-14 Row 14`
And the stub does `text row-15 Row 15`
And the stub does `text row-16 Row 16`
And the stub does `text row-17 Row 17`
And the stub does `text row-18 Row 18`
And the stub does `text row-19 Row 19`
And the stub does `text row-20 Row 20`
And the stub does `text row-21 Row 21`
And the stub does `text row-22 Row 22`
And the stub does `text row-23 Row 23`
And the stub does `text row-24 Row 24`
Then `#settings-page` cannot be scrolled

@ios
@expect-fail: a drag does not move the content of #settings-page
Scenario: Step 250 fails for a list that does not move
Given the app is launched
And the stub does `page settings-page`
And the stub does `frame settings-page 0 0 400 850`
And the stub does `text row-1 Row 1`
And the stub does `text row-2 Row 2`
Then `#settings-page` can be scrolled

@ios
Scenario: Step 134 reads how far a list is scrolled
Given the app is launched
And the stub does `page settings-page`
And the stub does `frame settings-page 0 0 400 850`
And the stub does `text row-1 Row 1`
And the stub does `text row-2 Row 2`
And the stub does `text row-3 Row 3`
And the stub does `text row-4 Row 4`
And the stub does `text row-5 Row 5`
And the stub does `text row-6 Row 6`
And the stub does `text row-7 Row 7`
And the stub does `text row-8 Row 8`
And the stub does `text row-9 Row 9`
And the stub does `text row-10 Row 10`
And the stub does `text row-11 Row 11`
And the stub does `text row-12 Row 12`
And the stub does `text row-13 Row 13`
And the stub does `text row-14 Row 14`
And the stub does `text row-15 Row 15`
And the stub does `text row-16 Row 16`
And the stub does `text row-17 Row 17`
And the stub does `text row-18 Row 18`
And the stub does `text row-19 Row 19`
And the stub does `text row-20 Row 20`
And the stub does `text row-21 Row 21`
And the stub does `text row-22 Row 22`
And the stub does `text row-23 Row 23`
And the stub does `text row-24 Row 24`
Then `#settings-page` is scrolled by 0 pt
When the user scrolls `#settings-page` down by 88 pt
Then `#settings-page` is scrolled by 88 pt
And `#settings-page` is scrolled by 90 pt (±3 pt)

@ios
@expect-fail: #settings-page is scrolled by 88 pt
Scenario: Step 134 fails for another offset
Given the app is launched
And the stub does `page settings-page`
And the stub does `frame settings-page 0 0 400 850`
And the stub does `text row-1 Row 1`
And the stub does `text row-2 Row 2`
And the stub does `text row-3 Row 3`
And the stub does `text row-4 Row 4`
And the stub does `text row-5 Row 5`
And the stub does `text row-6 Row 6`
And the stub does `text row-7 Row 7`
And the stub does `text row-8 Row 8`
And the stub does `text row-9 Row 9`
And the stub does `text row-10 Row 10`
And the stub does `text row-11 Row 11`
And the stub does `text row-12 Row 12`
And the stub does `text row-13 Row 13`
And the stub does `text row-14 Row 14`
And the stub does `text row-15 Row 15`
And the stub does `text row-16 Row 16`
And the stub does `text row-17 Row 17`
And the stub does `text row-18 Row 18`
And the stub does `text row-19 Row 19`
And the stub does `text row-20 Row 20`
And the stub does `text row-21 Row 21`
And the stub does `text row-22 Row 22`
And the stub does `text row-23 Row 23`
And the stub does `text row-24 Row 24`
When the user scrolls `#settings-page` down by 88 pt
Then `#settings-page` is scrolled by 90 pt

@ios
Scenario: Step 226 compares with noted bounds
Given the app is launched
And the stub does `frame a 100 100 50 20`
And the bounds of `#a` are noted as `before`
When the stub does `frame a 100.4 100 50 20`
Then `#a` has the bounds noted as `before`
When the stub does `frame a 102 100 50 20`
Then `#a` has the bounds noted as `before` (±2 pt)

@ios
@expect-fail: the bounds are (100, 101, 50 × 20), noted were (100, 100, 50 × 20)
Scenario: Step 226 fails when the element has moved
Given the app is launched
And the stub does `frame a 100 100 50 20`
And the bounds of `#a` are noted as `before`
When the stub does `frame a 100 101 50 20`
Then `#a` has the bounds noted as `before`

@ios
Scenario: Step 227 bounds a width and a height
Given the app is launched
And the stub does `frame a 100 100 50 20`
Then `#a` is 50 pt wide or more
And `#a` is 50 pt wide or less
And `#a` is 15 pt tall or more
And `#a` is 25 pt tall or less

@ios
@expect-fail: it is 50 pt wide
Scenario: Step 227 fails for less than that
Given the app is launched
And the stub does `frame a 100 100 50 20`
Then `#a` is 51 pt wide or more

@ios
@expect-fail: it is 20 pt tall
Scenario: Step 227 fails for more than that
Given the app is launched
And the stub does `frame a 100 100 50 20`
Then `#a` is 19 pt tall or less

@ios
Scenario: Step 228 compares two sizes
Given the app is launched
And the stub does `frame a 100 100 50 20`
And the stub does `frame b 100 130 50 30`
And the stub does `frame c 200 100 60 20`
Then `#a` and `#b` are equally wide
And `#a` and `#c` are equally tall

@ios
@expect-fail: they are 50 and 60 pt wide
Scenario: Step 228 fails for two widths
Given the app is launched
And the stub does `frame a 100 100 50 20`
And the stub does `frame c 200 100 60 20`
Then `#a` and `#c` are equally wide

@ios
Scenario: Step 229 passes for targets side by side
Given the app is launched
And the stub does `frame a 100 100 48 48`
And the stub does `frame b 148 100 48 48`
And the stub does `frame c 100 148 48 48`
Then the touch targets of `#a`, `#b` and `#c` do not overlap

@ios
@expect-fail: the touch targets of #b and #c overlap
Scenario: Step 229 fails for two targets that overlap
Given the app is launched
And the stub does `frame a 100 100 48 48`
And the stub does `frame b 148 100 48 48`
And the stub does `frame c 190 100 48 48`
Then the touch targets of `#a`, `#b` and `#c` do not overlap

@ios
Scenario: Step 139 reads a symbol
Given the app is launched
Then `#location-button` shows the symbol `location_searching`
When the stub does `symbol location-button my_location`
Then `#location-button` shows the symbol `my_location`

@ios
@expect-fail: #location-button shows the symbol `location_searching`
Scenario: Step 139 fails for another symbol
Given the app is launched
Then `#location-button` shows the symbol `my_location`

@ios
@expect-fail: #now-button shows no symbol
Scenario: Step 139 fails without a symbol
Given the app is launched
Then `#now-button` shows the symbol `my_location`

@ios
@expect-fail: #location-button shows the symbol `my_location`
Scenario: Step 139 fails when the state says another symbol than the icon
Given the app is launched
And the stub does `state location-button symbol my_location`
Then `#location-button` shows the symbol `location_searching`

@ios
Scenario: Step 135 reads a pixel exactly
Given the app is launched
And the stub does `fill 281 417 40 40 #FFC400`
Then the pixel at 100 pt right of the crosshair is #FFC400
And the pixel at 100 pt right of the crosshair is #FDC502 (±2 per channel)
And the pixel at 60 pt right of the crosshair is #FFFFFF

@ios
@expect-fail: the pixel is #FFC400
Scenario: Step 135 fails for a colour that is one off
Given the app is launched
And the stub does `fill 281 417 40 40 #FFC400`
Then the pixel at 100 pt right of the crosshair is #FFC401

@ios
Scenario: Step 136 finds the background and the foreground
Given the app is launched
Then the background of `#stub-heading` is #FFFFFF
And the foreground of `#stub-heading` is #000000

@ios
@expect-fail: the background is #FFFFFF
Scenario: Step 136 fails for another background
Given the app is launched
Then the background of `#stub-heading` is #FEFFFF

@ios
@expect-fail: the foreground is #000000
Scenario: Step 136 fails for another foreground
Given the app is launched
Then the foreground of `#stub-heading` is #14202B

@ios
Scenario: Step 137 measures the contrast
Given the app is launched
Then the contrast of the foreground of `#stub-heading` against its background is at least 7:1

@ios
@expect-fail: the contrast of #000000 on #FFFFFF is 21:1
Scenario: Step 137 fails for more contrast than there is
Given the app is launched
Then the contrast of the foreground of `#stub-heading` against its background is at least 21.5:1

@ios
Scenario: Step 140 sees the focus
Given the app is launched
When the user taps `#search-field`
Then `#search-field` shows a focus indicator

@ios
@expect-fail: #now-button has not the keyboard focus
Scenario: Step 140 fails without the focus
Given the app is launched
Then `#now-button` shows a focus indicator

@ios
Scenario: Step 230 sees diagonal stripes
Given the app is launched
And the stub does `fill 281 417 40 40 #E1E6EB`
And the stub does `fill 293 443 2 2 #66717D`
And the stub does `fill 295 441 2 2 #66717D`
And the stub does `fill 297 439 2 2 #66717D`
And the stub does `fill 299 437 2 2 #66717D`
And the stub does `fill 301 435 2 2 #66717D`
And the stub does `fill 303 433 2 2 #66717D`
And the stub does `fill 305 431 2 2 #66717D`
And the stub does `fill 307 429 2 2 #66717D`
And the stub does `fill 305 443 2 2 #66717D`
And the stub does `fill 307 441 2 2 #66717D`
And the stub does `fill 293 431 2 2 #66717D`
And the stub does `fill 295 429 2 2 #66717D`
Then the hatching around 100 pt right of the crosshair is #66717D on #E1E6EB
And the hatching around 100 pt right of the crosshair is #66717D (±2 per channel) on #E1E6EB

@ios
@expect-fail: no hatching: the stripes are not diagonal
Scenario: Step 230 fails for level stripes
Given the app is launched
And the stub does `fill 281 417 40 40 #E1E6EB`
And the stub does `fill 281 435 40 2 #66717D`
Then the hatching around 100 pt right of the crosshair is #66717D on #E1E6EB

@ios
@expect-fail: no hatching: there is no stripe
Scenario: Step 230 fails without stripes
Given the app is launched
And the stub does `fill 281 417 40 40 #E1E6EB`
Then the hatching around 100 pt right of the crosshair is #66717D on #E1E6EB

@ios
@expect-fail: no hatching: the pixel #FFC400 is no mix
Scenario: Step 230 fails for another colour among them
Given the app is launched
And the stub does `fill 281 417 40 40 #E1E6EB`
And the stub does `fill 293 443 2 2 #66717D`
And the stub does `fill 295 441 2 2 #66717D`
And the stub does `fill 297 439 2 2 #66717D`
And the stub does `fill 299 437 2 2 #66717D`
And the stub does `fill 301 435 2 2 #66717D`
And the stub does `fill 303 433 2 2 #66717D`
And the stub does `fill 305 431 2 2 #66717D`
And the stub does `fill 307 429 2 2 #66717D`
And the stub does `fill 305 443 2 2 #66717D`
And the stub does `fill 307 441 2 2 #66717D`
And the stub does `fill 293 431 2 2 #66717D`
And the stub does `fill 295 429 2 2 #66717D`
And the stub does `fill 299 431 4 4 #FFC400`
Then the hatching around 100 pt right of the crosshair is #66717D on #E1E6EB

@ios
Scenario: Step 232 finds the characters in the bundled fonts
Given the app is launched
Then the bundled typeface `Atkinson Hyperlegible Next` has a glyph for every character of `Sunshine 10:09–14:51 … 46°49′05.5″ N`
And the bundled typeface `Atkinson Hyperlegible Mono` has a glyph for every character of `Timings 12.5 ms`

@ios
@expect-fail: the typeface has no glyph for `日` (U+65E5)
Scenario: Step 232 fails for a character that no file has
Given the app is launched
Then the bundled typeface `Atkinson Hyperlegible Next` has a glyph for every character of `Sun 日`

@ios
@expect-fail: the app bundles no typeface `Roboto`
Scenario: Step 232 fails for another typeface
Given the app is launched
Then the bundled typeface `Roboto` has a glyph for every character of `Sun`
