---
name: Sunshine
description: A map of sun and shade in the Alps. The panel's upper edge is the ridge, and the sun is moved along its path.
colors:
  paper: '#FFFFFF'
  ink: '#14202B'
  slate: '#4A5866'
  sun: '#FFC400'
  sun-tint: '#FFF0B8'
  shade: '#3A6496'
  shade-far: '#8FB4DA'
  night: '#0E1B2C'
  fog: '#E1E6EB'
  off-far: '#C0CAD4'
  off-near: '#98A5B2'
  hatch: '#66717D'
  disabled: '#626D79'
  here: '#D42A20'
  stale: '#8A949E'
  link: '#1D4A7A'
typography:
  headline: { fontFamily: Atkinson Hyperlegible Next, fontSize: 20px, fontWeight: 600, lineHeight: 26px }
  time-label: { fontFamily: Atkinson Hyperlegible Next, fontSize: 18px, fontWeight: 600, lineHeight: 24px }
  row: { fontFamily: Atkinson Hyperlegible Next, fontSize: 17px, fontWeight: 400, lineHeight: 22px }
  body: { fontFamily: Atkinson Hyperlegible Next, fontSize: 16px, fontWeight: 400, lineHeight: 22px }
  secondary: { fontFamily: Atkinson Hyperlegible Next, fontSize: 15px, fontWeight: 400, lineHeight: 20px }
  small: { fontFamily: Atkinson Hyperlegible Next, fontSize: 14px, fontWeight: 400, lineHeight: 20px }
  attribution: { fontFamily: Atkinson Hyperlegible Next, fontSize: 12px, fontWeight: 400, lineHeight: 17px }
rounded:
  sm: 6px
  md: 12px
  lg: 20px
  full: 9999px
spacing:
  '1': 4px
  '2': 8px
  '3': 12px
  '4': 16px
  '5': 20px
  '6': 24px
  touch: 48px
  edge-phone: 12px
  edge-web: 24px
components:
  panel: { background: '{colors.paper}', text: '{colors.ink}' }
  sun-path-lit: { color: '{colors.sun}', edge: '{colors.ink}', width: 4px, edgeWidth: 6.5px }
  sun-disc: { background: '{colors.sun}', border: '{colors.ink}', size: 20px }
  search-pill: { background: '{colors.paper}', typography: '{typography.row}', rounded: '{rounded.full}', height: '{spacing.touch}' }
  round-button: { background: '{colors.paper}', rounded: '{rounded.full}', size: '{spacing.touch}' }
  overlay-switch: { background: '{colors.paper}', rounded: '{rounded.full}', width: '{spacing.touch}', height: 84px, inset: 4px }
  overlay-switch-on: { sky: '{colors.sun-tint}', sun: '{colors.sun}', far: '{colors.shade-far}', near: '{colors.shade}' }
  overlay-switch-off: { sky: '{colors.fog}', sun: '{colors.paper}', far: '{colors.off-far}', near: '{colors.off-near}' }
  notice: { background: '{colors.paper}', typography: '{typography.secondary}', rounded: '{rounded.lg}' }
  primary-button: { background: '{colors.sun}', border: '{colors.ink}', rounded: '{rounded.full}', height: 52px }
  primary-button-off: { background: '{colors.fog}', text: '{colors.slate}' }
  progress-bar: { background: '{colors.fog}', filled: '{colors.ink}', height: 6px }
---

# Sunshine

Q approved this design on 25 December 2026, chose the switch for sun and shade on 26 December 2026, and approved the choice behind a setting, the debug box, the website's dialogs for date and time, and the open details in wide windows on 27 December 2026, and the sliders, the page `Custom resolution`, unknown areas on the map, the new lines of the debug box and the search on 28 December 2026, and the location button with its dot and its notices, and the page `Offline maps`, on 29 December 2026, and the slope beside the altitude and in the details, and the button and the card for the map, on 1 January 2027. The [spec](../../../spec/SPEC.md) says what each part does; this file says how it looks. The pictures are in [mockups](mockups/), and the [canvas](https://claude.ai/artifact/Dmqiu3qnmPu2LAep2NXn34) (private to Q) holds the same screens with a sun that can be dragged. Where a picture and this file disagree, this file wins.

Sizes are in pt at the default text size.

## Brand & Style

The map is the product, and everything else stays light. White surfaces, thin lines, plain text instead of filled buttons. Yellow means sun and appears almost nowhere else. The one distinctive part is the ridge: the panel ends where the terrain ends, so that the sun is seen to rise and set behind it.

