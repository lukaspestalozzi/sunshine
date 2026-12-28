import { type CellArea, positionOf, SHADE, SUN, TO_COME, UNKNOWN, worldPt } from './cells';
import { BANDS, CLOSER, DEGREES_PER_DIRECTION, DROP, EYE_ZOOM, heightBound, PEAK_SHARE, pixelMetres } from './horizon';
import { EARTH_RADIUS_M, MAX_LATITUDE, type Position } from './map';
import { BLOCK_PX, BLOCKS, type Relief, SMALL_BLOCK_PX, SMALL_BLOCKS } from './relief';
import { sunAt, upperEdge } from './sun';
import { type DemTile, type HeightsNow, TILE_PX, TileTerrain } from './terrain';

const RADIANS = Math.PI / 180;

/** The overlay is computed and drawn from this map zoom on (OVL-2). */
export const OVERLAY_MIN_ZOOM = 11;

/** Below this map zoom, the overlay reads the terrain near a cell one zoom coarser (TERR-4). */
const FINE_FROM_ZOOM = 12;
const nearZoomAt = (mapZoom: number) => (mapZoom < FINE_FROM_ZOOM ? EYE_ZOOM - 1 : EYE_ZOOM);

/** The sun of an overlay: one for all its cells (OVL-3). In degrees, the elevation is that of the upper edge (SKY-2). */
export interface OverlaySun {
  readonly azimuth: number;
  readonly edge: number;
}

/** The sun of an overlay at a time, with the instant at which it stands there. */
export interface TimedSun extends OverlaySun {
  readonly instant: number;
}

/** The overlay's instant lies within 2 min of the selected time (OVL-3). */
const MOST_MS = 115_000;
const FOUND_MS = 50;

/**
 * The sun for the overlay of an instant, seen from `origin`, and null at night (SKY-4). It stands in a direction of the
 * horizon (TERR-4), so that one ray decides a cell. The sun gets there within a few seconds, or else the nearest direction
 * is taken, which is nearer than SKY-1 asks for.
 */
export function overlaySun(instant: number, origin: Position): TimedSun | null {
  const now = sunAt(instant, origin);
  if (upperEdge(now.elevation) <= 0) return null;
  const azimuth = (Math.round(now.azimuth / DEGREES_PER_DIRECTION) * DEGREES_PER_DIRECTION) % 360;
  const passage = passageOf(azimuth, instant, origin);
  const edge = upperEdge(sunAt(passage, origin).elevation);
  return edge <= 0 ? null : { azimuth, edge, instant: passage };
}

/** An overlay may keep its sun after a move while it differs by no more than this from the one at the new centre. */
const SAME_SUN_DEGREES = 0.1;
/** SKY-1 allows this for the azimuth, also where the nearest direction stands for the sun's. */
const AZIMUTH_DEGREES = 0.2;

/** Whether the suns that were found for one place hold for another one near it. */
export function holdsAt(suns: Iterable<TimedSun | null>, origin: Position, place: Position): boolean {
  const apart = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);
  for (const sun of suns) {
    if (!sun) continue;
    const { azimuth, instant } = sun;
    const [there, here] = [sunAt(instant, origin), sunAt(instant, place)];
    if (Math.abs(there.elevation - here.elevation) > SAME_SUN_DEGREES) return false;
    if (apart(there.azimuth, here.azimuth) > SAME_SUN_DEGREES || apart(azimuth, here.azimuth) > AZIMUTH_DEGREES) return false;
  }
  return true;
}

/** When the sun passes an azimuth, near an instant. The instant itself where it doesn't, as at noon near the equator. */
export function passageOf(azimuth: number, instant: number, origin: Position): number {
  const past = (at: number) => ((sunAt(at, origin).azimuth - azimuth + 540) % 360) - 180;
  const before = past(instant);
  for (const end of [instant - MOST_MS, instant + MOST_MS]) {
    if (Math.sign(past(end)) === Math.sign(before)) continue;
    let [near, far] = [instant, end];
    while (Math.abs(far - near) > FOUND_MS) {
      const middle = (near + far) / 2;
      if (Math.sign(past(middle)) === Math.sign(before)) near = middle;
      else far = middle;
    }
    // With the sun nearly overhead, it can also jump past the opposite direction.
    if (Math.abs(past(near)) < DEGREES_PER_DIRECTION) return near;
  }
  return instant;
}

