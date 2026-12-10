# pages Specification

## Purpose

The pages of Sunshine: the page frame with its top bar, the Settings page with its entries and choice dialogs, the Custom resolution page, the Offline page of the apps and the Search page (spec section 4.3, UI-26 to UI-31).

## Requirements

### Requirement: UI-26 Page frame
Each page MUST fill the whole window with Paper, including behind the system bars, and lay out its content inside the safe area. Its top bar, in the platform's style (UI-38), MUST hold at its start the back arrow, an icon without text, a 48 × 48 pt touch target described `Back` (UI-46), followed by the title: `settings-back` and `Settings` on the Settings page, `custom-resolution-back` and `Custom resolution` on the Custom resolution page.

#### Scenario: The Settings page fills the window with Paper below its top bar
@android @ios @web
- GIVEN the window is 402 × 874 pt
- AND the app is launched
- WHEN the user taps `#settings-button`
- THEN `#settings-page` is 402 × 874 pt
- AND the background of `#settings-page` is #FFFFFF
- AND `#settings-back` lies left of `#settings-title`
- AND `#settings-title` shows `Settings`
- AND the accessible name of `#settings-back` is `Back`
- AND `#settings-back` is at least 48 × 48 pt to touch

#### Scenario: The Custom resolution page has its back arrow and title
@android @ios @web
- GIVEN the stored settings are:
  | setting          | value  |
  | Shade resolution | Custom |
- AND the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#setting-custom-resolution`
- THEN the background of `#custom-resolution-page` is #FFFFFF
- AND `#custom-resolution-back` lies left of `#custom-resolution-title`
- AND `#custom-resolution-title` shows `Custom resolution`
- AND the accessible name of `#custom-resolution-back` is `Back`
- AND `#custom-resolution-back` is at least 48 × 48 pt to touch

#### Scenario: On the website a page fills the window behind its insets
@web
- GIVEN the window is 400 × 850 pt with the insets T 47 pt and B 34 pt
- AND the app is launched
- WHEN the user taps `#settings-button`
- THEN `#settings-page` is 400 × 850 pt
- AND `#settings-back` is fully visible

### Requirement: UI-26 Page frame – Offline page of the apps
In the apps, the Offline page MUST have the frame of every page, its top bar holding the back arrow `offline-back` and the title `Offline maps`.

#### Scenario: The Offline page fills the window with Paper below its top bar
@android @ios
- GIVEN the window is 402 × 874 pt
- AND the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#offline-page` is 402 × 874 pt
- AND the background of `#offline-page` is #FFFFFF
- AND `#offline-back` lies left of `#offline-title`
- AND `#offline-title` shows `Offline maps`
- AND the accessible name of `#offline-back` is `Back`
- AND `#offline-back` is at least 48 × 48 pt to touch

### Requirement: UI-26 Page frame – scrolling and width
The top bar MUST stay fixed while the content below it scrolls vertically. The content MUST be at most 600 pt wide, centred on wider windows, while the top bar spans the window. The Search page's top bar is different (UI-31).

#### Scenario: The top bar stays while the Settings page scrolls
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- AND the user scrolls `#settings-page` down by 300 pt
- THEN `#settings-page` is scrolled by 300 pt
- AND `#settings-back` is fully visible
- AND `#settings-title` is fully visible

#### Scenario: On a wide window the content is at most 600 pt wide while the top bar spans the window
@android @ios @web
- GIVEN the window is 1180 × 820 pt
- AND the app is launched
- WHEN the user taps `#settings-button`
- THEN `#settings-back` lies left of `#setting-coordinates` at least 150 pt apart
- AND `#settings-back` lies left of `#settings-section-display` at least 150 pt apart

### Requirement: UI-27 Settings page structure
Below the top bar, the Settings page MUST show the sections `Display`, `Map`, `Calculation`, `Storage`, `Debug` and `About`, in this order, each starting with its name as a heading, with the entries of SET-2 in their order and their test ids of UI-49. Entries and About lines MUST span the content's width.

