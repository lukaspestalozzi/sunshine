# The self-test of the layout and drawing checks (openspec/STEPS.md 6.11): steps 124 to 140, 226 to
# 230, 232, 233 and 250. Package 12. Written by hand, in the generator's format; it runs against
# the stub page, staged by the scripts of stage/ (tests/harness/selftest.ts). The stub's window is
# 400 × 850 pt at 1 pixel per pt.
#
# Scenarios that use steps of other packages: the points of 3.5 (steps 135 and 230) are resolved by
# the gestures (package 09), and bounds are noted by step 221 (package 10).
Feature: layout

@web @stage-layout-boxes
Scenario: Boxes lie on their sides with their gaps
Given the app is launched
Then `#settings-button` lies above `#location-button`
And `#settings-button` lies above `#location-button` at least 42 pt apart
And `#location-button` lies below `#settings-button` at least 42 pt apart
And `#settings-button` lies left of `#now-button` at least 42 pt apart
And `#now-button` lies right of `#settings-button`
And `#now-button` lies above `#date-button` at least 18 pt apart

@web @stage-layout-boxes @fails-at-2
Scenario: A box that lies on that side with a smaller gap fails
Given the app is launched
Then `#settings-button` lies above `#location-button` at least 43 pt apart

@web @stage-layout-boxes @fails-at-2
Scenario: A box on the other side fails
Given the app is launched
Then `#settings-button` lies below `#location-button`

@web @stage-layout-boxes
Scenario: Boxes share their edges
Given the app is launched
Then `#settings-button` and `#location-button` share their left edge
And `#settings-button` and `#location-button` share their right edge
And `#settings-button` and `#now-button` share their top edge
And `#now-button` and `#date-button` share their right edge

@web @stage-layout-boxes @fails-at-2
Scenario: Boxes that do not share an edge fail
Given the app is launched
Then `#settings-button` and `#location-button` share their top edge

@web @stage-layout-boxes
Scenario: A box has its size, within 0.5 pt or the tolerance
Given the app is launched
Then `#settings-button` is 48 × 48 pt
And `#date-button` is 80 × 20 pt
And `#date-button` is 80 × 21 pt
And `#now-button` is 78 × 32 pt (±2 pt)
And `#now-button` is 82 × 31 pt (±4 %)

@web @stage-layout-boxes
Scenario: An element that draws nothing of its own has the bounds of what it holds
Given the app is launched
Then `#details` is 40 × 10 pt

@web @stage-layout-boxes @fails-at-2
Scenario: A box of another size fails
Given the app is launched
Then `#settings-button` is 48 × 47 pt

@web @stage-layout-boxes @fails-at-2
Scenario: A box outside its tolerance fails
Given the app is launched
Then `#now-button` is 77 × 30 pt (±2 pt)

@web @stage-layout-compact @fails-at-2
Scenario: The size of an element that is not shown fails
Given the app is launched
Then `#first-run-hint` is 48 × 48 pt

@web @stage-layout-boxes
Scenario: A touch target holds the area around the element that answers a tap
Given the app is launched
Then `#settings-button` is at least 48 × 48 pt to touch
And `#attribution-button` is at least 48 × 48 pt to touch
And `#attribution-button` is 24 × 24 pt

@web @stage-layout-boxes @fails-at-2
Scenario: A touch target smaller than asked fails
Given the app is launched
Then `#now-button` is at least 48 × 48 pt to touch

@web @stage-layout-boxes
Scenario: Widths and heights against a bound and against each other
Given the app is launched
Then `#now-button` is 80 pt wide or more
And `#now-button` is 80 pt wide or less
And `#now-button` is 30 pt tall or less
And `#date-button` is 20 pt tall or more
And `#now-button` and `#date-button` are equally wide
And `#settings-button` and `#location-button` are equally tall

@web @stage-layout-boxes @fails-at-2
Scenario: A width below its bound fails
Given the app is launched
Then `#now-button` is 81 pt wide or more

@web @stage-layout-boxes @fails-at-2
Scenario: A height above its bound fails
Given the app is launched
Then `#now-button` is 29 pt tall or less

@web @stage-layout-boxes @fails-at-2
Scenario: Elements of different heights fail
Given the app is launched
Then `#now-button` and `#settings-button` are equally tall

@web @stage-layout-boxes
Scenario: Touch targets that lie apart do not overlap
Given the app is launched
Then the touch targets of `#settings-button`, `#location-button`, `#now-button` and `#attribution-button` do not overlap

@web @stage-layout-slop @fails-at-2
Scenario: Touch targets that a larger area makes overlap fail
Given the app is launched
Then the touch targets of `#settings-button` and `#location-button` do not overlap

@web @stage-layout-boxes
Scenario: Bounds are as noted
Given the app is launched
And the bounds of `#now-button` are noted as `now`
Then `#now-button` has the bounds noted as `now`
And `#now-button` has the bounds noted as `now` (±1 pt)
And `#now-button` has the bounds noted as `now` (±1 %)

@web @stage-layout-boxes @fails-at-3
Scenario: Other bounds than those noted fail
Given the app is launched
And the bounds of `#now-button` are noted as `now`
Then `#date-button` has the bounds noted as `now`

