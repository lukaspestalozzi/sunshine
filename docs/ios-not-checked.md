# What the iPhone no longer checks

The product owner decided on 24 December 2026: "Journeys only, drop them". On the iPhone the simulator
runs the journeys, the timing scenarios and the cases; every other scenario runs on the model of the
device, on Linux. The model draws no pixels, lays no boxes out and has no iOS around it, so
147 of the 994 `@ios` scenarios cannot run there. (The question to the product owner said 137;
ten scenarios of a closed app needed the simulator for a second reason and were counted wrongly.)

- 129 lose the tag `@ios` and stay as they are for the website and Android.
- 18 were for the iPhone alone and are removed; five journeys of the iPhone alone carry most of their checks (`openspec/STEPS.md` 4.9).
- By reason: 58 read colours, 64 the place, size or fit of elements, 25 the system (its language,
  clock, permission dialog, the installed app).

## Requirements without a scenario of their own on the iPhone

Each still binds the app. The second column says which journey still looks at it, on the simulator.
Read from the journeys' texts; "nothing" means that only a person or a review would find a fault.

| Requirement | What still looks at it |
| --- | --- |
| INFO-3 Information panel – scrolling and fit | The "Every screen …" journeys scroll the panel and check the date's row. Nothing for a headline of two periods. |
| LOOK-1 Colours | Nothing. A journey reads single colours of the map (Paper, Shade, Fog), none of the texts or icons. |
| LOOK-1 Colours – fog and hatch | "A bad connection" reads Fog on the map and the hatching on the tape. Nothing for the swatch and the sun symbol. |
| LOOK-1 Colours – positions and destructive actions | "Where am I" reads the dot in Here and in Stale. Nothing for the colour of a deletion. |
| LOOK-1 Colours – sun, shade and night | "A day of sun and shade" reads Shade on the map. Nothing for the tape, the sun symbol, the legend and the toggle. |
| LOOK-3 Unknown hatching | "A bad connection" reads the hatching on the tape, "A day of sun and shade" that of the map. Nothing for the legend. |
| LOOK-5 Accessibility | "Every screen …" (five journeys) and "Every screen with the screen reader on" check sizes, whole texts and names on the screens they visit. |
| LOOK-5 Accessibility – text contrast | "Every screen in a wide window" checks three texts: the offline notice, the headline and the button of a deletion. |
| OVL-5 Appearance – changing the opacity | "A day of sun and shade" changes the opacity and reads the new tint. |
| PRIN-7 English | "An iPhone set to German and the 12-hour clock". Nothing for French. |
| VIEW-10 Floating elements – notices, top card and debug box | The "Every screen …" journeys check the offline notice. Nothing for the order of the top card. |
| VIEW-10 Floating elements – overlay toggle and status card | The "Every screen …" journeys check that the toggle is whole and overlaps nothing. Nothing for the status card's place under it. |
| VIEW-11 Layout | The "Every screen …" journeys and "An iPad turned and in half its width". |
| VIEW-11 Layout – giving way | The "Every screen …" journeys on the smallest iPhone and at the largest text sizes. |
| VIEW-6 Map – tiles | "A bad connection" and "Packing a region … on iOS" read Fog where a tile is missing. |

Four more have only their journey: `APPLE-1 Devices and identity`, its `– identity`, `APPLE-2 Location` and
`NETW-2 Identification – iOS`. The other 57 requirements in the list below keep scenarios on the model.

## The scenarios

- APPLE-1 Devices and identity
  - The app runs in half the width of an iPad in landscape (layout, removed)
  - The app runs in half the width of an iPad in portrait (layout, removed)
  - The app runs on an iPad in portrait and in landscape (layout, removed)
  - The app runs on an iPhone in portrait and in landscape (layout, removed)
  - The app runs on the largest iPhone (layout, removed)
  - The app runs on the smallest iPhone (layout, removed)
  - The installed app declares iOS 26 as its lowest version (system, removed)
- APPLE-1 Devices and identity – identity
  - The installed app has the name and the bundle identifier of the spec (system, removed)