#### Scenario: The Settings page shows its sections in order, each under its heading
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- THEN `#settings-section-display` lies above `#settings-section-map`
- AND `#settings-section-map` lies above `#settings-section-calculation`
- AND `#settings-section-calculation` lies above `#settings-section-storage`
- AND `#settings-section-storage` lies above `#settings-section-debug`
- AND `#settings-section-debug` lies above `#settings-section-about`
- AND `#settings-section-display` shows `Display`
- AND `#settings-section-about` shows `About`
- AND `#settings-section-display` is announced as a heading
- AND `#settings-section-display` lies above `#setting-coordinates`
- AND `#settings-section-map` lies above `#setting-start-at`
- AND `#settings-section-about` lies above `#about-version`

#### Scenario: Entries and About lines span the content's width
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- THEN `#setting-coordinates` and `#setting-start-at` share their left edge
- AND `#setting-coordinates` and `#setting-start-at` share their right edge
- AND `#setting-coordinates` and `#about-version` share their left edge
- AND `#setting-coordinates` and `#about-version` share their right edge

### Requirement: UI-27 Settings page structure – apps
In the apps, the Settings page MUST show first, above `Display` and without a section heading, the link entry `Offline maps`: an offline-download icon at its left, then the label `Offline maps` over `Download areas to use without a connection` in secondary text, and a forward chevron at its right end. The button `Clear browsed tiles` MUST be another button, left-aligned, with its line in secondary text directly below it.

#### Scenario: The Offline maps entry comes first, above the Display section
@android @ios
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- THEN `#settings-offline-maps` lies above `#settings-section-display`
- AND `Offline maps` lies above `Download areas to use without a connection`
- AND the foreground of `Download areas to use without a connection` is #4A5866
- AND the foreground of `Offline maps` is #14202B

#### Scenario: The line of Clear browsed tiles is secondary text below the button
@android @ios
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#clear-browsed-button`
- THEN `#clear-browsed-message` lies below `#clear-browsed-button`
- AND the foreground of `#clear-browsed-message` is #4A5866
- AND `#setting-browsed-limit-note` lies below `#setting-browsed-limit`

### Requirement: UI-27 Settings page structure – entry forms
A choice entry (SET-3) MUST show its label over the current value in secondary text, and a tap on it MUST open its choice dialog (UI-28). A switch entry (SET-4) MUST show its label at the left and a switch at its right end. The slider entry `Overlay opacity` MUST show a row with the label at the left and the value in secondary text at the right end, with a full-width slider below it.

#### Scenario: A choice entry shows its label over its value and opens its dialog
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- THEN `Decimal` lies below `Coordinates`
- AND the foreground of `Decimal` is #4A5866
- AND the foreground of `Coordinates` is #14202B
- WHEN the user taps `#setting-coordinates`
- THEN `#choice-dialog` is shown

#### Scenario: A switch entry shows its label at the left of its switch
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- THEN `Timings` lies left of `#debug-switch-timings`
- AND `#debug-switch-timings` is off
- AND `#debug-switch-timings` is announced as a switch

#### Scenario: The slider entry shows its label and value above its slider
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- THEN `Overlay opacity` lies left of `#setting-overlay-opacity-value`
- AND `#setting-overlay-opacity-value` shows `60 %`
- AND the foreground of `#setting-overlay-opacity-value` is #4A5866
- AND `#setting-overlay-opacity` lies below `#setting-overlay-opacity-value`
- AND `#setting-overlay-opacity` is announced as a slider

### Requirement: UI-27 Settings page structure – links, notes, buttons and About lines
The link entry `Custom resolution` MUST show its label with a forward chevron at its right end. Notes and results (SET-8, SET-13, SET-15, OFF-24, OFF-25, SRCH-29) MUST be secondary text directly below the entry or button they belong to. The button `Clear saved places` MUST be another button (UI-38), left-aligned. Each About line (ABOUT-2) MUST be one row, and a line that opens a link MUST be underlined.