/** What is known of a tile. Asking for one that isn't here makes it wanted. */
export type ReliefOf = (tile: DemTile) => HeightsNow<Relief>;

/** A ray looks at the terrain once in every pixel. So many looks lie on one straight line in the pixels. */
const LOOKS = BLOCK_PX;
/** Cells this far apart show first which tiles are needed. An elevation tile covers 128 pt or more. */
const SAMPLE_PT = 16;

/**
 * Decides the cells of an area, each at its centre, by one ray towards the sun (LIGHT-1, TERR-4). The sun lights a cell
 * whose ray meets no terrain. What a cell needs is mostly known without looking at every pixel: the ray skips each block
 * whose highest point lies below it.
 */
export class CellSearch {
  /** The state of each cell, row by row. */
  readonly states: Uint8Array<ArrayBuffer>;
  private readonly area: CellArea;
  private readonly bound: number;
  private readonly levels: Level[];
  private readonly nearZoom: number;
  private readonly terrain: TileTerrain;
  private readonly rays: RowOfRays;
  private readonly stride: number;
  private isExplored = false;
  private rowsLeft: number[];

  /** `states` holds what is already known, and `TO_COME` for the cells to decide. */
  constructor(area: CellArea, sun: OverlaySun, reliefOf: ReliefOf, states: Uint8Array<ArrayBuffer>) {
    this.area = area;
    this.states = states;
    const corners = [[0, 0], [area.columns - 1, 0], [0, area.rows - 1], [area.columns - 1, area.rows - 1]] as const;
    this.bound = Math.max(...corners.map(([column, row]) => heightBound(positionOf(area, column, row))));
    this.nearZoom = nearZoomAt(area.zoom);
    this.rays = new RowOfRays(area, sun, this.nearZoom, this.bound);
    const known = new Map<number, HeightsNow<Relief>>();
    const tileOf: ReliefOf = (tile) => {
      const key = (tile.y * 2 ** tile.z + tile.x) * 32 + tile.z;
      const relief = known.get(key) ?? reliefOf(tile);
      if (relief !== 'to come') known.set(key, relief);
      return relief;
    };
    this.levels = this.rays.levelsFor(tileOf);
    this.terrain = new TileTerrain(tileOf);
    this.stride = Math.max(1, Math.round(SAMPLE_PT / area.cellPt));
    this.rowsLeft = Array.from({ length: area.rows }, (_, row) => row);
  }

  /** The tiles that most cells need, whatever stands there. */
  nearTiles(): DemTile[] {
    const tiles = new Map<string, DemTile>();
    for (const row of this.samples(this.area.rows)) {
      this.rays.goTo(row);
      for (const tile of this.rays.nearTiles()) tiles.set(`${tile.z}/${tile.x}/${tile.y}`, tile);
    }
    return [...tiles.values()].sort((a, b) => b.z - a.z);
  }

  /** Goes on until the time is up, or as far as the terrain has come. */
  advance(isTimeUp: () => boolean): 'done' | 'time is up' | 'waits' {
    if (!this.isExplored) {
      let isWaiting = false;
      for (const row of this.samples(this.area.rows)) {
        if (!this.decideRow(row, this.samples(this.area.columns))) isWaiting = true;
      }
      if (isWaiting) return 'waits';
      this.isExplored = true;
    }
    const all = Array.from({ length: this.area.columns }, (_, column) => column);
    const [rows, waiting] = [this.rowsLeft, [] as number[]];
    for (const [i, row] of rows.entries()) {
      if (!this.decideRow(row, all)) waiting.push(row);
      if (isTimeUp() && i < rows.length - 1) {
        this.rowsLeft = [...rows.slice(i + 1), ...waiting];
        return 'time is up';
      }
    }
    this.rowsLeft = waiting;
    return waiting.length > 0 ? 'waits' : 'done';
  }