- APPLE-2 Location
  - A tap on the location button asks for access while in use with the purpose text (system, removed)
- APPLE-2 Location – access allowed once
  - After the session a tap asks for access again (system, removed)
- APPLE-2 Location – approximate access
  - Access allowed with Precise Location off shows the approximate notice (system, removed)
- APPLE-3 Platform behaviour – Dynamic Type
  - The Settings page holds at the largest Dynamic Type size (layout, removed)
  - The map screen holds at the largest Dynamic Type size (layout, removed)
  - The map screen holds at the smallest Dynamic Type size (layout, removed)
- APPLE-3 Platform behaviour – controls and pickers
  - The clock picker has Cancel and OK and is 24-hour on a device set to the 12-hour clock (system, removed)
- CFG-1 Settings
  - The sections Display, Map and Calculation hold their entries in order (layout)
  - The sections Storage, Debug and About hold their entries in order (layout)
- CFG-1 Settings – changes take effect at once
  - A new overlay opacity is drawn once the slider is let go (colours)
- CFG-1 Settings – custom resolution
  - Custom resolution is listed only while Custom is selected (layout)
- CFG-1 Settings – entries of the apps
  - The apps list Offline maps first and the browsed tiles entries in Storage (layout)
- CFG-3 About
  - About shows the version, the licence, the attributions and the credits (system)
  - The About lines stand in the order in which the rule names them (layout)
- CFG-4 Debug
  - The debug box does not scroll or cover the crosshair in a low window (layout)
  - The debug box with every group does not scroll and leaves the crosshair clear (layout)
- FIND-1 Search page
  - The list ends with the linked search attribution while it has entries (layout)
  - The on-screen keyboard is shown when Search opens (layout)
  - The search attribution shows with saved places offline and not without entries (layout)
- FIND-4 Results
  - An entry shows its title, its second line and its distance at the right (layout)
- FIND-8 Recent entries – list
  - A recent place shows its distance from the map centre, without the search attribution (layout)
- INFO-10 Sun line
  - The sun line is about two ninths of the shorter side long in the compact layout (layout)
  - The sun line is about two ninths of the shorter side long in the wide layout (layout)
  - The sun line is drawn north up (layout)
  - The sun line stops before the panel and before the controls at the top (layout)
- INFO-10 Sun line – sun symbol
  - The sun symbol is empty with an Ink edge where the badge reads Shade (colours)
- INFO-3 Information panel
  - The expanded details stand below the footer (layout)
  - The panel is shown in the wide layout with the same order (layout)
  - The panel shows its parts from top to bottom (layout)
- INFO-3 Information panel – scrolling and fit
  - The collapsed panel fits without scrolling with a headline of two periods (layout)
  - The row of date, time and Now stays in place while the rest scrolls (layout)
- INFO-4 Date and time
  - The date chip is English whatever the device's language (system)
- INFO-4 Date and time – clock picker
  - Tapping the time chip opens a 24-hour clock picker at the selected time (system)
- INFO-4 Date and time – time chip
  - The time chip is 24-hour whatever the device's clock setting (system)
- INFO-5 Time tape
  - The strip moves under the needle, which stays where it is (layout)
- INFO-7 State badge
  - The badge follows the selected time and keeps its bounds from Sun to Night (layout)
  - The badge keeps its bounds from Shade to Night (layout)
  - The badge keeps its bounds from Unknown to Night (layout)
  - The badge keeps its bounds from … to Sun (layout)
- INFO-8 Headline – wrapping
  - A headline of two periods is shown whole at twice the text size (layout)
- KEEP-1 Persistent data
  - Clearing the app's data removes tiles, regions, saved places and settings (system)
  - Kept tiles and regions are still there after an update (system)
  - Saved places, answers and settings are still there after an update (system)
- KEEP-2 Intact tiles
  - A map tile whose writing the end of the process interrupted is not stored and is fetched again (colours)
- LOOK-1 Colours
  - Surfaces are Paper and icons are Ink (colours)
  - Text is Ink (colours)
  - The appearance stays light when the device's dark mode is on (colours)
