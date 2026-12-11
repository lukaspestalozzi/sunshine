# Fixture spec

A small spec for the self-tests of `tools/`. It is not the product spec; it has the shape of
`spec/SPEC.md` where the checks read it.

## 0 How to use this spec

**PROJ-1 Spec first.** A rule of section 0: it gets no requirement.

## 1 Product

**PROD-1 Sun at a point.** The app MUST show whether the sun shines at a point.

## 2 Domain and definitions

**DOM-4 Default location.** The default location MUST be the Alps overview.

Places used in examples:

| Place | Latitude | Longitude | Zone in examples |
| --- | --- | --- | --- |
| Interlaken (Höhematte) | 46.6863° N | 7.8632° E | Europe/Zurich |
| Eiger (OpenStreetMap node) | 46.57763° N | 8.00547° E | Europe/Zurich |

**NET-3 Servers.** The app MUST send requests only to these servers:

| Data | Server | Request form and zooms |
| --- | --- | --- |
| Map tiles | `tile.opentopomap.org` | Appendix A |
| Elevation tiles | `tiles.mapterhorn.com` | Appendix A |
| Place search | `photon.komoot.io` | SRCH-8 |

## 3 Features

### 3.8 Offline regions (apps only)

**OFF-1 Kept tiles (apps only).** The apps MUST keep the tiles they fetch.

## 6 Android

**AND-1 Android version.** The app MUST run on Android 10 and later.

## 8 Web

**WEB-1 Browsers.** The website MUST run in current browsers.

## 9 From this spec to the running apps

**GEN-1 Phases.** A rule of section 9: it gets no requirement.

## Appendix A: Data sources and attribution

**DATA-1 Map tiles.** The map tiles MUST come from OpenTopoMap.

## Appendix B: Reference values

| ID | Time | Expected |
| --- | --- | --- |
| REF-1 | 2025-12-21 12:00 UTC+1 | azimuth 173.5° |

**REF-42 Pinned pixels.** A paragraph of Appendix B with a bold id: no rule.