  private *samples(count: number): Generator<number> {
    for (let at = 0; at < count - 1; at += this.stride) yield at;
    yield count - 1;
  }

  /** Whether all these cells of a row are decided now. */
  private decideRow(row: number, columns: Iterable<number>): boolean {
    const { states, area, rays } = this;
    const first = row * area.columns;
    let [isReady, isDecided] = [false, true];
    for (const column of columns) {
      if (states[first + column] !== TO_COME) continue;
      if (!isReady) rays.goTo(row);
      isReady = true;
      const state = this.decide(column);
      states[first + column] = state;
      if (state === TO_COME) isDecided = false;
    }
    return isDecided;
  }

  /** The state of a cell of the row that the rays stand in. */
  private decide(column: number): number {
    const { rays, levels, bound } = this;
    if (rays.isBeyondMap) return UNKNOWN;
    const { count, levelOf, looksOf, rises, peakMargins, startX, startY, stepX, stepY } = rays;
    const eye = this.heightAt(levels[0] as Level, (levels[0] as Level).xOf(column), rays.eyeY);
    if (eye === Infinity) return TO_COME;
    // Without the height of the cell itself there is no horizon (TERR-5).
    if (Number.isNaN(eye)) return UNKNOWN;
    let state = SUN;
    for (let line = 0; line < count; line++) {
      const from = line * LOOKS;
      const lowest = eye + (rises[from] as number);
      // Nothing from here on can reach the ray.
      if (lowest > bound) break;
      const level = levels[levelOf[line] as number] as Level;
      const x = level.xOf(column) + (startX[line] as number);
      const y = startY[line] as number;
      const perLookX = stepX[line] as number;
      const perLookY = stepY[line] as number;
      const left = perLookX < 0 ? x + (LOOKS - 1) * perLookX : x;
      const top = perLookY < 0 ? y + (LOOKS - 1) * perLookY : y;
      if (level.peakAt(left, top) < lowest) continue;
      const looks = looksOf[line] as number;
      if (level.isMissing(left, top, Math.abs(perLookX) * (LOOKS - 1), Math.abs(perLookY) * (LOOKS - 1))) {
        // The ray goes on past the gap, where terrain can still stand in its way.
        state = UNKNOWN;
        continue;
      }
      const nearly = peakMargins[line] as number;
      // By how much the terrain lies below the ray at the last two looks, as a negative number.
      let before = -Infinity;
      let last = -Infinity;
      for (let part = 0; part < looks; part += SMALL_BLOCK_PX) {
        const partX = x + part * perLookX;
        const partY = y + part * perLookY;
        const partLeft = perLookX < 0 ? partX + (SMALL_BLOCK_PX - 1) * perLookX : partX;
        const partTop = perLookY < 0 ? partY + (SMALL_BLOCK_PX - 1) * perLookY : partY;
        const relief = level.reliefAt(partLeft, partTop);
        if (relief === null) return TO_COME;
        const peak = relief.smallPeaks[smallBlockAt(partLeft, partTop)] as number;
        if (peak < eye + (rises[from + part] as number)) {
          if (last > nearly && last >= before) {
            const closer = this.lookCloser(level, x, y, line, part - 1, eye);
            if (closer !== SUN) return closer;
          }
          before = -Infinity;
          last = -Infinity;
          continue;
        }
        const end = Math.min(looks, part + SMALL_BLOCK_PX);
        for (let look = part; look < end; look++) {
          const lookX = x + look * perLookX;
          const lookY = y + look * perLookY;
          const height = peak === Infinity ? this.heightAt(level, lookX, lookY) : heightWithin(relief, lookX, lookY);
          const above = height - eye - (rises[from + look] as number);
          if (above >= 0) return above === Infinity ? TO_COME : SHADE;
          if (last > nearly && last >= before && last >= above) {
            const closer = this.lookCloser(level, x, y, line, look - 1, eye);
            if (closer !== SUN) return closer;
          }
          if (Number.isNaN(height) && eye + (rises[from + look] as number) <= bound) state = UNKNOWN;
          before = last;
          last = above;
        }
      }
      if (last > nearly && last >= before) {
        const closer = this.lookCloser(level, x, y, line, looks - 1, eye);
        if (closer !== SUN) return closer;
      }
    }
    return state;
  }