- LOOK-1 Colours – fog and hatch
  - A map tile that is not available is Fog (colours)
  - A step that is not computed yet is Fog on the tape and in the sun symbol (colours)
  - The swatch of unknown is Hatch stripes on Fog (colours)
- LOOK-1 Colours – positions and destructive actions
  - The confirmation of a region's deletion is in Here (colours)
  - The position dot is Here while fresh and Stale when old, and the map has neither colour without it (colours)
- LOOK-1 Colours – sun, shade and night
  - Night is drawn in Night on the tape and in the sun symbol (colours)
  - Sun is drawn in Sun on the tape and in the sun symbol (colours)
  - Terrain shade is drawn in Shade on the map, on the tape and in the legend (colours)
  - The selected segment of the overlay toggle is Sun with Ink text (colours)
- LOOK-3 Unknown hatching
  - At the lowest opacity unknown is still striped and shade is still plain (colours)
  - The legend's row Unknown shows the same stripes (colours)
  - Unknown cells of the map are diagonal Hatch stripes on Fog (colours)
  - Unknown steps of the tape are diagonal Hatch stripes on Fog (colours)
- LOOK-5 Accessibility
  - The attribution button and the time tape are at least 48 × 48 pt to touch (layout)
  - The controls of the Offline maps page are at least 48 × 48 pt to touch (layout)
  - The controls of the map screen are at least 48 × 48 pt to touch (layout)
  - The controls of the pages are at least 48 × 48 pt to touch (layout)
  - The links of the attribution lines are at least 24 × 24 pt to touch (layout)
- LOOK-5 Accessibility – text contrast
  - A disabled label and the destructive red have a contrast of at least 5:1 (colours)
  - Text of the Search page has a contrast of at least 7:1 (colours)
  - Text of the Settings page has a contrast of at least 7:1 (colours)
  - Text of the map screen has a contrast of at least 7:1 (colours)
  - The badge has a contrast of at least 5:1 in shade and of at least 7:1 at night (colours)
  - The placeholder of the search field has a contrast of at least 5:1 (colours)
- LOOK-5 Accessibility – text size
  - At a text size of 200 % the floating elements keep apart and clear of the crosshair (layout)
- LOOK-6 Test ids
  - The ids are the same whatever the device's language, the state and the content (system)
- NETW-2 Identification – iOS
  - Map, elevation and search requests carry the iOS User-Agent (system, removed)
  - The requests of a region download carry the iOS User-Agent (system, removed)
- NETW-4 Concurrency and rate
  - At most 20 map tile requests are in progress, and the waiting ones are sent later (colours)
- NETW-6 Answers and timeouts
  - A map tile answered with 403 stays blank (colours)
  - On a failure the stored tiles are used whatever their age (colours)
  - Tiles with an unreadable answer are failures (colours)
- NETW-6 Answers and timeouts – timeouts
  - A map tile whose answer takes 9 s is shown without a second request (colours)
- NETW-7 Search requests
  - A search sends no language on a device set to German (system)
- OVL-1 Toggle
  - Switching to Off removes the overlay (colours)
- OVL-2 Zoom
  - Just below map zoom 11 nothing is drawn or computed and the status card asks to zoom in (colours)
  - Zooming out below map zoom 11 removes the overlay and zooming in brings it back (colours)
- OVL-3 Cells
  - At map zoom 11 the overlay covers the whole map view (layout)
- OVL-5 Appearance
  - Shade is tinted at an overlay opacity of 20 % (colours)
  - Shade is tinted at an overlay opacity of 90 % (colours)
  - Sun is left clear and shade is tinted Shade at the default opacity of 60 % (colours)
  - The position dot is drawn above the overlay (colours)
  - Unknown is hatched at the overlay opacity (colours)
- OVL-5 Appearance – changing the opacity
  - A new overlay opacity tints the shown overlay without a new computation (colours)
- OVL-6 When it is computed – previous overlay and notice
  - Computing sun and shade … shows and the map stays clear until the first overlay is ready (colours)
  - The previous overlay moves with the map and the newly shown part stays clear (colours)
  - The previous overlay scales with the map and the part around it stays clear (colours)