#### Scenario: The Custom resolution link entry follows Shade resolution
@android @ios @web
- GIVEN the stored settings are:
  | setting          | value  |
  | Shade resolution | Custom |
- AND the app is launched
- WHEN the user taps `#settings-button`
- THEN `#setting-custom-resolution` lies below `#setting-shade-resolution`
- AND `#setting-custom-resolution` lies above `#settings-section-storage`

#### Scenario: Notes and results are secondary text below their entry or button
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- THEN `#setting-reuse-searches-note` lies below `#setting-reuse-searches`
- AND the foreground of `#setting-reuse-searches-note` is #4A5866
- WHEN the user taps `#clear-saved-button`
- THEN `#clear-saved-message` lies below `#clear-saved-button`
- AND the foreground of `#clear-saved-message` is #4A5866
- AND `#clear-saved-button` is announced as a button

#### Scenario: The About lines follow each other one row each
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- THEN `#about-version` lies above `#about-licence`
- AND `#about-licence` lies above `#about-map-attribution`
- AND `#about-map-attribution` lies above `#about-elevation-attribution`
- AND `#about-elevation-attribution` lies above `#about-search-attribution`
- AND `#about-search-attribution` lies above `#about-icons`
- AND `#about-icons` lies above `#about-font`
- AND `#about-licence` is announced as a link

#### Scenario: About lines that open a link are underlined and the others are not
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- THEN `#about-licence` is underlined
- AND `#about-map-attribution` is underlined
- AND `#about-elevation-attribution` is underlined
- AND `#about-search-attribution` is underlined
- AND `#about-version` is not underlined
- AND `#about-icons` is not underlined
- AND `#about-font` is not underlined

### Requirement: UI-28 Choice dialog
The choice dialog of a choice entry (SET-3) MUST be titled with the entry's label and list one row per option, each with the option's text and the platform's mark of a single choice (a radio button on Android and the web, a checkmark on iOS), the selected option marked. Its dismiss button MUST read `Cancel` and change nothing; otherwise the dialog follows the platform's dialogs (UI-38).

#### Scenario: The Start at dialog lists its options with the selected one marked
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#setting-start-at`
- THEN the choice dialog `Start at` lists the options `Last view`, `My location` and `Alps overview`, with `Last view` marked

#### Scenario: The Shade resolution dialog marks only the selected option
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#setting-shade-resolution`
- THEN the choice dialog `Shade resolution` lists the options `Fast`, `Normal`, `Detailed` and `Custom`, with `Normal` marked
- AND `#choice-option-normal` is selected
- AND `#choice-option-fast` is not selected

#### Scenario: Cancel closes the choice dialog and changes nothing
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#setting-reuse-searches`
- THEN `Cancel` is shown
- WHEN the user taps `#choice-dialog-cancel`
- THEN no dialog is shown
- AND `#setting-reuse-searches` shows `Reuse searches for 30 days`
- WHEN the user taps `#setting-reuse-searches`
- THEN the choice dialog `Reuse searches for` lists the options `1 hour`, `1 day`, `7 days`, `30 days` and `365 days`, with `30 days` marked

### Requirement: UI-29 Custom resolution page
Below the top bar, the Custom resolution page MUST show two slider entries, in this order: `Sun & shade cell`, with the slider `custom-sun-shade-cell` and its value `custom-sun-shade-cell-value`; then `Sun & shade step`, with the slider `custom-sun-shade-step` and its value `custom-sun-shade-step-value`. The ranges and storing rules are in SET-11 and SET-12.

#### Scenario: The cell entry comes before the step entry with their default values
@android @ios @web
- GIVEN the stored settings are:
  | setting          | value  |
  | Shade resolution | Custom |