  /** Terrain can peak between two looks. Whether it reaches the ray shortly before or after a look that nearly did. */
  private lookCloser(level: Level, x: number, y: number, line: number, look: number, eye: number): number {
    const { rises, stepX, stepY } = this.rays;
    const from = line * LOOKS;
    const rise = (rises[from + 1] as number) - (rises[from] as number);
    const last = this.rays.looksOf[line] === LOOKS ? look + 1 : look;
    for (let part = Math.max(0, look - 1) * CLOSER + 1; part < last * CLOSER; part++) {
      const at = part / CLOSER;
      const height = this.heightAt(level, x + at * (stepX[line] as number), y + at * (stepY[line] as number));
      if (height === Infinity) return TO_COME;
      if (height >= eye + (rises[from + Math.floor(part / CLOSER)] as number) + ((part % CLOSER) / CLOSER) * rise) return SHADE;
    }
    return SUN;
  }

  /** `Infinity` while the tile has yet to come. */
  protected heightAt(level: Level, x: number, y: number): number {
    const isWithin = (x & (TILE_PX - 1)) < TILE_PX - 1 && (y & (TILE_PX - 1)) < TILE_PX - 1 && y >= 0;
    if (!isWithin) return this.terrain.heightAt(level.z, x, y);
    const relief = level.reliefAt(x, y);
    return relief ? heightWithin(relief, x, y) : Infinity;
  }
}

/** The height between four pixels that all lie in one tile (TERR-1). */
function heightWithin({ values, base, step }: Relief, x: number, y: number): number {
  const column = x | 0;
  const row = y | 0;
  const east = x - column;
  const pixel = (row & (TILE_PX - 1)) * TILE_PX + (column & (TILE_PX - 1));
  const upper = (values[pixel] as number) * (1 - east) + (values[pixel + 1] as number) * east;
  const lower = (values[pixel + TILE_PX] as number) * (1 - east) + (values[pixel + TILE_PX + 1] as number) * east;
  return base + step * (upper + (lower - upper) * (y - row));
}

const smallBlockAt = (x: number, y: number) =>
  ((y >> 3) & (SMALL_BLOCKS - 1)) * SMALL_BLOCKS + ((x >> 3) & (SMALL_BLOCKS - 1));

/** A line of looks in the pixels of one DEM zoom, with its distance from the cell in metres. */
interface Line {
  readonly level: number;
  readonly from: number;
  readonly looks: number;
  readonly step: number;
}

/**
 * The rays from the cells of one row. They are the same for the whole row, only moved sideways. The distances and how far a
 * ray rises over them are the same for all rows.
 */
class RowOfRays {
  readonly count: number;
  readonly levelOf: Uint8Array;
  readonly looksOf: Uint8Array;
  /** For each look, how high the ray stands above the cell, to what the terrain is compared (TERR-4). */
  readonly rises: Float64Array;
  /** For each line, how far below the ray, as a negative number, a look is that could have missed a peak beside it. */
  readonly peakMargins: Float64Array;
  /** Where each line begins, sideways from the cell, and how far a look goes, in the pixels of its zoom. */
  readonly startX: Float64Array;
  readonly startY: Float64Array;
  readonly stepX: Float64Array;
  readonly stepY: Float64Array;
  eyeY = 0;
  isBeyondMap = false;
  private readonly area: CellArea;
  private readonly lines: Line[] = [];
  private readonly zooms: readonly number[];
  private readonly sine: number;
  private readonly cosine: number;

