// What a case states in place of the elevation tiles (QA-4), and what a case reads of an overlay's
// cells. The app itself makes none of these; the calculations take them where they take a
// `TerrainReader` or give an `OverlayGrid`, so that a case runs the app's own code.

/// Terrain that is given as a function of the position, not as tiles: "the runner passes it to the
/// app's own code in place of the ground heights that the tiles would give" (QA-4). Code that
/// samples a `TerrainReader` that is also a `StatedTerrain` takes every ground height from
/// `groundHeight` and asks for no tile, neither by `heights` nor by `want`.
public protocol StatedTerrain: TerrainReader {
  /// The ground height at a position, the same at every DEM zoom; nil where it is missing, as in an
  /// unavailable tile (TERR-2, TERR-5).
  func groundHeight(_ p: LatLon, demZoom: Int) -> Double?
}

/// Tiles of another size than 512 × 512 px (case kind `elevation`, `tile_size_px`): the global
/// pixel coordinates of TERR-1 then have N = `tileSize` · 2^n.
public protocol SizedTiles: TerrainReader {
  var tileSize: Int { get }
}

/// The cells of an overlay as a case checks them (OVL-3): `OverlayGrid` conforms to it.
public protocol CellLattice: Sendable {
  var columns: Int { get }
  var rows: Int { get }
  /// The side of a cell and the map zoom at which it is that large.
  var cellPt: Double { get }
  var mapZoom: Double { get }
  /// The cell's top left corner in the world pt of `worldPt(_:mapZoom:)` at `mapZoom`.
  func cornerPt(column: Int, row: Int) -> (x: Double, y: Double)
  /// The one point in the cell at which its state is decided.
  func samplePoint(column: Int, row: Int) -> LatLon
}