- AND the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#setting-custom-resolution`
- THEN `#custom-sun-shade-cell` lies above `#custom-sun-shade-step-value`
- AND `#custom-sun-shade-cell-value` lies above `#custom-sun-shade-step`
- AND `#custom-sun-shade-cell-value` shows `2 pt`
- AND `#custom-sun-shade-step-value` shows `5 min`

### Requirement: UI-29 Custom resolution page – entry look
Each entry of the Custom resolution page MUST have a row with its label at the left and its value in secondary text at the right end, and below it a full-width slider (UI-38) with one stop per allowed value.

#### Scenario: Each entry shows its label and value above its slider
@android @ios @web
- GIVEN the stored settings are:
  | setting          | value  |
  | Shade resolution | Custom |
- AND the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#setting-custom-resolution`
- THEN `Sun & shade cell` lies left of `#custom-sun-shade-cell-value`
- AND `#custom-sun-shade-cell` lies below `#custom-sun-shade-cell-value`
- AND the foreground of `#custom-sun-shade-cell-value` is #4A5866
- AND `Sun & shade step` lies left of `#custom-sun-shade-step-value`
- AND `#custom-sun-shade-step` lies below `#custom-sun-shade-step-value`
- AND the foreground of `#custom-sun-shade-step-value` is #4A5866

#### Scenario: The sliders stop at every allowed value
@android @ios @web
- GIVEN the stored settings are:
  | setting          | value  |
  | Shade resolution | Custom |
- AND the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#setting-custom-resolution`
- AND the user moves the slider `#custom-sun-shade-cell` to `1 pt`
- THEN `#custom-sun-shade-cell-value` shows `1 pt`
- WHEN the user moves the slider `#custom-sun-shade-cell` to `8 pt`
- THEN `#custom-sun-shade-cell-value` shows `8 pt`
- WHEN the user moves the slider `#custom-sun-shade-step` to `15 min`
- THEN `#custom-sun-shade-step-value` shows `15 min`
- WHEN the user moves the slider `#custom-sun-shade-step` to `30 min`
- THEN `#custom-sun-shade-step-value` shows `30 min`

### Requirement: UI-30 Offline page (apps only)
Below the top bar, the Offline page MUST show, from top to bottom (contents in OFF-5): `Download visible area`, a primary button (UI-38), left-aligned, of natural width; the line below the button in secondary text; `Regions` as a heading; the empty list's line or the region entries, newest first (OFF-17); the storage lines (OFF-22) in body text; the limit sentence (OFF-22) in secondary text.

#### Scenario: The empty Offline page shows its items in order
@android @ios
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#download-button` lies above `#download-info`
- AND `#download-info` lies above `#regions-heading`
- AND `#regions-heading` lies above `#no-regions`
- AND `#no-regions` lies above `#storage-map`
- AND `#no-regions` lies above `#storage-elevation`
- AND `#storage-map` lies above `#storage-limit-note`
- AND `#storage-elevation` lies above `#storage-limit-note`
- AND `#regions-heading` shows `Regions`
- AND `#regions-heading` is announced as a heading
- AND `#no-regions` shows `No offline regions yet`

#### Scenario: The download button is a primary button and the notes are secondary text
@android @ios
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#download-button` is enabled
- AND the background of `#download-button` is #FFC400
- AND the foreground of `#download-button` is #14202B
- AND the foreground of `#download-info` is #4A5866
- AND the foreground of `#storage-map` is #14202B
- AND the foreground of `#storage-limit-note` is #4A5866

### Requirement: UI-30 Offline page (apps only) – region entries
Each region entry MUST be a full-width row with, at its left, the name over the status in secondary text and, at its right end, the delete button, a delete icon (UI-37) in a 48 × 48 pt touch target.

