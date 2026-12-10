# Design

## Context

Architecture §8 (storage, search and location in the browser): settings in one `localStorage`
document, saved places and answers in IndexedDB, geolocation through the Permissions API (§0
decision 9). Section 11 holds the decisions; their text stays there.

## Goals / Non-Goals

**Goals:** the search, settings, About, debug and location scenarios pass; the browser's limits
(no rate for `watchPosition`, a 12-hour clock, no sizes) are met by the readings below.
**Non-Goals:** the offline regions (apps only), the overlay.

## Decisions

- **Search and storage:** D28 (merge radius 250 m; results the search leaves out are not saved), D15
  (recognised spellings), D14 (LV95 formulas).
- **Settings:** D30 (the permission note), D31 (choice dialog keys), D32 (text roles: 20 pt
  headings, 18 pt body, 17 pt Slate secondary, 24 pt lines), D33 (native switch drawn by itself,
  `scroll-margin` 24 pt), D41 (the start view follows `Start at` of the launch).
- **Debug:** D29 (formats of the lines), D49 (`Horizon`, `tiles`, `Memory`, `Sun periods`).
- **My location:** D10 (F = 30 s on S, not while hidden), D34 (at most one position per second of
  S), D35 (a tap finds location off within 500 ms of S), D36 (notices 10 s), D37 (dot 20 pt), D38
  (last known position drawn old), D39 (changes the browser reports are applied when they come),
  D40 (no Permissions API: the first tap asks).
- **Conflict C1 (PROJ-2):** LOC-15 "at most one per second" against two scenarios, LOC-3 "A fresh
  position turns a waiting button ready…" and LOC-11 "The dot and its accuracy circle show the latest
  position", which report a second position at the same instant of S and expect it drawn at once.
  The website follows LOC-15; computed at 2 s: 46.6900° N, 7.8700° E; expected 46.6830° N,
  7.8580° E. Both scenarios fail on every platform that keeps LOC-15.
- **Finding C DOM-31 vs SET-5:** durations of `Reuse searches for` are shown as the spec writes
  them; reclassified D by one checker, kept C by another; settled in the findings check.
- **Dependencies:** none beyond `web-calculations`.

## Risks / Trade-offs

- LOC-5's "centring when ready" branch has no scenario; the website's reading is untested there.
