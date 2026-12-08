## Context

SHADE fixes what the overlay shows; Appendix C.3 gives the sweep. The web has workers and a
MapLibre map, and no GPU compute is assumed.

## Decisions

- **Grid:** a gnomonic projection centred on the area, rotated with the sun, so every grid line
  is a great circle. Cells are at most c pt; the map centre is the sample point of the centre
  cell. Alternative (a north-up grid with per-cell rays) was rejected: it repeats terrain reads.
- **Sweep:** one convex hull per line with exact curvature and the data zooms of SHADE-3. From
  6 km on, neighbouring lines share far samples in bundles fixed by line index, so any split
  over workers gives the same cells.
- **Workers:** the selected time uses all cores; the background day at most half of the logical
  processors and at least one, nearest step first, later first on ties.
- **Kept days:** least recently used out within 160 MiB, never fewer than 4, never the shown day.
- **Reuse after pans (SHADE-14):** the uncovered part is cut into at most 4 rectangles; results
  from a lower zoom or with unknown cells while online are not reused.
- **Drawing:** a canvas source above the `otm` layer, nearest sampling, no fade.

## Risks / Trade-offs

- Night steps are cache-bound; on a 2-core CI machine the 20 ms of PERF-7 is tight.
- The overlay uses z_v within the area plus 1.5 km, the point tracer zoom 12 beyond 1.5 km
  (HOR-4); next to missing zoom-12 tiles the two can disagree (recorded as a gap).
- Each worker keeps up to 96 decoded tiles (about 1 MiB each).
