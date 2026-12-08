# Tasks

Each task writes the delta spec of one capability (`specs/<capability>/spec.md`) by the rules of
`proposal.md` and cites the requirement ids it delivers. The check of every task is
`openspec validate add-specs --strict --no-interactive`, which must exit 0, and every step text
of the capability's automated scenarios matches exactly one expression of `openspec/STEPS.md`.

## 1. Step vocabulary

- [x] 1.1 Write `openspec/STEPS.md`: the form, the simulated world and the steps that every rule of sections 1–8 and Appendix A needs (TEST-1, TEST-4, TEST-6); check: no two expressions match the same text, and `openspec validate add-specs --strict --no-interactive` exits 0

## 2. Section 1, section 2, Appendix A and privacy

- [x] 2.1 `product`: PROD-6; check: `openspec validate add-specs --strict --no-interactive` exits 0
- [x] 2.2 `domain`: DOM-1 to DOM-35, with the case scenarios of every case whose rules list a DOM id; check: `openspec validate add-specs --strict --no-interactive` exits 0
- [x] 2.3 `data-sources`: DATA-1, DATA-2, DATA-3 and the table of Appendix A; check: `openspec validate add-specs --strict --no-interactive` exits 0
- [x] 2.4 `privacy`: PRIV-1, PRIV-2, PRIV-3; check: `openspec validate add-specs --strict --no-interactive` exits 0

## 3. Section 3: features

- [ ] 3.1 `map`: MAP-1, MAP-4, MAP-5, MAP-6, MAP-8 to MAP-12, MAP-14; check: `openspec validate add-specs --strict --no-interactive` exits 0
- [ ] 3.2 `time-selection`: TIME-2 to TIME-17; check: `openspec validate add-specs --strict --no-interactive` exits 0
- [ ] 3.3 `sun-position`: SUN-1, SUN-4 to SUN-10, with the cases of SUN-4 and SUN-5; check: `openspec validate add-specs --strict --no-interactive` exits 0
- [ ] 3.4 `elevation`: ELEV-1 to ELEV-8, ELEV-11; check: `openspec validate add-specs --strict --no-interactive` exits 0
- [ ] 3.5 `terrain-horizon`: HOR-1 to HOR-10, HOR-12; check: `openspec validate add-specs --strict --no-interactive` exits 0
- [ ] 3.6 `point-sunshine`: PSUN-2, PSUN-3, PSUN-5 to PSUN-11; check: `openspec validate add-specs --strict --no-interactive` exits 0
- [ ] 3.7 `sun-shade-overlay`: SHADE-1 to SHADE-15; check: `openspec validate add-specs --strict --no-interactive` exits 0
- [ ] 3.8 `offline-regions`: OFF-1, OFF-4 to OFF-12, OFF-14 to OFF-25; check: `openspec validate add-specs --strict --no-interactive` exits 0
- [ ] 3.9 `my-location`: LOC-1 to LOC-15; check: `openspec validate add-specs --strict --no-interactive` exits 0
- [ ] 3.10 `place-search`: SRCH-1, SRCH-3 to SRCH-6, SRCH-8, SRCH-11 to SRCH-25, SRCH-27 to SRCH-29; check: `openspec validate add-specs --strict --no-interactive` exits 0
- [ ] 3.11 `settings`: SET-1 to SET-19; check: `openspec validate add-specs --strict --no-interactive` exits 0
- [ ] 3.12 `about`: ABOUT-1, ABOUT-2, ABOUT-4; check: `openspec validate add-specs --strict --no-interactive` exits 0
- [ ] 3.13 `debug-info`: DEBUG-1 to DEBUG-7; check: `openspec validate add-specs --strict --no-interactive` exits 0

## 4. Section 4: user interface

- [ ] 4.1 `user-interface`: UI-1 to UI-4, UI-6 to UI-54; check: `openspec validate add-specs --strict --no-interactive` exits 0

## 5. Section 5: non-functional requirements

- [ ] 5.1 `network`: NET-1 to NET-11; check: `openspec validate add-specs --strict --no-interactive` exits 0
- [ ] 5.2 `storage`: STORE-1 to STORE-7; check: `openspec validate add-specs --strict --no-interactive` exits 0
- [ ] 5.3 `performance`: PERF-1 to PERF-11, PERF-13, PERF-14, PERF-16 to PERF-20; check: `openspec validate add-specs --strict --no-interactive` exits 0

## 6. Sections 6 to 8: platforms

- [ ] 6.1 `android`: AND-1, AND-2, AND-4 to AND-10, AND-12 to AND-14; check: `openspec validate add-specs --strict --no-interactive` exits 0
- [ ] 6.2 `ios`: IOS-1, IOS-2, IOS-4 to IOS-9, IOS-11 to IOS-13; check: `openspec validate add-specs --strict --no-interactive` exits 0
- [ ] 6.3 `web`: WEB-1 to WEB-3, WEB-6 to WEB-11, WEB-13, WEB-14, WEB-16, WEB-19 to WEB-22; check: `openspec validate add-specs --strict --no-interactive` exits 0

## 7. The whole change

- [ ] 7.1 Every rule id of sections 1–8 and Appendix A has a requirement and every case folder of `spec/cases/` a case scenario; check: `openspec validate add-specs --strict --no-interactive` exits 0, and the rule check of TEST-2 passes once step 3 provides it