- POS-2 Permission
  - The app does not ask for location access in the background (system)
  - The location permission dialog offers precise and approximate access (system)
- POS-4 Position dot
  - A reported heading shows no direction at the dot (colours)
  - The fresh dot is red with a circle of the reported accuracy (colours)
- POS-4 Position dot – fresh and old
  - An old position is drawn grey (colours)
- PRIN-6 One product
  - The first screen reads and looks the same on every platform (colours)
- PRIN-7 English
  - A French device shows the Settings page in English with the same percent format (system)
  - A German device with a 12-hour clock shows English text and the same formats (system)
  - Swiss coordinates keep their apostrophes on a German device (system)
- REG-1 Kept tiles
  - Kept tiles serve the same view offline after the app was closed (colours)
  - Offline, a kept tile is used whatever its age (colours)
  - Tiles that cannot be stored for lack of space are used without being kept (colours)
- REG-2 Offline maps page
  - Offline maps is the first entry of Settings (layout)
- REG-4 What a region holds
  - Offline inside a complete region no map tile is blank from map zoom 17 down to 5 (colours)
- REG-5 Downloading – in the background on iOS
  - On iOS a download goes on after a device restart when the app is opened again (system, removed)
- REG-6 Region list – deleting
  - The other region still works offline after a region was deleted (colours)
- SRC-1 Fixed sources – requests and formats
  - Map tiles are requested from OpenTopoMap in the fixed form (colours)
- SRC-2 Attribution – search results
  - The search results end with the search attribution (layout)
- STATE-2 Offline notice
  - The notice covers no control, and the map and the search work under it (layout)
  - The notice is plain text on Paper, without the red of an error and without a dialog (colours)
- STATE-2 Offline notice – the network's return
  - Blank map tiles are loaded within 5 s of the network's return, without user action (colours)
- STATE-4 What persists
  - Stored values are there after an update of the app (system)
- VIEW-1 Screens
  - The Custom resolution page replaces the map and fills the window (layout)
  - The Search page replaces the map and fills the window (layout)
  - The Settings page replaces the map and fills the window (layout)
- VIEW-1 Screens – Offline maps page of the apps
  - The Offline maps page replaces the map and fills the window (layout)
- VIEW-10 Floating elements
  - The floating elements stay inside the safe area in landscape (layout)
  - The search pill, the Settings button, the panel and the two buttons float inside the safe area (layout)
- VIEW-10 Floating elements – nothing else on the map
  - A location notice appears above the panel and does not block the map (layout)
- VIEW-10 Floating elements – notices, top card and debug box
  - The debug box shows only while a debug switch is on (layout)
  - The offline notice floats inside the safe area while the device is offline (layout)
  - The top card is the first-run hint, or else the attribution card (layout)
- VIEW-10 Floating elements – overlay toggle and status card
  - The status card with its notice stands below the overlay toggle while Sun & shade is selected (layout)
- VIEW-11 Layout
  - A phone in landscape shows two columns, one on each side of the crosshair (layout)
  - A phone in portrait shows the controls in a column at the top and the panel docked to the bottom (layout)
  - A wide portrait window shows two columns, one on each side of the crosshair (layout)
  - The crosshair stays clear with the status card, the offline notice and the debug box shown (layout)
- VIEW-11 Layout – giving way
  - The search pill, the overlay toggle and the offline notice stay whole on a small phone in landscape (layout)
- VIEW-11 Layout – text
  - The first-run hint's text wraps in a phone's window (layout)
- VIEW-4 Nothing is lost
  - A rotation keeps the camera, the date, the time, the overlay choice and the details (layout)
- VIEW-6 Map
  - The map draws tiles that it requests from OpenTopoMap (colours)
- VIEW-6 Map – tiles
  - A map tile whose request fails stays blank in Fog, also where a tile of a lower zoom is loaded (colours)
  - Map tiles that are not published stay blank in Fog (colours)
  - Map tiles whose requests fail stay blank in Fog (colours)
- VIEW-9 Start view
  - The last view is kept across an update of the app (system)