## Colors

- `{colors.sun}` is for the sun, the sunny parts of its path and the one primary action, always with an edge or text in `{colors.ink}`. `{colors.sun-tint}` is the sky in the switch when it is on.
- `{colors.shade}` tints the shade on the map, at the opacity from the settings (60 % by default).
- `{colors.shade-far}`, `{colors.off-far}` and `{colors.off-near}` are for the ridges in the switch only.
- `{colors.night}` fills the sun at night. `{colors.fog}` fills it while computing, and fills map tiles that are missing.
- The hatching for unknown is `{colors.hatch}` on `{colors.fog}`: stripes 2.5 pt wide, 8 pt apart, at 45°. On the map it lies on the terrain and has the opacity of the shade. Where only the ski routes are unknown, the stripes alone lie on the map, at 55 %, so that it can be read between them.
- `{colors.disabled}` is for the label or icon of a control that can't be used now. It stands 5.3:1 against `{colors.paper}`; `{colors.hatch}` is a little too light for text.
- `{colors.here}` is for the user's own position and for destructive actions, `{colors.stale}` for an old position. Each fills the circle of the accuracy at 8 % and draws its edge at 60 %.
- The map keeps its own colours. This is Q's choice for now, not for good.

## Typography

Digits are tabular, so that times don't jump while the sun is dragged. The wide layout sets the headline at 22 pt. Hour labels use `{typography.small}`.

## Layout & Spacing

| | Phone, upright | Wide (web, tablet) | Phone on its side |
| --- | --- | --- | --- |
| Drawn at | 390 × 844 | 1280 × 800 | 844 × 390 |
| Crosshair, from the top | 41 % | 40 % | 112 pt |
| Zero line of the ridge, from the bottom | 144 | 96 | 84 |
| Scale of the ridge and the path, at most | 3 pt per degree | 3.7 pt per degree | 3 pt per degree |
| Highest point of either above the zero line | 170 | 170 | 78 |
| Sun line with the sun at 0° | 120 | 160 | 70 |
| Hour labels | every hour, in summer every second | every hour | every hour |

- With the details open, the zero line moves up by 238 pt on the upright phone, by 124 pt in wide windows and by 112 pt on the phone on its side. Ridge and path then rise by at most 52, 170 and 40 pt, and on the phone on its side the sun line is 42 pt long with the sun at 0°.
- With a page open beside the map, the panel ends at the page's edge, so that the page covers nothing of it. Where headline, sun periods, date, time and `Now` don't fit in one row, the row wraps.
- The ridge runs to both edges of the window. The path keeps 14 pt from each.
- The search pill, the attribution line and the notices stand at the top left, 8 pt apart. The switch and the round buttons stand in a column at the top right, 10 pt apart: the switch, the location button, and the button `Map layers`. On the phone on its side, the location button stands at the left of the switch instead and `Map layers` under it, because ridge and sun can reach up to a third place. There, the sun's time keeps clear of the buttons: it stays at their left when the sun is under them. Where large text leaves less than 22 rem of width there, the location button stands under the search pill, still beside the switch, so that the pill keeps its one line. With the largest text on the smallest iPhone held upright, `Map layers` reaches down to the sun's path, and never to a text of the panel. On the phone, upright and on its side, the Settings button is inside the pill, because the column would otherwise reach down to the ridge on a phone on its side.
- With large text the panel grows, and ridge and path get lower (80 pt at 200 %). Hours thin out, and the row with date and time wraps.

## Elevation & Depth

One shadow for everything that floats: 0 1 4 in `{colors.ink}` at 28 %. The ridge has a soft shadow upwards: 0 −1 3 at 35 %.

## Shapes

The pill and the round buttons are fully rounded, cards and notices have `{rounded.lg}`, small labels on the map `{rounded.md}`. The panel has no rounded corners, because its edge is the ridge.

## Components

