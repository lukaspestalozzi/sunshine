import { type Camera, northing, type Offset, type Position } from './map';

const RADIANS = Math.PI / 180;

/** What the map view shows: its camera, its size and the place of the crosshair in it, in pt from the top left. */
export interface MapView extends Camera {
  readonly width: number;
  readonly height: number;
  readonly crosshair: Offset;
}

/**
 * Square cells that cover a map view (OVL-3). They lie on a grid that is fixed to the terrain at one map zoom, and count from
 * the 180° meridian and the northern limit of the map.
 */
export interface CellArea {
  readonly zoom: number;
  /** The side of a cell in pt. */
  readonly cellPt: number;
  /** Beyond the 180° meridian, the columns go on below 0 or past the last one. */
  readonly west: number;
  readonly north: number;
  readonly columns: number;
  readonly rows: number;
}

export const worldPt = (zoom: number) => 512 * 2 ** zoom;

/** Where a position lies on the map of a zoom, in pt from the 180° meridian and the northern limit. */
export const mapPoint = ({ lat, lon }: Position, zoom: number): Offset => ({
  x: ((lon + 180) / 360) * worldPt(zoom),
  y: ((1 - northing(lat) / Math.PI) / 2) * worldPt(zoom),
});

/** The cells of the whole view, the parts behind controls included. */
export function cellsOf(view: MapView, cellPt: number): CellArea {
  const { zoom, width, height, crosshair } = view;
  const at = mapPoint(view, zoom);
  const [left, top] = [at.x - crosshair.x, at.y - crosshair.y];
  const [west, north] = [Math.floor(left / cellPt), Math.floor(top / cellPt)];
  return {
    zoom,
    cellPt,
    west,
    north,
    columns: Math.ceil((left + width) / cellPt) - west,
    rows: Math.ceil((top + height) / cellPt) - north,
  };
}

/** The one point of a cell at which its state is decided: its centre. */
export function positionOf({ zoom, cellPt, west, north }: CellArea, column: number, row: number): Position {
  const [x, y] = [((west + column + 0.5) * cellPt) / worldPt(zoom), ((north + row + 0.5) * cellPt) / worldPt(zoom)];
  return { lat: Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) / RADIANS, lon: ((((x * 360) % 360) + 360) % 360) - 180 };
}

/** Whether two areas have the same grid, so that a cell of one can be a cell of the other. */
export const isSameGrid = (a: CellArea, b: CellArea) => a.zoom === b.zoom && a.cellPt === b.cellPt;

/** Whether an area has all cells of another one. */
export const covers = (area: CellArea, other: CellArea) =>
  isSameGrid(area, other) &&
  area.west <= other.west &&
  area.north <= other.north &&
  area.west + area.columns >= other.west + other.columns &&
  area.north + area.rows >= other.north + other.rows;

/** How many cells two areas share. */
export function sharedCells(a: CellArea, b: CellArea): number {
  if (!isSameGrid(a, b)) return 0;
  const columns = Math.min(a.west + a.columns, b.west + b.columns) - Math.max(a.west, b.west);
  const rows = Math.min(a.north + a.rows, b.north + b.rows) - Math.max(a.north, b.north);
  return Math.max(0, columns) * Math.max(0, rows);
}

/** Where an area lies in a view, in pt from the top left, with the side that its cells have there. */
export function placeOf({ zoom, cellPt, west, north, columns }: CellArea, view: MapView): Offset & { readonly cellPt: number } {
  const at = mapPoint(view, view.zoom);
  const world = worldPt(view.zoom);
  const side = cellPt * 2 ** (view.zoom - zoom);
  const x = west * side - at.x;
  // The map goes on beyond the 180° meridian: of all its repetitions, the nearest one.
  const turns = Math.round((x + (columns * side) / 2) / world);
  return { x: x - turns * world + view.crosshair.x, y: north * side - at.y + view.crosshair.y, cellPt: side };
}

/** The state of a cell (LIGHT-1), as two bits hold it. `TO_COME` is no state yet. */
export const SUN = 0;
export const SHADE = 1;
export const UNKNOWN = 2;
export const TO_COME = 3;

/** The bytes that a row of cells takes: four cells in one. */
export const rowBytes = (columns: number) => Math.ceil(columns / 4);

/** The states of an area's cells, four in a byte, row by row. */
export function packStates(states: Uint8Array, { columns, rows }: CellArea): Uint8Array<ArrayBuffer> {
  const bytes = rowBytes(columns);
  const packed = new Uint8Array(bytes * rows);
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const at = row * bytes + (column >> 2);
      packed[at] = (packed[at] as number) | ((states[row * columns + column] as number) << (2 * (column & 3)));
    }
  }
  return packed;
}

export const stateAt = (packed: Uint8Array, columns: number, column: number, row: number) =>
  ((packed[row * rowBytes(columns) + (column >> 2)] as number) >> (2 * (column & 3))) & 3;

/** One state for all cells of an area. */
export const uniformStates = (state: number, { columns, rows }: CellArea): Uint8Array<ArrayBuffer> =>
  new Uint8Array(rowBytes(columns) * rows).fill(state * 0b01010101);
