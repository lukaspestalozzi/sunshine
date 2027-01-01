# Tile sets and plausibility horizons

The tile sets that the cases read, with the rule by which a set is built, and the plausibility horizons, with their pass rule. Only the product owner approves a change to this file or to any other in `spec/testdata/`.

## 1 Tile sets

Mapterhorn rebuilds its tiles from time to time, so a case on real terrain is reproducible only against pinned copies. All 1058 tiles of the sets below (their union, about 130 MiB) are pinned in git under `spec/testdata/`; no set is optional. A test reads the pinned copies and never the network.

A set holds the tiles that a correct implementation may read for the cases that name it:

- **Point (horizon and sun periods):** every tile within these distances of the point, as a box of tile ranges per zoom, each distance extended by 2 px of that zoom: zoom 14 within 1.5 km; zoom 13 within 1.5 km (needed only where a zoom-14 tile answers 404); zoom 12 within 6 km; zoom 11 within 25 km; zoom 10 within 150 km. These are the distances of TERR-4.
- **Overlay area:** the bounds of a 400 × 850 pt map view at map zoom 12 centred on the place, extended by the same distances. The bounds are the smallest and the largest latitude and longitude of the view's four corners. No zoom 13 is listed.
- **Elevation points:** zoom 12 only.
- **Slope maps:** one zoom-12 tile for each area.

The box of a distance D at a zoom: with D′ = D + 2 px of that zoom at the point's latitude, it reaches D′ / R north and south of the point in latitude and D′ / (R × cos φ′) east and west of it in longitude, both in radians, with φ′ the latitude of its poleward edge and R of EARTH-3. At DEM zoom n and latitude φ a pixel is 2π × R × cos φ / (2^n × 512) wide. The set holds every tile that the box touches. An overlay area's box extends the area's bounds in the same way, with the pixel taken at the area's centre.

The whole box is pinned, so that the tests do not depend on where an implementation stops tracing a ray (TERR-4). The publisher's answer is recorded for every tile of a set, including 404 (no data); a test answers a recorded 404 with 404. No tile of the sets answered 404, and no case exercises TERR-2.

| Set | Kind | Used by |
| --- | --- | --- |
| T-ELE | elevation points | `ref-28` to `ref-41` |
| T-INT | point | `ref-58-point`, `ref-59-point`, `ref-60`, `ref-62`; plausibility horizons |
| T-LAU | point | `ref-61`; plausibility horizons |
| T-GRI | point | plausibility horizons |
| T-MUE | point | plausibility horizons |
| T-KS | point | plausibility horizons |
| T-VIG | point | `ref-63`, `ref-67`, `ref-81`, `ref-82` |
| T-BRI | point | `ref-68` |
| T-VIC | point | `ref-69` |
| T-RAT | point | `ref-70` |
| T-RJU | point | `ref-71` |
| T-SLO | slope maps | `ref-84`, `ref-85` |
| T-INT-O | overlay area | `ref-58-overlay`, `ref-59-overlay`; `ref-64-z12` and `ref-64-z17` name it and read none of it |
| T-LAU-O | overlay area | `ref-65` |

The point and overlay sets also serve the tile counts of BUDGET-5.

The tiles of each set, by the box rule. Ranges are inclusive, as x / y; the tile count is in brackets. Mean tile sizes: 119, 122, 141, 141 and 146 KiB at zooms 10, 11, 12, 13 and 14.

