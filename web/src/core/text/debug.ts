/**
 * The lines of the debug box (DEBUG-2 to DEBUG-7), from the latest values of each kind. A value
 * not known yet (null) shows the line's label, then a space and `–` (DEBUG-3).
 *
 * Formats (the agent's within DEBUG-3, DEBUG-5 and WEB-20):
 * - durations: below 10 ms in ms with one decimal, below 1 s in whole ms (rounded down), from 1 s
 *   in s with one decimal (half up), e.g. `0.4 ms`, `231 ms`, `1.5 s`, `42.0 s`;
 * - tile lines: `<label> <total> (<n> network, <m> memory, <u> unavailable)` (the test seam's
 *   DEBUG_TILE_LINE_FORMAT; the website has no storage of its own, STORE-6);
 * - memory in whole MiB, half up (STORE-3); the day cache as `<n> days, <m> MiB`.
 */
import { formatFixed, roundRatio } from './numbers';

export interface TileCounts {
  readonly total: number;
  readonly network: number;
  readonly memory: number;
  readonly unavailable: number;
}

/** DEBUG-7's line: no check (or one abandoned), a check running, or its result. */
export type AgreementState =
  | { readonly kind: 'none' }
  | { readonly kind: 'checking' }
  | { readonly kind: 'done'; readonly agree: number; readonly compared: number };

/** The latest value of each line; null until the first computation of its kind since launch. */
export interface DebugValues {
  /** DEBUG-4. */
  readonly horizon: { readonly totalMs: number; readonly tilesMs: number } | null;
  readonly sunPeriods: { readonly ms: number } | null;
  readonly grid: { readonly gridMs: number; readonly imageMs: number } | null;
  readonly dayTiming: { readonly steps: number; readonly nightSteps: number; readonly ms: number } | null;
  /** DEBUG-5. */
  readonly gridTiles: TileCounts | null;
  readonly horizonTiles: TileCounts | null;
  /** The bytes of the elevation tiles kept in memory now. */
  readonly tileMemoryBytes: number | null;
  /** DEBUG-6. */
  readonly day: {
    readonly ready: number;
    readonly steps: number;
    readonly cellPt: number;
    readonly stepMin: number;
  } | null;
  readonly area: { readonly widthPt: number; readonly heightPt: number; readonly zoom: number } | null;
  /** Share of the day's area covered by reused cells, 0–1. */
  readonly reused: number | null;
  readonly cache: { readonly days: number; readonly bytes: number | null } | null;
  /** DEBUG-7. */
  readonly agreement: AgreementState;
}

/** DEBUG-2: the groups the four switches show. */
export interface DebugGroups {
  readonly timings: boolean;
  readonly tiles: boolean;
  readonly dayState: boolean;
  readonly agreement: boolean;
}

export const DASH = '–';
const MIB = 1_048_576;

/** DEBUG-3: a duration readable at a glance. */
export function durationText(ms: number): string {
  const safe = Number.isFinite(ms) && ms > 0 ? ms : 0;
  if (safe < 10) return `${formatFixed(safe, 1, 'down')} ms`;
  if (safe < 1000) return `${roundRatio(safe, 1n, 1n, 'down').toString()} ms`;
  return `${formatFixed(safe / 1000, 1, 'half up')} s`;
}

/** STORE-3: whole MiB, half up. */
export function mibText(bytes: number): string {
  return `${roundRatio(Math.max(0, bytes), 1n, BigInt(MIB), 'half up').toString()} MiB`;
}

function line(label: string, value: string | null): string {
  return value === null ? `${label} ${DASH}` : `${label} ${value}`;
}

export function tileCountsText(c: TileCounts): string {
  return `${c.total} (${c.network} network, ${c.memory} memory, ${c.unavailable} unavailable)`;
}

const halfUp = (x: number, decimals: number): string => formatFixed(x, decimals, 'half up');

/** DEBUG-4. */
export function timingLines(v: DebugValues): string[] {
  return [
    line('Horizon', v.horizon && `${durationText(v.horizon.totalMs)} (tiles ${durationText(v.horizon.tilesMs)})`),
    line('Sun periods', v.sunPeriods && durationText(v.sunPeriods.ms)),
    line('Grid', v.grid && `${durationText(v.grid.gridMs)}, image ${durationText(v.grid.imageMs)}`),
    line(
      'Day',
      v.dayTiming && `${v.dayTiming.steps} steps (${v.dayTiming.nightSteps} night) ${durationText(v.dayTiming.ms)}`,
    ),
  ];
}

/** DEBUG-5. */
export function tileLines(v: DebugValues): string[] {
  return [
    line('Grid tiles', v.gridTiles && tileCountsText(v.gridTiles)),
    line('Horizon tiles', v.horizonTiles && tileCountsText(v.horizonTiles)),
    line('Memory', v.tileMemoryBytes === null ? null : mibText(v.tileMemoryBytes)),
  ];
}

/** DEBUG-6. */
export function dayStateLines(v: DebugValues): string[] {
  const cache = v.cache;
  const cacheText =
    cache === null
      ? null
      : `${cache.days} ${cache.days === 1 ? 'day' : 'days'}${cache.bytes === null ? '' : `, ${mibText(cache.bytes)}`}`;
  return [
    line('Day', v.day && `${v.day.ready}/${v.day.steps} steps, ${v.day.cellPt} pt / ${v.day.stepMin} min`),
    line(
      'Area',
      v.area && `${halfUp(v.area.widthPt, 0)}×${halfUp(v.area.heightPt, 0)} pt, zoom ${halfUp(v.area.zoom, 1)}`,
    ),
    line('Reused', v.reused === null ? null : `${halfUp(v.reused * 100, 0)} %`),
    line('Cache', cacheText),
  ];
}

/** DEBUG-7: `<p>` = a × 100 / n rounded down, 0 when n = 0. */
export function agreementLine(state: AgreementState): string {
  switch (state.kind) {
    case 'none':
      return line('Agreement', null);
    case 'checking':
      return 'Agreement …';
    case 'done': {
      const percent = state.compared === 0 ? 0 : Math.floor((state.agree * 100) / state.compared);
      return `Agreement ${state.agree} of ${state.compared} cells (${percent} %)`;
    }
  }
}

/** DEBUG-2: the lines of the groups switched on, in their order; empty when every switch is off. */
export function debugLines(groups: DebugGroups, v: DebugValues): string[] {
  return [
    ...(groups.timings ? timingLines(v) : []),
    ...(groups.tiles ? tileLines(v) : []),
    ...(groups.dayState ? dayStateLines(v) : []),
    ...(groups.agreement ? [agreementLine(v.agreement)] : []),
  ];
}
