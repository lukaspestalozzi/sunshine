# Proposal

## Why

A hiker needs to find a place by name or coordinates, see where they are, and set resolution,
units and defaults (spec 3.9–3.11). These pages and features are separate from the map and the
overlay, and need the browser's storage, permission and geolocation seams.

## What Changes

- Search: the Search page, result list, saved places, coordinate parsing, Photon requests with
  their etiquette (`core/search`, `services/search`, `ui/search`).
- Settings: the Settings page, choice dialogs, Custom resolution page, About, the debug box
  (`ui/settings`, `ui/debug`, `services/debug`).
- My location: the location button, access, position dot and accuracy circle, notices
  (`core/location`, `ui/location`).

## Capabilities

### New Capabilities
None.

### Modified Capabilities
None. No spec-level behaviour changes: `skip_specs: true`.

## Impact

- Implements row 7 of `docs/roadmap.md`, for `spec/SPEC.md` draft 0.10 at commit 4b3df51 (PROJ-9).
- Platform folder: `web/`; it reads no code of another platform (PROJ-7).
- Trust-critical files: none added.
- Recorded after the work, at the end of the run. Merge commits: 185da15 (search, settings, About,
  debug box), ba074e2 (my location), d376e0f and 34f4b27 (fixes of the definitions they exposed).
