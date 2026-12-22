// The agreement check of the debug box: cells of the shown overlay, chosen by chance, against LIGHT-1
// at their point (CFG-4, OVL-4). It is background work, once for each overlay that is shown: selected
// work goes before it, and a newer overlay replaces a check that still runs.
import SunshineCore
import SunshineData
import SunshinePlatform

@MainActor public final class Agreement: Service {
  /// The latest share of cells that agree, 0 to 1; nil: none yet.
  public private(set) var share: Double?
  /// Of how many cells.
  public private(set) var cells = 0

  /// How many cells a check compares (overview A20), and with how few it still says something (CFG-4).
  nonisolated static let sampled = 64
  nonisolated static let least = 50

  private let platform: Platform
  private let compute: Compute
  private let elevation: ElevationStore
  private let overlay: OverlayEngine
  private let changes = Observers<Void>()
  /// The number of the overlay that was checked last, or is being checked.
  private var version: Int?
  /// The area of the check before.
  private var area: OverlayArea?

  public init(platform: Platform, compute: Compute, elevation: ElevationStore, overlay: OverlayEngine) {
    self.platform = platform
    self.compute = compute
    self.elevation = elevation
    self.overlay = overlay
    overlay.observe { [weak self] in self?.follow() }
  }

  /// The debug switch `Agreement check`.
  public var isOn = false {
    didSet { if isOn != oldValue { follow() } }
  }

  public func observe(_ f: @escaping @MainActor () -> Void) { changes.add { f() } }

  public func shutDown() {
    compute.drop(.agreement)
    changes.removeAll()
  }

  private func follow() {
    guard isOn, let image = overlay.shown else {
      if version != nil { stop() }
      return
    }
    if image.version != version { check(image) }
  }

  /// Ends a running check; the overlay counts as not checked.
  private func stop() {
    version = nil
    compute.drop(.agreement)
    elevation.needEnded(.agreement)
  }

  /// Compares cells of an overlay with the state at their own points, by the horizon towards the
  /// overlay's sun.
  func check(_ image: OverlayImage) {
    stop()
    version = image.version
    // Each step of a day is checked anew, but only another area asks again for a tile that failed: also
    // the overlay, which met the same failure, would ask for it (NETW-8).
    if overlay.dayStats.area != area {
      area = overlay.dayStats.area
      elevation.needChanged(.agreement)
    }
    let reader = elevation.reader(for: .agreement)
    let sun = Self.sun(of: image)
    let seed = UInt64(bitPattern: image.at.ms) &+ UInt64(bitPattern: Int64(image.version))
    // One job and not one for each thread: a part that waits for a tile keeps the place of the
    // background lane, and the parts behind it would count as busy until the answer is there.
    _ = compute.run(
      "agreement check", for: .agreement, .background,
      { cancel in
        let chosen = Self.chosen(Self.sampled, of: image.cells, seed: seed)
        return Self.compare(chosen, of: image.cells, sun, reader, cancel)
      },
      then: { [weak self] in self?.found($0) })
  }

  private func found(_ compared: Compared) {
    elevation.needEnded(.agreement)
    // An overlay with so few known cells says nothing about them all.
    guard compared.cells >= Self.least else { return }
    share = Double(compared.agreeing) / Double(compared.cells)
    cells = compared.cells
    changes.tell()
  }

  // MARK: On the compute threads

  struct Compared: Sendable, Equatable {
    var cells = 0
    var agreeing = 0
  }

  /// The sun of all the overlay's cells: that at the centre of its view (OVL-3).
  nonisolated static func sun(of image: OverlayImage) -> SunPosition {
    let grid = image.cells.grid
    let corner = grid.cornerPt(column: 0, row: 0)
    let centre = latLon(
      worldPtX: corner.x + Double(grid.columns) * grid.cellPt / 2, y: corner.y + Double(grid.rows) * grid.cellPt / 2,
      mapZoom: grid.mapZoom)
    return sunPosition(at: image.at, clampToMap(centre))
  }

  /// So many of the cells that are not unknown, each at most once: the same ones for the same seed.
  nonisolated static func chosen(_ count: Int, of cells: OverlayCells, seed: UInt64) -> [Int] {
    var known = cells.states.indices.filter { cells.states[$0] != SunState.unknown.rawValue }
    var chance = Chance(state: seed)
    let count = min(count, known.count)
    for i in 0..<count { known.swapAt(i, i + chance.next(below: known.count - i)) }
    return Array(known.prefix(count))
  }

  /// A cell at a point whose own state is unknown is not compared.
  nonisolated static func compare(
    _ chosen: [Int], of cells: OverlayCells, _ sun: SunPosition, _ reader: any TerrainReader, _ cancel: CancelFlag
  ) -> Compared {
    var compared = Compared()
    for i in chosen where !cancel.isCancelled {
      let p = cells.grid.samplePoint(column: i % cells.grid.columns, row: i / cells.grid.columns)
      // At night every point is in shade, whatever its horizon (SKY-4).
      var state = sunState(sun: sun, horizon: nil)
      if state == .unknown {
        let horizon = traceHorizon(at: p, reader, towards: sun.azimuth...sun.azimuth, cancel: cancel)
        state = sunState(sun: sun, horizon: horizon)
      }
      guard state != .unknown else { continue }
      compared.cells += 1
      if state.rawValue == cells.states[i] { compared.agreeing += 1 }
    }
    return compared
  }
}

/// Numbers by chance from a seed (SplitMix64): the app itself does nothing at random, so a check that
/// is run again compares the same cells.
private struct Chance {
  var state: UInt64

  mutating func next(below count: Int) -> Int {
    state &+= 0x9E37_79B9_7F4A_7C15
    var z = state
    z = (z ^ (z >> 30)) &* 0xBF58_476D_1CE4_E5B9
    z = (z ^ (z >> 27)) &* 0x94D0_49BB_1331_11EB
    return Int((z ^ (z >> 31)) % UInt64(count))
  }
}