#### Scenario: On Android region entries list the newest first with their parts
@android
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the user allows notifications in the permission dialog
- AND the app is closed
- AND the app is launched showing Lauterbrunnen at map zoom 12
- AND the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- THEN `#region-1-name` shows `46.5935° N, 7.9091° E` with each number ±0.0001
- AND `#region-2-name` shows `46.6863° N, 7.8632° E` with each number ±0.0001
- AND `#region-1-name` lies above `#region-1-status`
- AND `#region-1-name` lies left of `#region-1-delete`
- AND `#region-1-delete` is at least 48 × 48 pt to touch
- AND the foreground of `#region-1-status` is #4A5866

#### Scenario: On iOS region entries list the newest first with their parts
@ios
- GIVEN the device has 4096 MiB of free storage
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the app is closed
- AND the app is launched showing Lauterbrunnen at map zoom 12
- AND the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- THEN `#region-1-name` shows `46.5935° N, 7.9091° E` with each number ±0.0001
- AND `#region-2-name` shows `46.6863° N, 7.8632° E` with each number ±0.0001
- AND `#region-1-name` lies above `#region-1-status`
- AND `#region-1-name` lies left of `#region-1-delete`
- AND `#region-1-delete` is at least 48 × 48 pt to touch
- AND the foreground of `#region-1-status` is #4A5866

### Requirement: UI-30 Offline page (apps only) – delete confirmation
The delete confirmation (OFF-19) MUST have no title and follow the platform's dialogs (UI-38); its buttons MUST be `Cancel` and `Delete`, in this order, `Delete` shown as the destructive action in Here.

#### Scenario: On Android the delete confirmation has no title and offers Cancel before Delete
@android
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the user allows notifications in the permission dialog
- AND the user taps `#region-1-delete`
- THEN `#delete-dialog` shows `Delete the offline region <lat>° N, <lon>° E? <buttons>` where:
  | placeholder | value    | tolerance |
  | lat         | 46.6863  | ±0.0001   |
  | lon         | 7.8632   | ±0.0001   |
  | buttons     | any text |           |
- AND `#delete-dialog-cancel` lies left of `#delete-dialog-confirm`
- AND the foreground of `#delete-dialog-confirm` is #D42A20

#### Scenario: On iOS the delete confirmation has no title and offers Cancel before Delete
@ios
- GIVEN the device has 4096 MiB of free storage
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the user taps `#region-1-delete`
- THEN `#delete-dialog` shows `Delete the offline region <lat>° N, <lon>° E? <buttons>` where:
  | placeholder | value    | tolerance |
  | lat         | 46.6863  | ±0.0001   |
  | lon         | 7.8632   | ±0.0001   |
  | buttons     | any text |           |
- AND `#delete-dialog-cancel` lies left of `#delete-dialog-confirm`

### Requirement: UI-31 Search page
The Search page's top bar, in the platform's style, MUST hold the back arrow as UI-26 specifies and the search field (UI-38), which takes the rest of its width; while the field is not empty, the field MUST show its clear button (48 × 48 pt) at its right end.

#### Scenario: The top bar holds the back arrow and the field, which shows its clear button once not empty
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#coordinates-label`
- THEN `#search-back` lies left of `#search-field`
- AND the accessible name of `#search-back` is `Back`
- AND `#search-back` is at least 48 × 48 pt to touch
- AND `#search-clear` is not shown
- WHEN the user types `eig`
- THEN `#search-clear` is shown
- AND `#search-clear` is at least 48 × 48 pt to touch
- AND the accessible name of `#search-clear` is `Clear`

### Requirement: UI-31 Search page – keyboard
The keyboard (SRCH-4) MUST lie outside the Search page's safe area, so that nothing on the page hides behind it.