  constructor(area: CellArea, { azimuth, edge }: OverlaySun, nearZoom: number, bound: number) {
    this.area = area;
    this.zooms = BANDS.map(({ z }) => (z === EYE_ZOOM ? nearZoom : z));
    this.sine = Math.sin(azimuth * RADIANS);
    this.cosine = Math.cos(azimuth * RADIANS);
    // Under a sun that stands nearly overhead no terrain shades anything, and its edge can lie beyond the zenith.
    const slope = Math.tan(Math.min(edge, 89.9) * RADIANS);
    const riseAt = (metres: number) => metres * slope + metres ** 2 * DROP;
    const farthest = Math.max(...[0, area.rows - 1].map((row) => Math.abs(positionOf(area, 0, row).lat)));
    // No terrain lies lower than this (TERR-1), so no ray goes farther than one from there.
    const mostRise = bound + 1000;
    lines: for (const [level, { from, to }] of BANDS.entries()) {
      for (let start = from; start <= to; ) {
        if (riseAt(start) > mostRise) break lines;
        // Pixels get smaller towards the poles. No two looks may lie more than one pixel apart.
        const z = this.zooms[level] as number;
        const end = start + LOOKS * pixelMetres(1, z);
        const beyond = Math.min(MAX_LATITUDE, farthest + end / EARTH_RADIUS_M / RADIANS);
        const step = pixelMetres(Math.cos(beyond * RADIANS), z);
        this.lines.push({ level, from: start, step, looks: Math.min(LOOKS, Math.floor((to - start) / step) + 1) });
        start += LOOKS * step;
      }
    }
    const count = this.lines.length;
    this.count = count;
    this.levelOf = Uint8Array.from(this.lines, ({ level }) => level);
    this.looksOf = Uint8Array.from(this.lines, ({ looks }) => looks);
    this.rises = Float64Array.from({ length: count * LOOKS }, (_, i) => {
      const { from, step } = this.lines[Math.floor(i / LOOKS)] as Line;
      return riseAt(from + (i % LOOKS) * step);
    });
    this.peakMargins = Float64Array.from(this.lines, ({ step }) => -PEAK_SHARE * step);
    [this.startX, this.startY, this.stepX, this.stepY] = [0, 0, 0, 0].map(() => new Float64Array(count)) as [
      Float64Array, Float64Array, Float64Array, Float64Array,
    ];
  }

  /** Follows the great circles (EARTH-3) from the cells of a row. */
  goTo(row: number): void {
    const { area, lines, sine, cosine } = this;
    const y = ((area.north + row + 0.5) * area.cellPt) / worldPt(area.zoom);
    this.isBeyondMap = y < 0 || y > 1;
    this.eyeY = y * TILE_PX * 2 ** (this.zooms[0] as number) - 0.5;
    const sinPhi = Math.tanh(Math.PI * (1 - 2 * y));
    const cosPhi = Math.sqrt(1 - sinPhi ** 2);
    const at = (metres: number, pixels: number): [x: number, y: number] => {
      const angle = metres / EARTH_RADIUS_M;
      const [sinAngle, cosAngle] = [Math.sin(angle), Math.cos(angle)];
      const sinLat = sinPhi * cosAngle + cosPhi * sinAngle * cosine;
      const east = Math.atan2(sine * sinAngle * cosPhi, cosAngle - sinPhi * sinLat);
      return [(east / (2 * Math.PI)) * pixels, ((1 - Math.atanh(sinLat) / Math.PI) / 2) * pixels - 0.5];
    };
    let end: [x: number, y: number] | null = null;
    for (const [i, { level, from, step }] of lines.entries()) {
      const pixels = TILE_PX * 2 ** (this.zooms[level] as number);
      const start: [x: number, y: number] = end && lines[i - 1]?.level === level ? end : at(from, pixels);
      end = at(from + LOOKS * step, pixels);
      [this.startX[i], this.startY[i]] = start;
      this.stepX[i] = (end[0] - start[0]) / LOOKS;
      this.stepY[i] = (end[1] - start[1]) / LOOKS;
    }
  }

