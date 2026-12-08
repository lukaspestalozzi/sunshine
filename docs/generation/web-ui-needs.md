# Web UI: needs from other parts, and possible conflicts

Written by the UI implementer (steps 5 and 7). Each entry says what is needed, from whom, and what
the UI does meanwhile.

## Needs

- Overlay implementer (step 6): replace the stub in `web/src/ui/overlay-factory.ts` with a factory
  of `OverlayController` (`web/src/ui/overlay-contract.ts`). The map screen draws the toggle, the
  status card (notice and legend), the strip (night applied on top) and the progress from what the
  controller returns; the controller draws the overlay into the MapLibre map (`host.map`), below
  everything the map screen draws over the map. Elevation tiles it reads go to
  `host.recordReads(reads)` (the tests count them, SEAMS.md `elevationTileReads`).
- Calculations implementer: none blocking. The UI uses `engine/elevation.ts` (`Elevation`,
  `client`), `engine/horizon-service.ts` (`HorizonService.compute/recent`), `engine/altitude.ts`.
  The Photon answer parsing and saved-place matching live in `web/src/app/places.ts` (the
  implementation overview lists them under core; moving them is a later refactor).
- `expand_more` / `expand_less` (UI-37): @material-symbols/svg-500 ships these glyphs as
  `keyboard_arrow_down` / `keyboard_arrow_up` (the same glyphs in Material Symbols); the icons
  carry `data-icon="expand_more"` / `"expand_less"`.

## Possible conflicts

(none yet)