#### Scenario: The end of the result list can be seen above the keyboard
@android @ios
- GIVEN the window is 375 × 667 pt
- AND every search is answered with these places:
  | osm   | lat        | lon       | key     | value       | type   | name           | city          | state      | countrycode |
  | N1001 | 46.5776321 | 8.0054694 | natural | peak        |        | Eiger          | Grindelwald   | Bern/Berne | CH          |
  | N1002 | 46.574801  | 7.9748643 | railway | station     |        | Eigergletscher | Grindelwald   | Bern/Berne | CH          |
  | N1003 | 46.5684555 | 7.9882042 | natural | glacier     |        | Eigergletscher | Lauterbrunnen | Bern/Berne | CH          |
  | W1004 | 46.6837746 | 7.8439329 | highway | residential | street | Eigerstrasse   | Unterseen     | Bern/Berne | CH          |
  | W1005 | 46.6837633 | 7.8441848 | highway | service     | street | Eigerstrasse   | Unterseen     | Bern/Berne | CH          |
  | N1006 | 46.7095691 | 7.7293438 | place   | locality    |        | Eiget          | Sigriswil     | Bern/Berne | CH          |
  | N1007 | 46.5759874 | 7.9755618 | place   | locality    |        | Eigergletscher | Grindelwald   | Bern/Berne | CH          |
  | N1008 | 46.5781448 | 7.9935324 | natural | cliff       |        | Eiger Mushroom | Lauterbrunnen | Bern/Berne | CH          |
  | N1009 | 46.5798674 | 8.0036078 | place   | locality    |        | Eiger Nordwand | Grindelwald   | Bern/Berne | CH          |
  | N1010 | 46.6720798 | 7.6960974 | place   | locality    |        | Eigen          | Spiez         | Bern/Berne | CH          |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eig`
- THEN the on-screen keyboard is shown
- AND `#search-result-8` is shown
- WHEN the user scrolls `#search-results` until `#search-attribution` is in view
- THEN `#search-attribution` is fully visible

#### Scenario: The end of the result list can be scrolled into view below the top bar
@android @ios @web
- GIVEN the window is 375 × 667 pt
- AND every search is answered with these places:
  | osm   | lat        | lon       | key     | value       | type   | name           | city          | state      | countrycode |
  | N1001 | 46.5776321 | 8.0054694 | natural | peak        |        | Eiger          | Grindelwald   | Bern/Berne | CH          |
  | N1002 | 46.574801  | 7.9748643 | railway | station     |        | Eigergletscher | Grindelwald   | Bern/Berne | CH          |
  | N1003 | 46.5684555 | 7.9882042 | natural | glacier     |        | Eigergletscher | Lauterbrunnen | Bern/Berne | CH          |
  | W1004 | 46.6837746 | 7.8439329 | highway | residential | street | Eigerstrasse   | Unterseen     | Bern/Berne | CH          |
  | W1005 | 46.6837633 | 7.8441848 | highway | service     | street | Eigerstrasse   | Unterseen     | Bern/Berne | CH          |
  | N1006 | 46.7095691 | 7.7293438 | place   | locality    |        | Eiget          | Sigriswil     | Bern/Berne | CH          |
  | N1007 | 46.5759874 | 7.9755618 | place   | locality    |        | Eigergletscher | Grindelwald   | Bern/Berne | CH          |
  | N1008 | 46.5781448 | 7.9935324 | natural | cliff       |        | Eiger Mushroom | Lauterbrunnen | Bern/Berne | CH          |
  | N1009 | 46.5798674 | 8.0036078 | place   | locality    |        | Eiger Nordwand | Grindelwald   | Bern/Berne | CH          |
  | N1010 | 46.6720798 | 7.6960974 | place   | locality    |        | Eigen          | Spiez         | Bern/Berne | CH          |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eig`
- AND the user scrolls `#search-results` until `#search-attribution` is in view
- THEN `#search-attribution` is fully visible
- AND `#search-back` is fully visible

### Requirement: UI-31 Search page – content
Below the top bar, within the page's content width (UI-26), the Search page MUST show in this order: the notice (SRCH-6), while there is one, in secondary text; `No places found` in secondary text; the result list, scrolling vertically; and the attribution line (SRCH-3), at the list's end while it shows an entry, in secondary text, its links underlined.