  /** The tiles under the cells of the row and on the first 1.5 km of their way, and those up to 6 km where a ray stays low. */
  *nearTiles(): Generator<DemTile> {
    if (this.isBeyondMap) return;
    yield* this.tilesAlong(0, 0, this.eyeY);
    for (let line = 0; line < this.count; line++) {
      const level = this.levelOf[line] as number;
      if (level > 1 || (this.rises[line * LOOKS] as number) > PREPARED_RISE_M) return;
      yield* this.tilesAlong(level, this.startX[line] as number, this.startY[line] as number);
    }
  }

  /** The tiles that all cells of the row see at one place of their rays. */
  private *tilesAlong(level: number, x: number, y: number): Generator<DemTile> {
    const z = this.zooms[level] as number;
    const across = 2 ** z;
    const tileY = Math.floor(y / TILE_PX);
    if (tileY < 0 || tileY >= across) return;
    const [first, last] = [0, this.area.columns - 1].map((column) => Math.floor((this.columnAt(z, column) + x) / TILE_PX)) as [
      number, number,
    ];
    for (let tileX = first; tileX <= last; tileX++) yield { z, x: tileX % across, y: tileY };
  }

  /** The tiles that the rays of all rows can come to, at each zoom. */
  levelsFor(reliefOf: ReliefOf): Level[] {
    const { area, zooms } = this;
    const box = zooms.map(() => ({ left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity }));
    // From one row to the next, the ends of the rays move on one way. So the first and the last one reach farthest.
    for (const row of [0, area.rows - 1]) {
      this.goTo(row);
      for (let line = 0; line < this.count; line++) {
        const level = this.levelOf[line] as number;
        const reach = box[level] as (typeof box)[number];
        for (const look of [0, LOOKS]) {
          const x = (this.startX[line] as number) + look * (this.stepX[line] as number);
          const y = (this.startY[line] as number) + look * (this.stepY[line] as number);
          const z = zooms[level] as number;
          reach.left = Math.min(reach.left, x + this.columnAt(z, 0));
          reach.right = Math.max(reach.right, x + this.columnAt(z, area.columns - 1));
          reach.top = Math.min(reach.top, y);
          reach.bottom = Math.max(reach.bottom, y);
        }
      }
    }
    return zooms.map((z, i) => new Level(z, box[i] as (typeof box)[number], area, reliefOf));
  }

  private columnAt(z: number, column: number): number {
    return columnOffset(this.area, z) + column * columnWidth(this.area, z);
  }
}

/** Higher above its cell than this, a ray meets few mountains, and the tiles there wait until one needs them. */
const PREPARED_RISE_M = 3000;

/** How many pixels of a DEM zoom a cell is wide. */
const columnWidth = ({ cellPt, zoom }: CellArea, z: number) => (cellPt / worldPt(zoom)) * TILE_PX * 2 ** z;
/** The pixel at the centre of the first column, counted from one world farther west, so that it is never below 0. */
const columnOffset = (area: CellArea, z: number) => (area.west + 0.5) * columnWidth(area, z) - 0.5 + TILE_PX * 2 ** z;

/** The tiles of one DEM zoom that the rays of an area can come to, with the highest points of their blocks side by side. */
class Level {
  readonly z: number;
  private readonly first: number;
  private readonly width: number;
  private readonly tileWest: number;
  private readonly tileNorth: number;
  private readonly tilesAcross: number;
  private readonly tilesDown: number;
  private readonly blocksAcross: number;
  private readonly tiles: (Relief | null)[];
  private readonly missing: Uint8Array;
  /** The highest points of the blocks, `Infinity` where nothing is known. One more column and row lie beyond the last tiles. */
  private readonly peaks: Float32Array;
  /** The same for each block with its neighbours to the right and below, so that it holds for every line that begins in it. */
  private readonly widePeaks: Float32Array;
  private readonly reliefOf: ReliefOf;

