// OVL-3, OVL-4. Stubs: package 20 writes the bodies.

public struct OverlayGrid: Hashable, Sendable {
  public init(centre: LatLon, mapZoom: Double, widthPt: Double, heightPt: Double, cellPt: Double) {}
}

public struct OverlayCells: Sendable {
  public let grid: OverlayGrid
  public let states: [UInt8]

  public init(grid: OverlayGrid, states: [UInt8]) {
    self.grid = grid
    self.states = states
  }
}

public func computeOverlay(
  _ grid: OverlayGrid, sun: SunPosition, _ reader: any TerrainReader, reuse: OverlayCells?, cancel: CancelFlag
) -> OverlayCells? { nil }