#### Scenario: The notice comes before the results while a request is in progress
@android @ios @web
- GIVEN the app has saved the answer to `eiger` for the rounded crosshair 46.7, 7.9, received 1 day ago, with these places:
  | osm       | lat        | lon       | key     | value | name  | city        | state      | countrycode |
  | N31664302 | 46.5776321 | 8.0054694 | natural | peak  | Eiger | Grindelwald | Bern/Berne | CH          |
- AND every search is not answered
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eig`
- THEN `#search-notice` shows `Searching…`
- AND `#search-notice` lies above `#search-results`
- AND `#search-result-1-title` shows `Eiger`
- AND the foreground of `#search-notice` is #4A5866

#### Scenario: No places found comes below the notice and no attribution line is shown
@android @ios @web
- GIVEN the device is offline
- AND the app is launched
- WHEN the user searches for `xyz`
- THEN `#search-notice` shows `Offline · showing saved places`
- AND `#search-none-found` shows `No places found`
- AND `#search-notice` lies above `#search-none-found`
- AND the foreground of `#search-none-found` is #4A5866
- AND `#search-attribution` is not shown

#### Scenario: The attribution line ends the list of results
@android @ios @web
- GIVEN every search is answered with these places:
  | osm       | lat        | lon       | key     | value | name  | city        | state      | countrycode |
  | N31664302 | 46.5776321 | 8.0054694 | natural | peak  | Eiger | Grindelwald | Bern/Berne | CH          |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eig`
- THEN `#search-result-1` lies above `#search-attribution`
- AND `#search-attribution` shows `Search: Photon by komoot, © OpenStreetMap contributors`
- AND the foreground of `#search-attribution` is #4A5866
- WHEN the user taps `Photon` in `#search-attribution`
- THEN the address `https://photon.komoot.io/` is opened outside the app

#### Scenario: On a wide window the results keep the page's content width
@android @ios @web
- GIVEN the window is 1180 × 820 pt
- AND every search is answered with these places:
  | osm       | lat        | lon       | key     | value | name  | city        | state      | countrycode |
  | N31664302 | 46.5776321 | 8.0054694 | natural | peak  | Eiger | Grindelwald | Bern/Berne | CH          |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eig`
- THEN `#search-back` lies left of `#search-result-1` at least 150 pt apart

#### Scenario: The attribution line's links are underlined
@android @ios @web
- GIVEN every search is answered with these places:
  | osm       | lat        | lon       | key     | value | name  | city        | state      | countrycode |
  | N31664302 | 46.5776321 | 8.0054694 | natural | peak  | Eiger | Grindelwald | Bern/Berne | CH          |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eig`
- THEN `#search-attribution` shows `Search: Photon by komoot, © OpenStreetMap contributors`
- AND `Photon` is underlined
- AND `OpenStreetMap` is underlined

### Requirement: UI-31 Search page – result entries
Each result entry MUST be a full-width row with, at its left, the title over the second line in secondary text and, at its right end, clear of the texts, the distance in secondary text.

#### Scenario: A result shows its title over its second line and its distance at the right
@android @ios @web
- GIVEN every search is answered with these places:
  | osm       | lat        | lon       | key     | value | name  | city        | state      | countrycode |
  | N31664302 | 46.5776321 | 8.0054694 | natural | peak  | Eiger | Grindelwald | Bern/Berne | CH          |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eig`
- THEN the search results are:
  | title | line                               | distance |
  | Eiger | peak · Grindelwald, Bern/Berne, CH | 16 km    |
- AND `#search-result-1-title` lies above `#search-result-1-line`
- AND `#search-result-1-title` lies left of `#search-result-1-distance`
- AND `#search-result-1-line` lies left of `#search-result-1-distance`
- AND the foreground of `#search-result-1-title` is #14202B
- AND the foreground of `#search-result-1-line` is #4A5866
- AND the foreground of `#search-result-1-distance` is #4A5866