  constructor(
    z: number,
    reach: { readonly left: number; readonly top: number; readonly right: number; readonly bottom: number },
    area: CellArea,
    reliefOf: ReliefOf,
  ) {
    this.z = z;
    this.reliefOf = reliefOf;
    this.first = columnOffset(area, z);
    this.width = columnWidth(area, z);
    const isUsed = reach.left <= reach.right;
    const tile = (pixel: number) => Math.floor(pixel / TILE_PX);
    this.tileWest = isUsed ? tile(reach.left - MARGIN_PX) : 0;
    this.tileNorth = isUsed ? tile(reach.top - MARGIN_PX) : 0;
    this.tilesAcross = isUsed ? tile(reach.right + MARGIN_PX) - this.tileWest + 1 : 0;
    this.tilesDown = isUsed ? tile(reach.bottom + MARGIN_PX) - this.tileNorth + 1 : 0;
    this.blocksAcross = this.tilesAcross * BLOCKS + 1;
    const blocks = this.blocksAcross * (this.tilesDown * BLOCKS + 1);
    this.tiles = new Array(this.tilesAcross * this.tilesDown).fill(null);
    this.missing = new Uint8Array(this.tiles.length);
    this.peaks = new Float32Array(blocks).fill(Infinity);
    this.widePeaks = new Float32Array(blocks).fill(Infinity);
  }

  /** The pixel at the centre of a column of cells. */
  xOf(column: number): number {
    return this.first + column * this.width;
  }

  /** How high the terrain reaches at most on a line of at most 32 pixels to the right and below. */
  peakAt(x: number, y: number): number {
    const row = (y >> 5) - this.tileNorth * BLOCKS;
    return this.widePeaks[row * this.blocksAcross + (x >> 5) - this.tileWest * BLOCKS] as number;
  }

  /** The tile at a pixel, and null while it has yet to come. */
  reliefAt(x: number, y: number): Relief | null {
    const column = (x >> 9) - this.tileWest;
    const row = (y >> 9) - this.tileNorth;
    return this.tiles[row * this.tilesAcross + column] ?? this.load(column, row);
  }

  /** Whether a box of pixels lies within one tile that is missing. */
  isMissing(x: number, y: number, width: number, height: number): boolean {
    const column = (x >> 9) - this.tileWest;
    const row = (y >> 9) - this.tileNorth;
    if (this.missing[row * this.tilesAcross + column] === 0) return false;
    return (x + width + 1) >> 9 === x >> 9 && (y + height + 1) >> 9 === y >> 9;
  }

  private load(column: number, row: number): Relief | null {
    const across = 2 ** this.z;
    const y = this.tileNorth + row;
    const relief =
      y < 0 || y >= across ? 'unavailable' : this.reliefOf({ z: this.z, x: (this.tileWest + column) % across, y });
    if (relief === 'to come') return null;
    const at = row * this.tilesAcross + column;
    if (relief === 'unavailable') {
      this.missing[at] = 1;
      this.tiles[at] = NOTHING;
      return NOTHING;
    }
    this.tiles[at] = relief;
    const { peaks, widePeaks, blocksAcross } = this;
    const first = row * BLOCKS * blocksAcross + column * BLOCKS;
    for (let block = 0; block < relief.peaks.length; block++) {
      peaks[first + Math.floor(block / BLOCKS) * blocksAcross + (block % BLOCKS)] = relief.peaks[block] as number;
    }
    for (let down = row > 0 ? -1 : 0; down < BLOCKS; down++) {
      for (let right = column > 0 ? -1 : 0; right < BLOCKS; right++) {
        const block = first + down * blocksAcross + right;
        widePeaks[block] = Math.max(
          peaks[block] as number,
          peaks[block + 1] as number,
          peaks[block + blocksAcross] as number,
          peaks[block + blocksAcross + 1] as number,
        );
      }
    }
    return relief;
  }
}

const MARGIN_PX = 40;

/** What stands for a tile that is missing. Nothing in it is known. */
const NOTHING: Relief = {
  values: new Uint16Array(0),
  base: Number.NaN,
  step: 1,
  peaks: new Float32Array(BLOCKS ** 2).fill(Infinity),
  smallPeaks: new Float32Array(SMALL_BLOCKS ** 2).fill(Infinity),
};
