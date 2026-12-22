// The cells of `Sun & shade` (OVL-3, OVL-4). Stub: package 20 writes the bodies.

/// The square cells that cover a map view. Their lattice is fixed to the world, so that two views
/// of the same zoom and cell share their cells.
public struct OverlayGrid: Hashable, Sendable {
  public let mapZoom: Double
  /// The side of a cell, in pt of the map.
  public let cellPt: Double
  /// The index of the first column and row, counted in cells from the world's north-west corner.
  public let firstColumn, firstRow: Int
  public let columns, rows: Int

  public init(centre: LatLon, mapZoom: Double, widthPt: Double, heightPt: Double, cellPt: Double) {
    self.mapZoom = mapZoom
    self.cellPt = cellPt
    firstColumn = 0
    firstRow = 0
    columns = 0
    rows = 0
  }
}

/// The states of a grid's cells for one position of the sun.
public struct OverlayCells: Sendable {
  public let grid: OverlayGrid
  /// The `SunState` of each cell, row by row from the north-west.
  public let states: [UInt8]

  public init(grid: OverlayGrid, states: [UInt8]) {
    self.grid = grid
    self.states = states
  }
}

/// The cells of a grid; those that `reuse` has are taken from it. nil: cancelled.
public func computeOverlay(
  _ grid: OverlayGrid, sun: SunPosition, _ reader: any TerrainReader, reuse: OverlayCells?, cancel: CancelFlag
) -> OverlayCells? { nil }

/// The elevation tiles that `computeOverlay` reads.
public func overlayTiles(_ grid: OverlayGrid, sun: SunPosition) -> [TileKey] { [] }
