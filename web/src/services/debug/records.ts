/**
 * The latest value of each debug line (DEBUG-3), recorded where the value arises, whether or not
 * the debug box is shown, and kept only while the app runs. One typed collection (C.6): each part
 * of the app sets its own signals once per computation; the debug box reads them all.
 *
 * Who records what:
 * - `horizon`, `horizonTiles`: the crosshair's horizon profile (HOR-10), not the agreement check's;
 * - `sunPeriods`: the day's sun periods from a horizon profile (PSUN-6);
 * - `grid`, `gridTiles`: the `Sun & shade` overlay of the selected time; `dayTiming` and `day`,
 *   `area`, `reused`, `cache`: the `Sun & shade` day manager (SHADE-11 to SHADE-14);
 * - `tileMemoryBytes`: the elevation tiles kept in memory (the held tile bytes);
 * - `agreement`: the agreement check (DEBUG-7), `none` again when a check is abandoned.
 */
import { signal } from '@preact/signals';
import type { Signal } from '@preact/signals';
import type { AgreementState, DebugValues, TileCounts } from '../../core/text/debug';

export type { AgreementState, DebugValues, TileCounts } from '../../core/text/debug';

export type DebugRecords = { readonly [K in keyof DebugValues]: Signal<DebugValues[K]> };

export function createDebugRecords(): DebugRecords {
  return {
    horizon: signal<DebugValues['horizon']>(null),
    sunPeriods: signal<DebugValues['sunPeriods']>(null),
    grid: signal<DebugValues['grid']>(null),
    dayTiming: signal<DebugValues['dayTiming']>(null),
    gridTiles: signal<TileCounts | null>(null),
    horizonTiles: signal<TileCounts | null>(null),
    tileMemoryBytes: signal<number | null>(null),
    day: signal<DebugValues['day']>(null),
    area: signal<DebugValues['area']>(null),
    reused: signal<number | null>(null),
    cache: signal<DebugValues['cache']>(null),
    agreement: signal<AgreementState>({ kind: 'none' }),
  };
}

/** The values now, read inside a computation so that it follows every change. */
export function readDebugValues(records: DebugRecords): DebugValues {
  return {
    horizon: records.horizon.value,
    sunPeriods: records.sunPeriods.value,
    grid: records.grid.value,
    dayTiming: records.dayTiming.value,
    gridTiles: records.gridTiles.value,
    horizonTiles: records.horizonTiles.value,
    tileMemoryBytes: records.tileMemoryBytes.value,
    day: records.day.value,
    area: records.area.value,
    reused: records.reused.value,
    cache: records.cache.value,
    agreement: records.agreement.value,
  };
}