@web @stage-layout-boxes @fails-at-2
Scenario: Bounds against a note that was never taken fail
Given the app is launched
Then `#now-button` has the bounds noted as `never`

@web @stage-layout-compact
Scenario: The compact layout keeps its floating elements apart, in the safe area and clear of the crosshair
Given the app is launched
Then the compact layout is shown
And the floating elements are at least 8 pt apart and do not overlap
And every floating element lies inside the safe area, at least 8 pt from its edges
And no floating element lies within 150 pt of the crosshair's box

@web @stage-layout-compact @fails-at-2
Scenario: The compact layout is not the wide one
Given the app is launched
Then the wide layout is shown

@web @stage-layout-compact @fails-at-2
Scenario: Floating elements closer than asked fail
Given the app is launched
Then the floating elements are at least 9 pt apart and do not overlap

@web @stage-layout-slop @fails-at-2
Scenario: Floating elements whose touch targets overlap fail
Given the app is launched
Then the floating elements are at least 8 pt apart and do not overlap

@web @stage-layout-compact @fails-at-2
Scenario: A floating element nearer the safe area's edge than asked fails
Given the app is launched
Then every floating element lies inside the safe area, at least 9 pt from its edges

@web @stage-layout-compact @fails-at-2
Scenario: A floating element near the crosshair fails
Given the app is launched
Then no floating element lies within 160 pt of the crosshair's box

@web @stage-layout-wide
Scenario: The wide layout stands on each side of the crosshair
Given the app is launched
Then the wide layout is shown
And no floating element lies within 8 pt of the crosshair's box
And the floating elements are at least 8 pt apart and do not overlap

@web @stage-layout-wide @fails-at-2
Scenario: The wide layout is not the compact one
Given the app is launched
Then the compact layout is shown

@web @stage-layout-texts
Scenario: Texts that wrap or scroll are shown whole
Given the app is launched
Then no text on the screen is truncated or cut off

@web @stage-layout-cut @fails-at-2
Scenario: A text that an ellipsis cuts off fails
Given the app is launched
Then no text on the screen is truncated or cut off

@web @stage-layout-off-window @fails-at-2
Scenario: A text past the window's edge fails
Given the app is launched
Then no text on the screen is truncated or cut off

@web @stage-layout-scroll
Scenario: Scrolling content is found, and where it stands
Given the app is launched
Then the content of `#sun-panel` does scroll
And the content of `#details` does not scroll
And `#sun-panel` is scrolled by 30 pt
And `#sun-panel` is scrolled by 31 pt (±1 pt)
And `#sun-panel` can be scrolled
And `#debug-box` cannot be scrolled
And `#details` cannot be scrolled

@web @stage-layout-scroll @fails-at-2
Scenario: Content that scrolls does not fit
Given the app is launched
Then the content of `#sun-panel` does not scroll

@web @stage-layout-scroll @fails-at-2
Scenario: Content that fits does not scroll
Given the app is launched
Then the content of `#details` does scroll

@web @stage-layout-scroll @fails-at-2
Scenario: Content that is cut off does not fit
Given the app is launched
Then the content of `#debug-box` does not scroll

@web @stage-layout-scroll @fails-at-2
Scenario: Another scroll offset fails
Given the app is launched
Then `#sun-panel` is scrolled by 10 pt

@web @stage-layout-scroll @fails-at-2
Scenario: Content that is cut off cannot be scrolled
Given the app is launched
Then `#debug-box` can be scrolled

@web @stage-layout-scroll @fails-at-2
Scenario: Content that scrolls can be scrolled
Given the app is launched
Then `#sun-panel` cannot be scrolled

@web @stage-layout-colours
Scenario: A pixel has the colour drawn there
Given the app is launched
Then the pixel at the centre of `#overlay-option-off` is #FFC400
And the pixel at the centre of `#overlay-option-off` is #FDC202 (±2 per channel)

@web @stage-layout-colours @fails-at-2
Scenario: A pixel of another colour fails
Given the app is launched
Then the pixel at the centre of `#overlay-option-off` is #FFC401

@web @stage-layout-colours
Scenario: The background and the foreground of a text, and their contrast
Given the app is launched
Then the background of `#sunshine-headline` is #FFFFFF
And the foreground of `#sunshine-headline` is #14202B
And the contrast of the foreground of `#sunshine-headline` against its background is at least 16:1
And the background of `#overlay-option-off` is #FFC400

@web @stage-layout-colours @fails-at-2
Scenario: Another background fails
Given the app is launched
Then the background of `#sunshine-headline` is #FFFFFE

@web @stage-layout-colours @fails-at-2
Scenario: Another foreground fails
Given the app is launched
Then the foreground of `#sunshine-headline` is #24303B

@web @stage-layout-colours @fails-at-2
Scenario: An element without a foreground fails
Given the app is launched
Then the foreground of `#overlay-option-off` is #14202B

@web @stage-layout-colours @fails-at-2
Scenario: A contrast below the ratio fails
Given the app is launched
Then the contrast of the foreground of `#sunshine-headline` against its background is at least 17:1

