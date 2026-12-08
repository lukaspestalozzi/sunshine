// The debug records (DEBUG-1 to DEBUG-7, WEB-20): the latest value of each kind of computation
// since launch, recorded whether or not the debug box is shown, and the lines of the box.

export type TileSourceCounts = { kept: number; memory: number; disk: number; network: number; unavailable: number };

export interface DebugValues {
  horizon: { totalMs: number; tilesMs: number } | null;
  sunPeriodsMs: number | null;
  grid: { gridMs: number; imageMs: number } | null;
  day: { steps: number; night: number; ms: number } | null;
  gridTiles: TileSourceCounts | null;
  horizonTiles: TileSourceCounts | null;
  memory: { held: number; max: number } | null;
  dayState: { computed: number; steps: number; cell: number; step: number } | null;
  area: { w: number; h: number; zoom: number } | null;
  reusedPercent: number | null;
  shown: 'own day' | 'earlier day' | 'previous overlay' | null;
  /** Shown is `–` while no overlay is shown; distinguishes "never recorded" from "none now". */
  cache: { days: number; mib: number; maxMib: number } | null;
  agreement: { state: 'checking' } | { state: 'done'; agree: number; checked: number } | null;
}

/** A duration as DEBUG-3 writes it. */
export function duration(ms: number): string {
  if (ms < 10_000) return `${Math.floor(ms)} ms`;
  return `${(Math.floor(ms / 100 + 0.5) / 10).toFixed(1)} s`;
}

const half = (x: number) => Math.floor(x + 0.5);

export class DebugRecords {
  readonly values: DebugValues = {
    horizon: null,
    sunPeriodsMs: null,
    grid: null,
    day: null,
    gridTiles: null,
    horizonTiles: null,
    memory: null,
    dayState: null,
    area: null,
    reusedPercent: null,
    shown: null,
    cache: null,
    agreement: null,
  };
  private listeners = new Set<() => void>();

  set<K extends keyof DebugValues>(key: K, value: DebugValues[K]): void {
    this.values[key] = value;
    for (const l of this.listeners) l();
  }

  onChange(l: () => void): () => void {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  }

  timingsLines(): string[] {
    const v = this.values;
    return [
      v.horizon ? `Horizon ${duration(v.horizon.totalMs)} (tiles ${duration(v.horizon.tilesMs)})` : 'Horizon –',
      v.sunPeriodsMs !== null ? `Sun periods ${duration(v.sunPeriodsMs)}` : 'Sun periods –',
      v.grid ? `Grid ${duration(v.grid.gridMs)}, image ${duration(v.grid.imageMs)}` : 'Grid –',
      v.day ? `Day ${v.day.steps} steps (${v.day.night} night) ${duration(v.day.ms)}` : 'Day –',
    ];
  }

  tilesLines(): string[] {
    const v = this.values;
    const sum = (c: TileSourceCounts) => c.kept + c.memory + c.disk + c.network + c.unavailable;
    return [
      v.gridTiles
        ? `Grid tiles ${sum(v.gridTiles)}: ${v.gridTiles.kept} kept, ${v.gridTiles.memory} memory, ${v.gridTiles.disk} disk, ${v.gridTiles.network} network, ${v.gridTiles.unavailable} unavailable`
        : 'Grid tiles –',
      v.horizonTiles
        ? `Horizon tiles ${sum(v.horizonTiles)}: ${v.horizonTiles.memory + v.horizonTiles.kept} memory, ${v.horizonTiles.disk} disk, ${v.horizonTiles.network} network, ${v.horizonTiles.unavailable} unavailable`
        : 'Horizon tiles –',
      v.memory ? `Memory ${v.memory.held} of ${v.memory.max} tiles` : 'Memory –',
    ];
  }

  dayStateLines(): string[] {
    const v = this.values;
    return [
      v.dayState ? `Day ${v.dayState.computed}/${v.dayState.steps} steps, ${v.dayState.cell} pt / ${v.dayState.step} min` : 'Day –',
      v.area ? `Area ${half(v.area.w)}×${half(v.area.h)} pt, zoom ${(Math.floor(v.area.zoom * 10 + 0.5) / 10).toFixed(1)}` : 'Area –',
      v.reusedPercent !== null ? `Reused ${half(v.reusedPercent)} %` : 'Reused –',
      v.shown ? `Shown ${v.shown}` : 'Shown –',
      v.cache ? `Cache ${v.cache.days} days, ${half(v.cache.mib)} of ${half(v.cache.maxMib)} MiB` : 'Cache –',
    ];
  }

  agreementLines(): string[] {
    const a = this.values.agreement;
    if (!a) return ['Agreement –'];
    if (a.state === 'checking') return ['Agreement …'];
    const p = a.checked === 0 ? 0 : Math.floor((a.agree * 100) / a.checked);
    return [`Agreement ${a.agree} of ${a.checked} cells (${p} %)`];
  }
}

/** Counts tile reads by source (DEBUG-5). */
export function countReads(reads: { source: string }[]): TileSourceCounts {
  const c: TileSourceCounts = { kept: 0, memory: 0, disk: 0, network: 0, unavailable: 0 };
  for (const r of reads) {
    if (r.source in c) c[r.source as keyof TileSourceCounts]++;
  }
  return c;
}

/** Every elevation tile read by a computation since launch, from any source (tests: SEAMS.md). */
export const elevationReadLog: { key: string; source: string }[] = [];