| Set | Centre or area | Zoom 14 | Zoom 13 | Zoom 12 | Zoom 11 | Zoom 10 | Tiles |
| --- | --- | --- | --- | --- | --- | --- | --- |
| T-ELE | the points of the cases `ref-28` to `ref-41` | – | – | 2136–2140 / 1445–1448 (20) | – | – | 20, about 2.9 MiB |
| T-INT | Interlaken 46.6863, 7.8632 | 8548–8550 / 5782–5784 (9) | 4274–4275 / 2891–2892 (4) | 2136–2138 / 1444–1446 (9) | 1066–1070 / 721–724 (20) | 528–540 / 355–367 (169) | 211, about 27 MiB |
| T-LAU | Lauterbrunnen 46.5935, 7.9091 | 8551–8552 / 5788–5790 (6) | 4275–4276 / 2894–2895 (4) | 2137–2138 / 1446–1448 (6) | 1067–1070 / 721–725 (20) | 528–540 / 356–367 (156) | 192, about 25 MiB |
| T-GRI | Grindelwald 46.6242, 8.0414 | 8557–8558 / 5786–5788 (6) | 4278–4279 / 2893–2894 (4) | 2138–2140 / 1446–1447 (6) | 1067–1071 / 721–725 (25) | 529–540 / 356–367 (144) | 185, about 25 MiB |
| T-MUE | Mürren 46.5590, 7.8920 | 8550–8552 / 5791–5792 (6) | 4275–4276 / 2895–2896 (4) | 2136–2138 / 1447–1448 (6) | 1067–1070 / 722–725 (16) | 528–540 / 356–367 (156) | 188, about 25 MiB |
| T-KS | Kleine Scheidegg 46.5853, 7.9610 | 8553–8555 / 5789–5791 (9) | 4276–4277 / 2894–2895 (4) | 2137–2139 / 1446–1448 (9) | 1067–1071 / 721–725 (25) | 528–540 / 356–367 (156) | 203, about 27 MiB |
| T-VIG | Viganella church 46.0519, 8.1939 | 8564–8565 / 5824–5826 (6) | 4282 / 2912–2913 (2) | 2140–2142 / 1455–1457 (9) | 1068–1072 / 726–730 (25) | 529–540 / 358–369 (144) | 186, about 26 MiB |
| T-BRI | Bristen 46.7694, 8.6918 | 8586–8588 / 5777–5778 (6) | 4293–4294 / 2888–2889 (4) | 2145–2147 / 1443–1445 (9) | 1071–1075 / 720–724 (25) | 530–542 / 355–366 (156) | 200, about 28 MiB |
| T-VIC | Vicosoprano 46.3507, 9.6216 | 8628–8630 / 5804–5806 (9) | 4314–4315 / 2902–2903 (4) | 2156–2158 / 1450–1452 (9) | 1076–1080 / 723–727 (25) | 533–545 / 357–368 (156) | 203, about 27 MiB |
| T-RAT | Rattenberg 47.4399, 11.8941 | 8732–8734 / 5732–5734 (9) | 4366–4367 / 2866–2867 (4) | 2182–2184 / 1432–1434 (9) | 1089–1093 / 714–718 (25) | 540–551 / 352–363 (144) | 191, about 25 MiB |
| T-RJU | Rjukan 59.8787, 8.5942 | 8581–8584 / 4767–4770 (16) | 4290–4292 / 2383–2385 (9) | 2144–2147 / 1191–1193 (12) | 1070–1075 / 593–598 (36) | 528–544 / 290–305 (272) | 345, about 35 MiB |
| T-INT-O | Overlay, Interlaken: 46.6362–46.7363° N, 7.8289–7.8975° E | 8547–8552 / 5779–5787 (54) | – | 2136–2138 / 1444–1447 (12) | 1066–1070 / 720–725 (30) | 528–540 / 355–367 (169) | 265, about 34 MiB |
| T-LAU-O | Overlay, Lauterbrunnen: 46.5433–46.6436° N, 7.8748–7.9434° E | 8549–8554 / 5785–5793 (54) | – | 2136–2139 / 1445–1449 (20) | 1066–1071 / 721–725 (30) | 528–540 / 355–367 (169) | 273, about 37 MiB |
| T-SLO | Slope maps, Lauterbrunnen and Davos | – | – | 2137 / 1447 and 2160 / 1444 (2) | – | – | 2, about 0.3 MiB |

Each tile that answered 200 lies in `mapterhorn/<z>/<x>/<y>.webp`, unchanged as served. `manifest.csv` has one row per tile of the union, with the columns `z`, `x`, `y`, `status` (200, or 404 with no file), `bytes` and `sha256` (of the file, empty for a 404) and `sets` (the sets that hold the tile, separated by spaces). A test serves tiles by the manifest. A tile with no row lies outside every set. Reading a tile outside the sets that a case names in `dem` fails the case.

Unions (the smaller ones say what a run of fewer cases needs):

- the sets of the cases `ref-58-overlay` to `ref-65` (T-INT, T-LAU, T-VIG, T-INT-O, T-LAU-O): 397 tiles, about 53 MiB;
- the Bernese Oberland sets (five points and two overlays): 350 tiles, about 47 MiB;
- all sets: 1058 tiles, about 130 MiB.

## 2 Plausibility horizons

Reference-computation horizons in degrees, every 10° of azimuth, for observers at the centres of the point sets named in the table. The computation used Mapterhorn zoom 13, 0.5° steps, an eye 1.7 m above the ground, k = 0.13, and rays to 40 km. Ground heights: Interlaken 568.1 m, Lauterbrunnen 785.6 m, Grindelwald 1048.6 m, Mürren 1634.1 m, Kleine Scheidegg 2061.3 m.

The table is informative: a smoke test, not a gate and not an exact oracle. It is no case. The app's horizon at each azimuth of the table passes when:

- the reference value is 3° or more: the app's value is at most 1.0° under it, and at most 1.0° over it unless terrain within 100 m of the observer sets it;
- the reference value is below 3°: the app's value is at most 1.0° under it (any higher value passes, as terrain beyond 40 km can raise low values).

The app sees the horizon from the ground itself (TERR-4), so its value is never lower than from 1.7 m. Where the same terrain at distance d sets both, it is higher by at most atan(1.7 m / d): 0.1° at 1 km, 1° at 100 m. Nearer ground, which an eye at 1.7 m looks over, can raise it by several degrees.

A horizon from zoom 12 only differed from these values by up to 1.0°. Narrow peaks between the 10° samples are missing: the peak that hides the sun at Interlaken from 14:51 to 15:11 on 2025-12-21 (sun azimuth about 215°) lies between the 210° and 220° samples.

| Azimuth | Interlaken (T-INT) | Lauterbrunnen (T-LAU) | Grindelwald (T-GRI) | Mürren (T-MUE) | Kleine Scheidegg (T-KS) |
| --- | --- | --- | --- | --- | --- |
| 0° | 24.49 | 12.25 | 16.93 | 21.39 | 6.87 |
| 10° | 21.1 | 14.09 | 15.2 | 15.43 | 2.61 |
| 20° | 18.0 | 18.26 | 14.12 | 12.48 | 3.49 |
| 30° | 14.54 | 20.51 | 11.75 | 9.93 | 2.2 |
| 40° | 11.5 | 23.75 | 11.04 | 6.73 | 2.39 |
| 50° | 5.36 | 23.71 | 9.07 | 8.05 | 0.7 |
| 60° | 3.52 | 24.65 | 10.64 | 6.21 | 5.38 |
| 70° | 3.07 | 26.3 | 21.88 | 6.01 | 6.01 |
| 80° | 8.07 | 30.82 | 21.78 | 12.65 | 8.1 |
| 90° | 10.61 | 32.2 | 18.64 | 16.78 | 13.47 |
| 100° | 14.17 | 32.78 | 26.64 | 20.03 | 26.08 |
| 110° | 14.98 | 29.89 | 28.82 | 21.41 | 26.04 |
| 120° | 15.07 | 27.43 | 33.39 | 20.62 | 24.45 |
| 130° | 16.58 | 25.96 | 31.97 | 15.95 | 23.51 |
| 140° | 16.22 | 24.3 | 24.01 | 17.12 | 25.82 |
| 150° | 13.27 | 23.12 | 15.42 | 16.79 | 18.9 |
| 160° | 9.3 | 21.07 | 18.44 | 16.03 | 17.68 |
| 170° | 10.52 | 19.85 | 19.56 | 14.48 | 19.82 |
| 180° | 13.36 | 13.83 | 28.6 | 11.38 | 21.03 |
| 190° | 12.23 | 17.92 | 28.22 | 11.98 | 17.76 |
| 200° | 11.13 | 23.15 | 25.4 | 11.17 | 14.26 |
| 210° | 11.1 | 31.27 | 24.55 | 13.77 | 7.81 |
| 220° | 8.65 | 35.48 | 13.1 | 12.18 | 5.75 |
| 230° | 5.88 | 37.4 | 8.17 | 11.85 | 6.77 |
| 240° | 4.45 | 39.73 | 8.81 | 15.46 | 9.53 |
| 250° | 5.17 | 39.29 | 10.69 | 18.88 | 10.67 |
| 260° | 2.25 | 36.62 | 8.63 | 20.8 | 12.92 |
| 270° | 3.9 | 34.63 | 7.52 | 19.12 | 13.13 |
| 280° | 9.02 | 30.99 | 5.07 | 21.13 | 14.46 |
| 290° | 10.13 | 26.03 | 6.26 | 18.98 | 15.97 |
| 300° | 16.17 | 25.42 | 9.29 | 19.56 | 16.73 |
| 310° | 22.0 | 22.06 | 12.36 | 21.12 | 16.85 |
| 320° | 24.79 | 15.92 | 13.54 | 23.69 | 13.32 |
| 330° | 26.92 | 12.62 | 16.12 | 25.9 | 12.96 |
| 340° | 26.56 | 10.13 | 18.99 | 26.47 | 9.75 |
| 350° | 26.63 | 6.76 | 18.78 | 25.04 | 8.06 |

## 3 When the tiles were fetched

The pinned copies were fetched on 2026-12-08 (`ATTRIBUTION.md`). The reference computations behind the cases ran on tiles fetched in September 2026, apart from those of `ref-60`, `ref-61` and `ref-62`, which ran on the reference data of 2026-12-08 that `reference-tiles.csv` lists. The zoom-12 values of the cases `ref-28` to `ref-41` and the pixels of the `ref-42-*` cases are the same on both.