@web @stage-layout-colours @fails-at-2
Scenario: The contrast of an element without a foreground fails
Given the app is launched
Then the contrast of the foreground of `#overlay-option-off` against its background is at least 1:1

@web @stage-layout-fonts
Scenario: A text is set in its family and size
Given the app is launched
Then the text of `#sunshine-headline` is set in `monospace`
And the text of `#sunshine-headline` is set in `monospace` at least 30 pt

@web @stage-layout-fonts @fails-at-2
Scenario: A text smaller than asked fails
Given the app is launched
Then the text of `#sunshine-headline` is set in `monospace` at least 31 pt

@web @stage-layout-fonts @fails-at-2
Scenario: A text in a family that is not loaded fails
Given the app is launched
Then the text of `#sunshine-headline` is set in `Atkinson Hyperlegible Next`

@web @stage-layout-fonts @fails-at-2
Scenario: A text with a part in another family fails
Given the app is launched
Then the text of `#tape-progress` is set in `monospace`

@web @stage-layout-glyphs
Scenario: The bundled faces of a family have their glyphs
Given the app is launched
Then the bundled typeface `Layout Stub Face` has a glyph for every character of `AB °`
And the bundled typeface `Layout Stub Face` has a glyph for every character of `A °′B`

@web @stage-layout-glyphs @fails-at-2
Scenario: A character that no face maps fails
Given the app is launched
Then the bundled typeface `Layout Stub Face` has a glyph for every character of `AB″`

@web @stage-layout-glyphs @fails-at-2
Scenario: A character outside the range of the face that maps it fails
Given the app is launched
Then the bundled typeface `Layout Stub Face` has a glyph for every character of `ABC`

@web @stage-layout-glyphs @fails-at-2
Scenario: A family without a bundled face fails
Given the app is launched
Then the bundled typeface `Atkinson Hyperlegible Next` has a glyph for every character of `A`

@web @stage-layout-icons
Scenario: Icons expose their symbols
Given the app is launched
Then `#location-button` shows the symbol `my_location`
And `#settings-button` shows the symbol `settings`
And every icon on the screen is a `Material Symbols Rounded` symbol

@web @stage-layout-icons @fails-at-2
Scenario: Another symbol fails
Given the app is launched
Then `#location-button` shows the symbol `location_searching`

@web @stage-layout-icons @fails-at-2
Scenario: An element that exposes no symbol fails
Given the app is launched
Then `#now-button` shows the symbol `schedule`

@web @stage-layout-icons @stage-layout-icon-unnamed @fails-at-2
Scenario: An icon that exposes nothing fails
Given the app is launched
Then every icon on the screen is a `Material Symbols Rounded` symbol

@web @stage-layout-icons @stage-layout-icon-unknown @fails-at-2
Scenario: An icon whose name the set has not fails
Given the app is launched
Then every icon on the screen is a `Material Symbols Rounded` symbol

@web @stage-layout-icons @stage-layout-icon-other-set @fails-at-2
Scenario: An icon of another set fails
Given the app is launched
Then every icon on the screen is a `Material Symbols Rounded` symbol

@web @fails-at-2
Scenario: A screen without icons fails
Given the app is launched
Then every icon on the screen is a `Material Symbols Rounded` symbol

@web @stage-layout-focus
Scenario: The focus shows, and the check leaves it where it was
Given the app is launched
Then `#now-button` shows a focus indicator
And `#now-button` shows a focus indicator

@web @stage-layout-focus @stage-layout-focus-plain @fails-at-2
Scenario: A focus that changes no pixel fails
Given the app is launched
Then `#settings-button` shows a focus indicator

@web @stage-layout-focus @fails-at-2
Scenario: An element without the focus fails
Given the app is launched
Then `#settings-button` shows a focus indicator

@web @stage-layout-hatching
Scenario: Diagonal stripes of Hatch on Fog are the unknown hatching
Given the app is launched
Then the hatching around the centre of `#legend-unknown-swatch` is #66717D on #E1E6EB
And the hatching around the centre of `#legend-unknown-swatch` is #66717D (±0 per channel) on #E1E6EB
And the hatching around the centre of `#legend-shade-swatch` is #66717D on #E1E6EB

@web @stage-layout-hatching @fails-at-2
Scenario: Smoothed stripes fail a tolerance of their colour
Given the app is launched
Then the hatching around the centre of `#legend-shade-swatch` is #66717D (±0 per channel) on #E1E6EB

@web @stage-layout-hatching @fails-at-2
Scenario: Level stripes fail
Given the app is launched
Then the hatching around the centre of `#time-tape-strip` is #66717D on #E1E6EB

@web @stage-layout-hatching @fails-at-2
Scenario: A plain ground fails
Given the app is launched
Then the hatching around the centre of `#overlay-layer` is #66717D on #E1E6EB

@web @stage-layout-hatching @fails-at-2
Scenario: Stripes of other colours fail
Given the app is launched
Then the hatching around the centre of `#legend-unknown-swatch` is #3A6496 on #E1E6EB
