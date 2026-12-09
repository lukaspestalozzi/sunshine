# Tile sets and plausibility horizons

The tables of Appendix B.11 and B.9 of `spec/SPEC.md`. Appendix B states the rules: which sets exist, the box rule by which a set is built, and the pass rule of the plausibility horizons. This file holds the data those rules produce. Like every file in `spec/testdata/`, it is the product owner's and no agent changes it (PROJ-6, TEST-5).

## 1 Tile sets (B.11)

The tiles of each set, by B.11's box rule. Ranges are inclusive, as x / y; the tile count is in brackets. `manifest.csv` lists the same tiles, one row each, with the sets that hold them; a test serves tiles by the manifest (B.11). Mean tile sizes: 119, 122, 141, 141 and 146 KiB at zooms 10, 11, 12, 13 and 14.

| Set | Centre or area | Zoom 14 | Zoom 13 | Zoom 12 | Zoom 11 | Zoom 10 | Tiles |
| --- | --- | --- | --- | --- | --- | --- | --- |
| T-ELE | elevation points of B.5 | – | – | 2136–2140 / 1445–1448 (20) | – | – | 20, about 2.9 MiB |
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

Unions (the smaller ones say what a run of fewer cases needs):

- the sets of B.7's cases (T-INT, T-LAU, T-VIG, T-INT-O, T-LAU-O): 397 tiles, about 53 MiB;
- the Bernese Oberland sets (five points and two overlays): 350 tiles, about 47 MiB;
- all sets: 1057 tiles, about 130 MiB.

## 2 Plausibility horizons (B.9)

Reference-computation horizons in degrees, every 10° of azimuth, for observers at the centres of the point sets named in the table. The computation used Mapterhorn zoom 13, 0.5° steps, an eye 1.7 m above the ground, k = 0.13, and rays to 40 km. Ground heights: Interlaken 568.1 m, Lauterbrunnen 785.6 m, Grindelwald 1048.6 m, Mürren 1634.1 m, Kleine Scheidegg 2061.3 m. B.9 gives the pass rule.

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

The pinned copies were fetched on 2026-12-08 (`ATTRIBUTION.md`). Appendix B's reference computations ran on tiles fetched in September 2026, apart from REF-60 to REF-62, which ran on the reference data of 2026-12-08 that `reference-tiles.csv` lists. The zoom-12 values of B.5 and the pixels of REF-42 are the same on both.