- **Ridge.** White below, a 1.2 pt line in `{colors.ink}` at 60 % on top. It is never drawn below 0°. From the first movement of the map until the new ridge is there, the line is dashed and in `{colors.hatch}`. Unknown is a flat hatched band 26 pt high.
- **Sun's path.** Dotted, 1.5 pt, in `{colors.slate}`, with a white halo 5 pt wide so that it can be read on the map. Sunny parts as in `sun-path-lit`.
- **Sun.** A disc of 20 pt on the path, with a thin line down to the hours. Its time stands above it in a white label, and above the ridge where the ridge is higher. In shade the disc is white with a dashed edge. The finger needn't meet it: everything from 24 pt above the ridge and the path down to the hours moves the sun, and the pointer of a mouse shows it (`ew-resize`).
- **Crosshair.** A ring of 18 pt with a dot, in `{colors.ink}` with a white halo. At its upper right stand the altitude and the slope in one white label, `1708 m · 23° E`; the picture is [15-slope](mockups/15-slope.png). Where it finds too little width there, because of large text or beside a round button in a low window, it begins further to the left, 13 pt from the crosshair in place of 9, so that it stays clear of the ring. Where even the whole width is too little, the slope takes a second line, without the dot. On the phone on its side and beside a notice, the label keeps to the right half: there it takes the second line first, and goes under the buttons where that is not enough. In a low window with large text it comes closer to the crosshair where it would otherwise touch the search pill. It keeps the height that the longest text needs, so that the panel never moves with the slope. The sun line runs from it and ends in a small sun of 16 pt. Each degree that the sun stands higher takes a ninetieth of its length away, down to 24 pt, as if it pointed at the sun: long in the morning and evening, short at noon in summer.
- **Headline row.** The headline, and at its right a chevron that opens the details. The sun periods stand below in `{typography.secondary}` and `{colors.slate}`.
- **Date, time, `Now`.** Text buttons without a surface, 48 pt high.
- **Details.** Two columns of label and value with hairlines in `{colors.fog}`; the first row is for the slope. The time zone stands at the end and takes a whole row, or in four columns the rest of the last one. Four columns in wide windows (rows of 38 pt) and on a phone on its side (rows of 32 pt).
- **Date dialog (website).** A card like the choice behind a setting, 366 pt wide. Under the title `Date` stand an arrow for the month before, the month and the year with a chevron each, which open a list, and an arrow for the next month. The week starts on Monday. The days stand 48 pt apart; the selected one is a disc of 42 pt in `{colors.sun}` with an edge of 1.8 pt in `{colors.ink}`, and today has a line of 16 pt under it. `Cancel` and `OK` stand at the lower right as text.
- **Time dialog (website).** The same card, 296 pt wide, with the title `Time`. Hour and minute are two fields of 88 × 64 pt with digits of 32 pt at 600, a colon between them, and an arrow above and below each. They can be typed.
- **Overlay switch.** Upright, as wide as the round buttons, 48 × 84 pt. Inside a white edge of 4 pt, two ridges stand before a sun of 26 pt with an edge of 1.8 pt in `{colors.ink}`. On, the sun stands in the sky, its centre 25 pt from the top. Off, it has set behind the ridges, at 60 pt, and everything is grey. The sun moves in 260 ms, at once with reduced motion. While `Computing sun and shade …` shows, the sun is `{colors.fog}` with a dashed edge. The colours change together with the sun. The shapes are in [the drawing](mockups/7-overlay-switch.svg).
- **Location button.** A round button with `location_searching`, or `my_location` with its middle filled while a fresh position is known. While it waits, the icon fades to 25 % and back in 1.6 s; with reduced motion it stands still at 40 %. The picture is [13-my-location](mockups/13-my-location.png).
- **Button `Map layers`.** A round button with `layers`. The picture is [16-winter-map](mockups/16-winter-map.png), and for the phone on its side with large text [19-third-button](mockups/19-third-button.png).
- **Card `Map`.** The card of the choice behind a setting, with the title `Map` and a row for each map. Under them stands the row `Ski routes` with a switch at the right, as in the settings. A tap on a row takes effect at once and leaves the card open. The picture is [20-ski-routes](mockups/20-ski-routes.png). `Close` stands at the lower right in the place of `Cancel`.
- **Position dot.** A disc of 14 pt in `{colors.here}` with a white edge of 2 pt, so that it fills the ring of the crosshair when the map is centred on it. Its circle has an edge of 1.5 pt and shows only where it is larger than the dot. Both lie over sun and shade and under the crosshair. An old position has the same shapes in `{colors.stale}`.
- **Notice with an action.** The action stands at the right of the text at 600, on a height of 48 pt that can be touched. The notices stand in this order: `offline`, the location, the winter map, the ski routes, the overlay, slowed requests. In the left half of a phone on its side, the action goes under a text that leaves it no room. With very large text, `OpenTopoMap` breaks between its words.
- **Note under a setting.** A second line under the value, in `{typography.secondary}` and `{colors.slate}`.
- **Pages.** Rows at least 56 pt high with hairlines, section titles in `{typography.secondary}` at 600. The first row of a section has no hairline above it. The title stands in `{typography.headline}` beside the back arrow; in a panel it stands at the left and the close button at the right. On wide windows, settings are a panel of 400 pt at the right with a hairline in `{colors.fog}` at its left, and search grows out of the pill to 400 pt. The map's own controls move to the edge of the panel.
- **Switch in a row.** 48 × 28 pt, fully rounded, with an edge of 1.8 pt in `{colors.ink}` and a knob of 16 pt. Off, the knob is white with the same edge and stands at the left. On, the switch is `{colors.sun}` and the knob is `{colors.ink}` and stands at the right.
- **Search pill.** The magnifier at the left, then the coordinates, then the Settings button on the phone. A tap anywhere but on that button opens the search.
- **Search.** The field looks like the pill: the arrow back at the left, the text in `{typography.row}`, a cross at the right that clears it while there is any. Under it stand, 20 pt from the edges: the notice line in `{typography.secondary}` and `{colors.slate}`; the title `Recent` like a section title, while the field is empty; the entries; and the source of the search in `{typography.small}` and `{colors.slate}`. The picture is [12-search](mockups/12-search.png).
- **Entry of the search.** A row with the title and under it, in `{typography.secondary}` and `{colors.slate}`, what it is and where it lies. The distance stands at the right in the same type. Long names wrap.
- **Search on wide windows.** The pill grows to a card 400 pt wide with corners of 24 pt, with a hairline under the field. It ends 24 pt before the crosshair where the window is too narrow for 400 pt, and never reaches down to the panel: its list scrolls. The map's line of sources and the notices move under it. The arrow closes it.
- **Slider in a row.** The name at the left and the value at the right, in `{colors.slate}`. Under them stands a track of 6 pt, fully rounded, with a hairline in `{colors.ink}`: `{colors.ink}` up to the knob and `{colors.fog}` after it. The knob is a disc of 18 pt in `{colors.ink}`. It can be touched on a height of 48 pt.
- **`Custom resolution`.** A page with two sliders, `Cell size` (`3 pt`) and `Time step` (`10 min`). Its row stands in the settings under `Shade resolution` while `Custom` is chosen, with both values under its name.
- **Choice behind a setting.** A white card with 20 pt corners in the middle of the window, 24 pt from its edges and at most 400 pt wide; the page behind it is dimmed with `{colors.ink}` at 40 %. The title is in `{typography.headline}`. Each value is a row with a ring of 24 pt at the left; the chosen one is filled with `{colors.sun}` and has a dot in `{colors.ink}`. Under a coordinate format stands the crosshair's position in that format, in `{typography.secondary}` and `{colors.slate}`. `Cancel` stands at the lower right as text. A tap on a value chooses it and closes the card.
- **Primary button.** `Download visible area` is the only one: as wide as the page, 52 pt high, fully rounded, `{colors.sun}` with an edge of 1.5 pt in `{colors.ink}` and its label in `{typography.row}` at 600. When it can't be used, it is `{colors.fog}` without an edge and its label is `{colors.slate}`. What it costs, or why it can't be used, stands under it in `{typography.secondary}` and `{colors.slate}`.
- **Region.** A row with the name, the status under it in `{typography.secondary}` and `{colors.slate}`, and at the right a pencil and a bin, 48 pt each. Under the status of an unfinished region stands a bar of 6 pt, fully rounded, as long as the text column. A tap on the text shows the area on the map. The picture is [14-offline-maps](mockups/14-offline-maps.png).
- **Question before deleting, and the name of a region.** The card of the choice behind a setting. `Cancel` and the action stand at the lower right as text; `Delete` is in `{colors.here}`. The name stands in a field 52 pt high with corners of `{rounded.md}` and an edge of 1.5 pt in `{colors.ink}`.
- **Debug box.** White at 92 % with `{rounded.md}`, under the attribution line and the notices. Text of 13 pt on lines of 17 pt in the Mono cut, names at the left and values at the right. The tiles are a table with a column each for `height`, `overlay` and `horizon`.

## Do's and Don'ts

- Do keep the lower part of the map free of controls: the ridge has a new shape at every place.
- Do use the platform's own date and clock pickers on Android and iPhone.
- Don't add filled buttons or tinted surfaces to the panel. The first sketch had them and was too heavy for Q.
- Don't show the ridge of another place as if it were the answer: it is faded from the first movement on. Don't draw a yellow path that belongs to another place or is not yet computed.
