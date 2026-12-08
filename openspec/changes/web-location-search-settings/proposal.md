## Why

Step 7 of spec/SPEC.md 9.3 (`web-location-search-settings`): my location, place search,
settings, About and debug info.

## What Changes

- `web/src/app/location.ts`: the location button's state machine on the browser's geolocation
  (LOC, WEB-13); the position dot in the map screen.
- `web/src/app/search.ts`, `places.ts`, `web/src/ui/pages/search-page.ts`: Photon requests with
  their own limiter, saved places and saved answers (SRCH, WEB-14).
- `web/src/app/settings.ts`, `web/src/ui/pages/settings-page.ts`, `custom-page.ts`: the Settings
  and Custom resolution pages, stored settings and last view (SET, WEB-10), About (ABOUT).
- `web/src/app/wakelock.ts` (SET-7), `web/src/app/debug.ts` (DEBUG), dialogs with history
  entries (WEB-9).

Delivers (sections): 3.9–3.11 and the website's part of 8 (LOC, SRCH, SET, ABOUT, DEBUG, WEB).

## Capabilities

### New Capabilities

None: step 2 (`add-specs`) wrote every requirement; this change sets `skip_specs: true`.

### Modified Capabilities

None.

## Impact

`web/src/app/`, `web/src/ui/pages/`, `web/src/ui/dialogs.ts`.
