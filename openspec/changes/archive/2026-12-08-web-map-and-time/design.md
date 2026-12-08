## Decisions

- **Own gestures instead of MapLibre's touch handlers.** MapLibre's handlers depend on animation
  frames and leave a click-suppression timer, so under the tests' paused clock drags and pinches
  did not move the map. Own one-finger pan and two-finger pinch move the camera synchronously;
  MapLibre only draws.
- **Map tiles through a custom protocol**, so that the limits of NET-5, NET-6, NET-11 and WEB-22
  apply to map tiles as to every other request.
- **Elevation requests on the page** (`app/elevation-adapter.ts`, `app/tile-worker-adapter.ts`):
  requests, limits and time limits run on the page's clock, decoding in a worker. The engine's
  tile worker had its own clock, which the tests cannot control and which hid "waiting for a
  server" from "computing".
- **Time tape on a canvas**, with its drawn states exposed for the tests (SEAMS.md).
- **Layout in code** (`geometry.ts`), not in CSS: the give-way rules of UI-17 and UI-50 need the
  measured sizes in a fixed order.
