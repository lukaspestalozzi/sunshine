## Decisions

- **Pages and dialogs add a history entry**, so the browser's back closes them (WEB-9); a page
  load is always a launch at the map screen.
- **Storage** in `localStorage` under the keys of SEAMS.md (`sunshine.settings`, `lastView`,
  `places`, `answers`); a refused write is reported as SET-17 says.
- **Access is read at every tap** of the location button and at every return to the
  foreground; a remembered refusal comes from the Permissions API state.
- **Photon limiter of its own**: 1 request in progress, 1 per second, 10 per 10 s, 120 per hour.
