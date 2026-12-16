Feature: selftest-layout

  # The layout and drawing checks of package 12 (124 to 140, 226 to 230, 232, 233, 250) against the
  # stub's stand-in for the layout (`stub/StubLayout.kt`, design D6.2): each step passing and failing.
  # The stages place elements at known places in pt on the screen of 400 × 850 pt, whose safe area
  # is [0, 24, 400, 802] pt (the status bar 24 pt, the navigation bar 48 pt); the crosshair's box is
  # [188, 413, 212, 437] pt and the map's centre (200, 425) pt. The stub ships the fonts Coming Soon
  # and Cutive Mono; its icons are drawn from the harness's outlines of Material Symbols Rounded.
  # The scenarios named R8 read back exactly each primitive that the app will draw (risk R8): text,
  # a path, an image scaled with nearest neighbour, alpha over a pattern, and the hatching.

  @android @stage-layout
  Scenario: Step 124 reads that an element lies on a side of another, at least a gap apart
    Given the app is launched
    Then `#settings-button` lies above `#overlay-toggle` at least 12 pt apart
    And `#coordinates-label` lies left of `#settings-button`

  # fails with: the gap is 12.0 pt
  @android @stage-layout @fails-at-2
  Scenario: Step 124 fails on a gap that is too small
    Given the app is launched
    Then `#settings-button` lies above `#overlay-toggle` at least 16 pt apart

  # fails with: does not lie above `#settings-button` [336.0, 40.0, 384.0, 88.0 pt]: it reaches 108.0 pt past its edge
  @android @stage-layout @fails-at-2
  Scenario: Step 124 fails on an element on the other side
    Given the app is launched
    Then `#overlay-toggle` lies above `#settings-button`

  @android @stage-layout
  Scenario: Step 125 reads shared edges
    Given the app is launched
    Then `#settings-button` and `#overlay-toggle` share their left edge
    And `#settings-button` and `#overlay-toggle` share their right edge

  # fails with: `#settings-button`'s top edge lies at 40.0 pt and `#overlay-toggle`'s at 100.0 pt
  @android @stage-layout @fails-at-2
  Scenario: Step 125 fails on edges apart
    Given the app is launched
    Then `#settings-button` and `#overlay-toggle` share their top edge

  @android @stage-layout
  Scenario: Step 126 reads a size, exactly and within a tolerance
    Given the app is launched
    Then `#settings-button` is 48 × 48 pt
    And `#coordinates-label` is 200 × 30 pt (±2 pt)

  # fails with: `#coordinates-label` is 200.0 × 32.0 pt, expected 200.0 × 30.0 pt within ±0.5 pt
  @android @stage-layout @fails-at-2
  Scenario: Step 126 fails on another size
    Given the app is launched
    Then `#coordinates-label` is 200 × 30 pt

  @android @stage-layout
  Scenario: Step 127 reads touch targets, grown to the platform's minimum
    Given the app is launched
    Then `#settings-button` is at least 48 × 48 pt to touch
    And `#selected-time` is at least 48 × 48 pt to touch
    And `#selected-time` is 24 × 24 pt

  @android @stage-layout
  Scenario: Step 127 reads the touch target of an element scrolled out of view
    Given the app is launched
    Then `#clear-saved-button` is at least 48 × 48 pt to touch

  # fails with: `#clear-saved-button` shows nothing: its visible bounds are empty
  @android @stage-layout @fails-at-2
  Scenario: Step 126 fails on an element scrolled out of view, which shows no bounds
    Given the app is launched
    Then `#clear-saved-button` is 24 × 24 pt

  # fails with: `#coordinates-label`'s touch target is 200.0 × 32.0 pt
  @android @stage-layout @fails-at-2
  Scenario: Step 127 fails on an element that takes no touch, whose touch target is its bounds
    Given the app is launched
    Then `#coordinates-label` is at least 48 × 48 pt to touch

  @android @stage-layout
  Scenario: Step 128 reads the compact layout
    Given the app is launched
    Then the compact layout is shown

  # fails with: the wide layout is not shown: `#coordinates-label`
  @android @stage-layout @fails-at-2
  Scenario: Step 128 fails on the wide layout where a floating element spans the crosshair
    Given the app is launched
    Then the wide layout is shown

  @android @stage-layout-wide
  Scenario: Step 128 reads the wide layout
    Given the app is launched
    Then the wide layout is shown

  # fails with: the compact layout is not shown: `#sun-panel`
  @android @stage-layout-wide @fails-at-2
  Scenario: Step 128 fails on the compact layout where the panel is not docked
    Given the app is launched
    Then the compact layout is shown

  @android @stage-layout
  Scenario: Step 129 reads the gaps between the floating elements
    Given the app is launched
    Then the floating elements are at least 12 pt apart and do not overlap

  # fails with: `#settings-button` [336.0, 40.0, 384.0, 88.0 pt] and `#overlay-toggle` [336.0, 100.0, 384.0, 148.0 pt] are 12.0 pt apart, expected at least 16.0 pt
  @android @stage-layout @fails-at-2
  Scenario: Step 129 fails on a gap that is too small
    Given the app is launched
    Then the floating elements are at least 16 pt apart and do not overlap

  # fails with: the touch targets of `#attribution-button`
  @android @stage-layout-crowded @fails-at-2
  Scenario: Step 129 fails on touch targets that overlap while their bounds keep apart
    Given the app is launched
    Then the floating elements are at least 8 pt apart and do not overlap

  @android @stage-layout
  Scenario: Step 130 reads the safe area, with the docked panel by its content
    Given the app is launched
    Then every floating element lies inside the safe area, at least 16 pt from its edges

  # fails with: `#coordinates-label` [16.0, 40.0, 216.0, 72.0 pt] is not inside the safe area [0.0, 24.0, 400.0, 802.0 pt]
  @android @stage-layout @fails-at-2
  Scenario: Step 130 fails on a margin that is too small
    Given the app is launched
    Then every floating element lies inside the safe area, at least 20 pt from its edges

  # fails with: `#debug-box` [16.0, 10.0, 116.0, 30.0 pt] is not inside the safe area
  @android @stage-layout-crowded @fails-at-2
  Scenario: Step 130 fails on an element under the status bar
    Given the app is launched
    Then every floating element lies inside the safe area, at least 0 pt from its edges

  # fails with: the touch target of `#overlay-status-card` [4.0, 16.0, 52.0, 64.0 pt] is not inside the safe area
  @android @stage-layout-edge @fails-at-2
  Scenario: Step 130 fails on a touch target that reaches under the status bar
    Given the app is launched
    Then every floating element lies inside the safe area, at least 4 pt from its edges

  @android @stage-layout
  Scenario: Step 131 reads the room around the crosshair
    Given the app is launched
    Then no floating element lies within 100 pt of the crosshair's box

  # fails with: `#location-button` [336.0, 340.0, 384.0, 388.0 pt] lies 124.0 pt from the crosshair's box
  @android @stage-layout @fails-at-2
  Scenario: Step 131 fails on an element too near the crosshair
    Given the app is launched
    Then no floating element lies within 130 pt of the crosshair's box

  # fails with: `#first-run-hint` [150.0, 400.0, 250.0, 420.0 pt] lies over the crosshair's box
  @android @stage-layout-crowded @fails-at-2
  Scenario: Step 131 fails on an element over the crosshair
    Given the app is launched
    Then no floating element lies within 0 pt of the crosshair's box

  @android @stage-layout
  Scenario: Step 132 reads every text whole, in a scrolling element too
    Given the app is launched
    Then no text on the screen is truncated or cut off

  @android @stage-layout-cut-debug
  Scenario: Step 132 leaves the debug box's lines out
    Given the app is launched
    Then no text on the screen is truncated or cut off

  # fails with: the text `Sonnenaufgang um 07:42` is truncated: its line 1 ends with an ellipsis
  @android @stage-layout-cut-ellipsis @fails-at-2
  Scenario: Step 132 fails on an ellipsis
    Given the app is launched
    Then no text on the screen is truncated or cut off

  # fails with: the text `Sonnenaufgang um 07:42` is cut off: its lines need
  @android @stage-layout-cut-overflow @fails-at-2
  Scenario: Step 132 fails on a text whose lines need more than its box
    Given the app is launched
    Then no text on the screen is truncated or cut off

  # fails with: the text `Sonnenaufgang morgen um 07:42` is cut off: only its first
  @android @stage-layout-cut-lines @fails-at-2
  Scenario: Step 132 fails on a text with more lines than it may show
    Given the app is launched
    Then no text on the screen is truncated or cut off

  # fails with: the text `Abgeschnitten` is cut off: [
  @android @stage-layout-cut-parent @fails-at-2
  Scenario: Step 132 fails on a text that its container clips
    Given the app is launched
    Then no text on the screen is truncated or cut off

  @android @stage-layout
  Scenario: Step 133 reads content that scrolls, fits, or is cut off
    Given the app is launched
    Then the content of `#details` does scroll
    And the content of `#search-results` does not scroll
    And the content of `#settings-page` does scroll

  # fails with: the content of `#details` does not fit: it scrolls by up to
  @android @stage-layout @fails-at-2
  Scenario: Step 133 fails on content that does not fit
    Given the app is launched
    Then the content of `#details` does not scroll

  # fails with: the content of `#search-results` fits: its scrolling element has no room to scroll
  @android @stage-layout @fails-at-2
  Scenario: Step 133 fails on content that fits
    Given the app is launched
    Then the content of `#search-results` does scroll

  @android @stage-layout
  Scenario: Step 250 reads what can be scrolled
    Given the app is launched
    Then `#details` can be scrolled
    And `#settings-page` cannot be scrolled
    And `#search-results` cannot be scrolled

  # fails with: `#settings-page` cannot be scrolled: neither it nor an element in it scrolls
  @android @stage-layout @fails-at-2
  Scenario: Step 250 fails on content that is cut off without scrolling
    Given the app is launched
    Then `#settings-page` can be scrolled

  # fails with: `#details` can be scrolled: 
  @android @stage-layout @fails-at-2
  Scenario: Step 250 fails on an element that scrolls
    Given the app is launched
    Then `#details` cannot be scrolled

  @android @stage-layout
  Scenario: Step 134 reads the scroll offset
    Given the app is launched
    Then `#details` is scrolled by 40 pt
    And `#details` is scrolled by 38 pt (±5 pt)

  # fails with: `#details` is scrolled by 40.0 pt, expected 30.0 pt within ±5 pt
  @android @stage-layout @fails-at-2
  Scenario: Step 134 fails on another offset
    Given the app is launched
    Then `#details` is scrolled by 30 pt (±5 pt)

  # fails with: `#settings-page` does not scroll
  @android @stage-layout @fails-at-2
  Scenario: Step 134 fails on an element that does not scroll
    Given the app is launched
    Then `#settings-page` is scrolled by 0 pt

  @android @stage-layout
  Scenario: Step 135 reads a pixel, exactly and within a tolerance
    Given the app is launched
    Then the pixel at the centre of `#details-day-length` is #E1E6EB
    And the pixel at the centre of `#details-day-length` is #E0E6EC (±1 per channel)
    And the pixel at (0, 0) pt from the crosshair is #14202B

  # fails with: the pixel at (206.0, 392.0) pt is #E1E6EB, expected #E1E6EC
  @android @stage-layout @fails-at-2
  Scenario: Step 135 fails on another colour
    Given the app is launched
    Then the pixel at the centre of `#details-day-length` is #E1E6EC

  # fails with: lies outside the screen
  @android @stage-layout @fails-at-2
  Scenario: Step 135 fails on a point off the screen
    Given the app is launched
    Then the pixel at (0, 500) pt from the crosshair is #FFFFFF

  @android @stage-layout
  Scenario: Step 136 reads the background and the foreground of a text and of an icon
    Given the app is launched
    Then the background of `#sun-state` is #14202B
    And the foreground of `#sun-state` is #FFFFFF
    And the foreground of `#location-button` is #3A6496
    And the background of `#location-button` is #E1E6EB

  # fails with: `#details-day-length` has no foreground: all of its
  @android @stage-layout @fails-at-2
  Scenario: Step 136 fails on an element that draws nothing but its background
    Given the app is launched
    Then the foreground of `#details-day-length` is #14202B

  # fails with: the background of `#sun-state` is #14202B, expected #14202C
  @android @stage-layout @fails-at-2
  Scenario: Step 136 fails on another background
    Given the app is launched
    Then the background of `#sun-state` is #14202C

  # fails with: the foreground of `#sun-state` is #FFFFFF, expected #F0F0F0 within ±8 per channel
  @android @stage-layout @fails-at-2
  Scenario: Step 136 fails on another foreground
    Given the app is launched
    Then the foreground of `#sun-state` is #F0F0F0

  @android @stage-layout
  Scenario: Step 137 reads a contrast ratio
    Given the app is launched
    Then the contrast of the foreground of `#sun-state` against its background is at least 15:1
    And the contrast of the foreground of `#location-button` against its background is at least 4.5:1

  # fails with: against its background #14202B is 16.52:1, expected at least 17:1
  @android @stage-layout @fails-at-2
  Scenario: Step 137 fails on a lower contrast
    Given the app is launched
    Then the contrast of the foreground of `#sun-state` against its background is at least 17:1

  # fails with: `#details-day-length` has no foreground
  @android @stage-layout @fails-at-2
  Scenario: Step 137 fails on an element without a foreground
    Given the app is launched
    Then the contrast of the foreground of `#details-day-length` against its background is at least 3:1

  @android @stage-layout
  Scenario: Step 138 reads typefaces and sizes from the glyphs drawn
    Given the app is launched
    Then the text of `#details-sunrise` is set in `Coming Soon` at least 20 pt
    And the text of `#details-sunset` is set in `Cutive Mono`

  # fails with: is not drawn in "Coming Soon"
  @android @stage-layout @fails-at-2
  Scenario: Step 138 fails on a text drawn in another typeface
    Given the app is launched
    Then the text of `#details-altitude` is set in `Coming Soon`

  # fails with: is not drawn in "Coming Soon"
  @android @stage-layout @fails-at-2
  Scenario: Step 138 fails on a bundled typeface drawn as another bundled one
    Given the app is launched
    Then the text of `#details-sunset` is set in `Coming Soon`

  # fails with: is set at 20.0 pt, less than 22.0 pt
  @android @stage-layout @fails-at-2
  Scenario: Step 138 fails on a smaller size
    Given the app is launched
    Then the text of `#details-sunrise` is set in `Coming Soon` at least 22 pt

  # fails with: no bundled font file is of the family "Roboto"
  @android @stage-layout @fails-at-2
  Scenario: Step 138 fails on a typeface that is not bundled
    Given the app is launched
    Then the text of `#details-altitude` is set in `Roboto`

  # fails with: `#details-day-length` shows no text
  @android @stage-layout @fails-at-2
  Scenario: Step 138 fails on an element without text
    Given the app is launched
    Then the text of `#details-day-length` is set in `Coming Soon`

  @android @stage-layout
  Scenario: Step 232 reads the bundled font's glyphs
    Given the app is launched
    Then the bundled typeface `Coming Soon` has a glyph for every character of `Sonnig bis 12:30, 46.6863° N`
    And the bundled typeface `Cutive Mono` has a glyph for every character of `0123456789:`

  # fails with: have no glyph for U+65E5
  @android @stage-layout @fails-at-2
  Scenario: Step 232 fails on a character without a glyph
    Given the app is launched
    Then the bundled typeface `Coming Soon` has a glyph for every character of `Sonne 日`

  # fails with: no bundled font file is of the family "Roboto"
  @android @stage-layout @fails-at-2
  Scenario: Step 232 fails on a typeface that is not bundled
    Given the app is launched
    Then the bundled typeface `Roboto` has a glyph for every character of `Sonne`

  @android @stage-layout
  Scenario: Step 139 reads the symbol exposed and drawn
    Given the app is launched
    Then `#location-button` shows the symbol `my_location`
    And `#settings-button` shows the symbol `settings`
    And `#overlay-toggle` shows the symbol `layers`

  # fails with: `#location-button` shows the symbol my_location, expected location_searching
  @android @stage-layout @fails-at-2
  Scenario: Step 139 fails on another exposed symbol
    Given the app is launched
    Then `#location-button` shows the symbol `location_searching`

  # fails with: exposes the symbol my_location but its pixels are not that symbol's
  @android @stage-layout-icons-wrong @fails-at-2
  Scenario: Step 139 fails on a symbol exposed but another drawn
    Given the app is launched
    Then `#location-button` shows the symbol `my_location`

  # fails with: `#sun-state` exposes no symbol
  @android @stage-layout @fails-at-2
  Scenario: Step 139 fails on an element without a symbol
    Given the app is launched
    Then `#sun-state` shows the symbol `settings`

  @android @stage-layout
  Scenario: Step 233 reads every icon
    Given the app is launched
    Then every icon on the screen is a `Material Symbols Rounded` symbol

  # fails with: is a symbol of Material Symbols Rounded, expected Material Icons
  @android @stage-layout @fails-at-2
  Scenario: Step 233 fails on another set
    Given the app is launched
    Then every icon on the screen is a `Material Icons` symbol

  # fails with: exposes my_location but its pixels are not that symbol's
  @android @stage-layout-icons-wrong @fails-at-2
  Scenario: Step 233 fails on an icon that draws another symbol
    Given the app is launched
    Then every icon on the screen is a `Material Symbols Rounded` symbol

  # fails with: exposes cogwheel, which Material Symbols Rounded has no symbol of
  @android @stage-layout-icons-name @fails-at-2
  Scenario: Step 233 fails on a name that the set does not have
    Given the app is launched
    Then every icon on the screen is a `Material Symbols Rounded` symbol

  # fails with: exposes no symbol set, expected Material Symbols Rounded
  @android @stage-layout-icons-set @fails-at-2
  Scenario: Step 233 fails on an icon without its set
    Given the app is launched
    Then every icon on the screen is a `Material Symbols Rounded` symbol

  # fails with: no icon is on the screen
  @android @stage-layout-cut-debug @fails-at-2
  Scenario: Step 233 fails on a screen without icons
    Given the app is launched
    Then every icon on the screen is a `Material Symbols Rounded` symbol

  @android @stage-layout
  Scenario: Step 140 reads a visible focus
    Given the app is launched
    Then `#now-button` shows a focus indicator
    And `#now-button` shows a focus indicator

  # fails with: `#date-button` does not have the keyboard focus
  @android @stage-layout @fails-at-2
  Scenario: Step 140 fails on an element without the focus
    Given the app is launched
    Then `#date-button` shows a focus indicator

  # fails with: no pixel of it or within 8 pt around it differs
  @android @stage-layout-focus-hidden @fails-at-2
  Scenario: Step 140 fails on a focus that draws nothing
    Given the app is launched
    Then `#now-button` shows a focus indicator

  @android @stage-layout
  Scenario: Step 226 compares bounds with noted ones
    Given the app is launched
    When the bounds of `#settings-button` are noted as `gear`
    Then `#settings-button` has the bounds noted as `gear`
    And `#overlay-toggle` has the bounds noted as `gear` (±60 pt)

  # fails with: `#overlay-toggle`'s bounds are [336.0, 100.0, 384.0, 148.0 pt], expected those noted as `gear`
  @android @stage-layout @fails-at-3
  Scenario: Step 226 fails on other bounds
    Given the app is launched
    When the bounds of `#settings-button` are noted as `gear`
    Then `#overlay-toggle` has the bounds noted as `gear`

  @android @stage-layout
  Scenario: Step 227 reads widths and heights against a limit
    Given the app is launched
    Then `#coordinates-label` is 200 pt wide or more
    And `#coordinates-label` is 32 pt tall or less
    And `#coordinates-label` is 32.4 pt tall or more

  # fails with: `#coordinates-label` is 32.0 pt tall, expected 33.0 pt or more
  @android @stage-layout @fails-at-2
  Scenario: Step 227 fails on a height below the limit
    Given the app is launched
    Then `#coordinates-label` is 33 pt tall or more

  # fails with: `#coordinates-label` is 200.0 pt wide, expected 150.0 pt or less
  @android @stage-layout @fails-at-2
  Scenario: Step 227 fails on a width above the limit
    Given the app is launched
    Then `#coordinates-label` is 150 pt wide or less

  @android @stage-layout
  Scenario: Step 228 reads equal widths
    Given the app is launched
    Then `#settings-button` and `#overlay-toggle` are equally wide
    And `#settings-button` and `#overlay-toggle` are equally tall

  # fails with: `#coordinates-label` is 32.0 pt tall and `#settings-button` 48.0 pt
  @android @stage-layout @fails-at-2
  Scenario: Step 228 fails on other heights
    Given the app is launched
    Then `#coordinates-label` and `#settings-button` are equally tall

  @android @stage-layout
  Scenario: Step 229 reads touch targets apart
    Given the app is launched
    Then the touch targets of `#settings-button`, `#overlay-toggle` and `#location-button` do not overlap

  # fails with: the touch targets of `#selected-time` [210.0, 368.0, 258.0, 416.0 pt] and `#details-day-length` [196.0, 380.0, 216.0, 404.0 pt] overlap
  @android @stage-layout @fails-at-2
  Scenario: Step 229 fails on a grown touch target over another element
    Given the app is launched
    Then the touch targets of `#selected-time` and `#details-day-length` do not overlap

  @android @stage-layout
  Scenario: Step 230 reads a smoothed hatching in a rounded swatch
    Given the app is launched
    Then the hatching around the centre of `#legend-unknown-swatch` is #8A8A8A on #FFFFFF

  # fails with: pixels are stripes (#5A6A7A): there is no gap between stripes
  @android @stage-layout @fails-at-2
  Scenario: Step 230 fails on a plain fill, which has no gaps
    Given the app is launched
    Then the hatching around the centre of `#legend-shade-swatch` is #5A6A7A on #FFFFFF

  # fails with: the stripes are level
  @android @stage-layout @fails-at-2
  Scenario: Step 230 fails on level stripes
    Given the app is launched
    Then the hatching around the centre of `#details-civil-dawn` is #3A6496 on #FFFFFF

  # fails with: the stripes are upright
  @android @stage-layout @fails-at-2
  Scenario: Step 230 fails on upright stripes
    Given the app is launched
    Then the hatching around the centre of `#details-civil-dusk` is #3A6496 on #FFFFFF

  # fails with: no mix of #3A6496 and #FFFFFF
  @android @stage-layout @fails-at-2
  Scenario: Step 230 fails on other colours
    Given the app is launched
    Then the hatching around the centre of `#legend-unknown-swatch` is #3A6496 on #FFFFFF

  # fails with: not within ±0 per channel of #8A8A8A
  @android @stage-layout @fails-at-2
  Scenario: Step 230 fails on smoothed edges where a tolerance is given
    Given the app is launched
    Then the hatching around the centre of `#legend-unknown-swatch` is #8A8A8A (±0 per channel) on #FFFFFF

  # fails with: all 1024 pixels are ground (#FFFFFF): no stripe is drawn
  @android @stage-layout @fails-at-2
  Scenario: Step 230 fails on an area without hatching
    Given the app is launched
    Then the hatching around the centre of `#details-day-length` is #3A6496 on #FFFFFF

  @android @stage-layout
  Scenario: R8 reads text drawn in its colour exactly
    Given the app is launched
    Then the pixel at the centre of `#about-version` is #3A6496
    And the foreground of `#about-version` is #3A6496
    And the background of `#about-version` is #FFFFFF

  @android @stage-layout
  Scenario: R8 reads a path exactly, inside and outside
    Given the app is launched
    Then the pixel at the centre of `#about-licence` is #FFC400
    And the pixel at (-87.5, 27.5) pt from the crosshair is #FFFFFF

  @android @stage-layout
  Scenario: R8 reads an image scaled with nearest neighbour exactly, up to its edges
    Given the app is launched
    Then the pixel at (20, 45) pt from the crosshair is #FF0000
    And the pixel at (60, 45) pt from the crosshair is #00FF00
    And the pixel at (20, 85) pt from the crosshair is #0000FF
    And the pixel at (60, 85) pt from the crosshair is #FFFF00
    And the pixel at (39.75, 64.75) pt from the crosshair is #FF0000
    And the pixel at (40.25, 65.25) pt from the crosshair is #FFFF00

  @android @stage-layout
  Scenario: R8 reads alpha over a pattern exactly
    Given the app is launched
    Then the pixel at (92, 65) pt from the crosshair is #14283C
    And the pixel at (96, 65) pt from the crosshair is #666666

  @android @stage-layout
  Scenario: R8 reads the hatching exactly
    Given the app is launched
    Then the hatching around the centre of `#details-elevation` is #3A6496 (±0 per channel) on #FFFFFF
