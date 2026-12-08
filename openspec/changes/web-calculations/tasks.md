## 1. Core

- [ ] 1.1 `geo.ts`, `format.ts`, `time.ts` with unit tests (DOM-1–DOM-19, DOM-31–DOM-33). Check: `npm run test:unit` passes; cases `ref-22-*`, `ref-57`, `ref-80`, `ref-52` pass.
- [ ] 1.2 `sun.ts` (DOM-20–DOM-23, SUN-1, SUN-4, SUN-5). Check: cases `ref-1` to `ref-20` pass; unit timing ≤ 5 ms per recomputation (PERF-3).
- [ ] 1.3 `coords.ts` (MAP-10, DOM-1, SRCH-22–SRCH-25). Check: cases `ref-72` to `ref-79` pass.
- [ ] 1.4 `terrain.ts` (DOM-8, ELEV-2, ELEV-5, ELEV-6). Check: cases `ref-25` to `ref-27-*`, `ref-42-*` pass.
- [ ] 1.5 `horizon.ts` (HOR-1–HOR-8, DOM-24, DOM-25). Check: cases `ref-43` to `ref-49`, `ref-51-horizon`, `ref-56` pass.
- [ ] 1.6 `sunshine.ts` (PSUN-2–PSUN-7, DOM-26). Check: cases `ref-21`, `ref-50-point`, `ref-51-point` pass.

## 2. Tiles and horizon in the browser

- [ ] 2.1 Request limiter, WebP decoding and the tile service (ELEV-1–ELEV-4, NET-4–NET-11, WEB-7, WEB-22). Check: cases `ref-28` to `ref-41` pass; unit tests of the limiter with fake timers.
- [ ] 2.2 Horizon worker and sun periods on real terrain (HOR-10, PSUN-8). Check: cases `ref-58-point`, `ref-59-point`, `ref-60` to `ref-63`, `ref-67` to `ref-71`, `ref-81`, `ref-82` pass; B.9 smoke values recorded.
