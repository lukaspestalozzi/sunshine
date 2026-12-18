# Design: the website for spec draft 0.13

## Context

The website (`web/`, change `web-app`) implements draft 0.12. Draft 0.13 (spec commit `6ed9514`)
changes VIEW-10, VIEW-11, VIEW-13, OVL-5, INFO-10, FIND-1, FIND-2, CFG-2 and LOOK-5 and adds
FIND-8; the requirements and scenarios in `openspec/specs/` and STEPS.md 1.4 came with that
commit. The design of `web-app` (D1 to D10) holds; this change adds to it.

## Goals / Non-Goals

**Goals:** every web scenario of the changed requirements passes, apart from the one that the
spec's contradiction below keeps red; step 264 has a definition that
the self-test runs; the decisions a user could notice are in `docs/implementation-overview.md`.

**Non-Goals:** no requirement, scenario or step changes; no other platform; no change of the
website's version (CFG-3, decision 1 of the overview: the version is the release's to bump).

## Decisions

### W1 The attribution card's state

`src/ui/chrome/attribution-card.ts` holds `expanded` and `byButton`. At launch `expanded` is true
and a 5 s timer on `Platform.clock` collapses it; a gesture or tap on the map collapses it while
`byButton` is false. A tap of the button stops the timer, sets `byButton` and sets `expanded` to
the opposite of whether the card is on the screen now. `Got it` collapses it.

"Shown" for the toggle (VIEW-13 "opens the card where it is not shown") is what the user sees:
the card is expanded, not standing behind the first-run hint, and not hidden for lack of room.
So a tap while the launch's card was hidden for lack of room, or while the hint stands in its
place, opens it. Alternative: toggle `expanded` alone. Rejected: a tap on a card hidden for lack
of room, or behind the hint, would then close a card the user cannot see.

`MapScreen` decides the top card: the hint's time is VIEW-12's (until `Got it`, not while
`Sun & shade` is selected); the card shows while expanded and either opened by the button or
outside the hint's time; the hint shows in its time while the card does not. A card opened by
the button is passed to the layout as `kept` (the layout's existing mechanism), so it scrolls
and the status card hides first (VIEW-11). The button is always mounted in its slot and carries
`aria-expanded`.

### W2 The legend and the status card

The legend (`overlay-legend`, `legend-*`) is part of the attribution card, after the two lines;
the first-run hint, which also carries the attribution lines (VIEW-12), does not carry it (the
spec names only the text, the lines and `Got it`). The status card renders only while
`Sun & shade` is selected and the overlay has a notice; its notice is its only content.

### W3 The sun line

`SUN_LINE_FRACTION = 2 / 9` of the map's shorter side, cut before controls as before.

### W4 Recent entries (FIND-8)

- **Storage.** One localStorage entry `sunshine.recent`, JSON, the most recent first, read when the
  place store is built and written at every change. The place store (`data/places.ts`) owns them,
  so that `Clear saved places` removes them together with places and answers, and only once the
  database cleared (an all-or-nothing result for CFG-2's message). Alternative: a third store in
  the IndexedDB database `sunshine`. Rejected: it needs a database version 2 and an upgrade for
  five small records, and the harness, the manual 20 000-places script and the tests all open
  version 1. Both are the site's persistent storage (KEEP-1 web: "settings and saved places live
  in the site's persistent storage"); clearing the site's data removes both.
- **A place** is recorded with what its entry showed (id, title, second line, position, extent),
  so it shows the same later even if FIND-5's limit removed the saved place. Its distance is
  computed from the map centre when the page opened, as FIND-1 says for all distances.
- **Recording** happens when the page closes: `choose` records the place (unless it is the entry
  of typed coordinates) and marks the page as chosen; any other close records the field's text,
  trimmed and with white space collapsed, unless it is empty or reads as coordinates (FIND-6).
  "The same text ignoring case" compares with `toLowerCase()`; the same map object compares the
  place id. A repeated entry moves the one recorded first to the top unchanged.
- **The list** shows while the field's text is empty or white space only (the reading the
  website already takes for "an empty text", FIND-2). The heading `Recent` is an `h2`; each entry
  is a `<button>` like a result; a text has the second line `search` and no distance element. No
  search attribution follows it. Choosing a text sets the field's text and handles it as typed,
  and the focus goes back to the field.
- **Step 264** is step 110's definition over the prefix `search-recent` (one shared function).
  A tap of a recent entry is not a σ step (STEPS.md step 79 names only `#search-result-<n>`).

## Gaps and readings (GEN-6)

- **SRC-2 against VIEW-13 (a contradiction for the product owner).** SRC-2, unchanged in draft
  0.13, says that the attribution card shows exactly the two attribution lines, and its scenario
  "The attribution card shows exactly the two attribution lines" reads the whole text of
  `#attribution`. VIEW-13 of draft 0.13 puts the legend into the attribution card, and STEPS.md
  10.2 calls `attribution` "the attribution card" and `overlay-legend` "the legend in the
  attribution card". The website follows VIEW-13 and STEPS.md, the newer and more specific
  texts: the legend is inside `#attribution`. The SRC-2 scenario therefore stays red (QA-2): it
  finds the two lines followed by `Shade Unknown`. Not taken: putting the legend beside
  `#attribution` in the same visual card, which would make the scenario pass while the user still
  sees the legend in the card.
  Resolved by the product owner's revision c3958b2: SRC-2 now names the legend after the two
  lines, and its scenario reads `… Elevation: © Mapterhorn and its sources Shade Unknown`.
- **"Shown"** for the button's toggle is what the user sees (W1).
- **An empty field** is one whose text is empty or white space only (W4).
- **"Ignoring case"** ignores letter case only, not accents (W4).

## Risks / Trade-offs

- A screen reader may not announce a status card that is inserted with its notice (the card no
  longer exists without one). The notice keeps `role="status"` and `aria-live="polite"`, as the
  offline notice, which is also inserted with its text.
- An open card that the button opened and the legend make the card taller; in a very low window
  it scrolls and the status card hides first (VIEW-11).

## Migration Plan

No data migration: an absent `sunshine.recent` is an empty list; an unreadable one too (STATE-4).

## Open Questions

None.
