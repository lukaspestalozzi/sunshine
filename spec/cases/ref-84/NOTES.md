# ref-84

The slopes in the zoom-12 tile 12/2137/1447 at Lauterbrunnen, on the pinned tile of T-SLO. The tile reaches from the valley at Lauterbrunnen over the cliffs above it to the west, and south to
Mürren.

**Expected values.** Whether the ground is 30° steep or steeper, at 128 × 128 points about 52 m
apart. Oracle: external, swisstopo's map "Slope classes over 30°" (layer
`ch.swisstopo.hangneigung-ueber_30`), fetched once on 2027-01-01 from `wmts.geo.admin.ch` at tile zoom
15: a point counts as steep where the picture is not transparent. Inside Switzerland, Mapterhorn is
derived from swisstopo's heights, too, so the case measures the calculation and its resolution, not
the heights.

**Tolerance.** At most 7 % of the points differ (TERR-6: 93 % agree). swisstopo measures the slope over
another distance, so points near 30° can fall on either side. A calculation on its own, in Python,
agrees at 95.7 %. It finds 48.0 % of the points steep, swisstopo 48.7 %.

**Catches.** In brackets, the share of the points that still agrees.

- Pixels taken as large as at the equator (69 %).
- The difference over two pixels taken as one over one pixel (68 %), or the other way round (58 %).
- Rows and columns of the tile swapped (49 %), or the heights read two pixels beside the point (85 %).

It doesn't catch a wrong direction of the slope, because the map has none. The app's own tests do.
