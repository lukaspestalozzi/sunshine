// A `Sun & shade` day as the engine keeps it (OVL-7, OVL-8): the steps' cells, packed. A day in `Normal`
// at the reference view takes 6 MiB at most, with a byte for each cell it would take four times that.
import SunshineCore
import SunshineData

/// The cells of a part of a grid, four in a byte.
struct PackedCells: Sendable {
  let grid: OverlayGrid
  /// The state of every cell, where all have the same: at night and on many a step of a clear noon.
  let uniform: UInt8?
  private let bits: [UInt8]
  let hasUnknown: Bool

  init(_ cells: OverlayCells) {
    grid = cells.grid
    let states = cells.states
    let first = states.first ?? SunState.shade.rawValue
    if states.allSatisfy({ $0 == first }) {
      uniform = first
      bits = []
      hasUnknown = !states.isEmpty && first == SunState.unknown.rawValue
      return
    }
    uniform = nil
    hasUnknown = states.contains(SunState.unknown.rawValue)
    bits = states.withUnsafeBufferPointer { states in
      [UInt8](unsafeUninitializedCapacity: (states.count + 3) / 4) { out, count in
        count = (states.count + 3) / 4
        for n in 0..<count {
          var byte: UInt8 = 0
          for i in 0..<min(4, states.count - 4 * n) { byte |= states[4 * n + i] << UInt8(2 * i) }
          out.initializeElement(at: n, to: byte)
        }
      }
    }
  }

  var bytes: Int { bits.count }

  subscript(n: Int) -> UInt8 { uniform ?? (bits[n >> 2] >> UInt8(2 * (n & 3)) & 3) }

  /// Writes the cells that a grid of the same lattice shares with this part.
  func write(to target: OverlayGrid, _ states: inout [UInt8]) {
    let (right, down) = (target.firstColumn - grid.firstColumn, target.firstRow - grid.firstRow)
    let columns = max(0, -right)..<max(0, -right, min(target.columns, grid.columns - right))
    let rows = max(0, -down)..<max(0, -down, min(target.rows, grid.rows - down))
    guard !columns.isEmpty, !rows.isEmpty else { return }
    let width = target.columns
    states.withUnsafeMutableBufferPointer { states in
      bits.withUnsafeBufferPointer { bits in
        for row in rows {
          let from = (row + down) * grid.columns + right
          for column in columns {
            let n = from + column
            states[row * width + column] = uniform ?? (bits[n >> 2] >> UInt8(2 * (n & 3)) & 3)
          }
        }
      }
    }
  }
}

/// A computed step.
struct ComputedStep: Sendable {
  /// From the north.
  let parts: [PackedCells]
  /// The number of its `OverlayImage`.
  let version: Int
  /// How far in degrees the farthest centre lies whose sun one of its cells was computed with.
  let sunShift: Double
  /// The attempt in which it was computed: its unknown cells are tried again in a later one only.
  let attempt: Int

  var hasUnknown: Bool { parts.contains(where: \.hasUnknown) }
  var bytes: Int { parts.reduce(0) { $0 + $1.bytes } }

  /// Its cells on a grid of the same lattice; those that it does not have are unknown.
  func cells(on grid: OverlayGrid) -> OverlayCells {
    var states = [UInt8](repeating: SunState.unknown.rawValue, count: grid.columns * grid.rows)
    for part in parts { part.write(to: grid, &states) }
    return OverlayCells(grid: grid, states: states)
  }

  func state(column: Int, row: Int) -> SunState? {
    for part in parts {
      let (x, y) = (column - part.grid.firstColumn, row - part.grid.firstRow)
      guard (0..<part.grid.columns).contains(x), (0..<part.grid.rows).contains(y) else { continue }
      return SunState(rawValue: part[y * part.grid.columns + x])
    }
    return nil
  }
}

/// A day of an area at a resolution.
@MainActor final class OverlayDay {
  struct Key: Hashable, Sendable {
    let area: OverlayArea
    let day: Day
    let resolution: Resolution
  }

  let key: Key
  let grid: OverlayGrid
  let steps: [Instant]
  /// The sun at the centre of the area at each step (OVL-3).
  let suns: [SunPosition]
  /// Night at the centre (SKY-4): there the steps need no terrain.
  let nights: [Bool]
  /// The cell under the centre, counted as the grid counts.
  private let centre: (column: Int, row: Int)
  private(set) var computed: [ComputedStep?]
  private(set) var readySteps = 0
  private(set) var bytes = 0
  /// Of the steps by day, how many cells there were, and how many came from an earlier day.
  var allCells = 0
  var reusedCells = 0

  init(_ key: Key) {
    self.key = key
    let area = key.area
    grid = OverlayGrid(
      centre: area.centre, mapZoom: area.mapZoom, widthPt: area.widthPt, heightPt: area.heightPt,
      cellPt: key.resolution.cellPt)
    steps = SunshineCore.steps(of: key.day, stepMinutes: key.resolution.stepMinutes)
    suns = steps.map { sunPosition(at: $0, area.centre) }
    nights = steps.map { isNight(at: $0, area.centre) }
    let middle = worldPt(area.centre, mapZoom: area.mapZoom)
    centre = (Int((middle.x / grid.cellPt).rounded(.down)), Int((middle.y / grid.cellPt).rounded(.down)))
    computed = Array(repeating: nil, count: steps.count)
  }

  /// How many elevation tiles the steps of the day read together, about: those under the view on its way
  /// towards the sun, for some suns of the day and an outline of its cells. On an iPad in full screen at
  /// map zoom 11 that is some 550. It takes a few milliseconds.
  private(set) lazy var tiles: Int = {
    let area = key.area
    let outline = OverlayGrid(
      centre: area.centre, mapZoom: area.mapZoom, widthPt: area.widthPt, heightPt: area.heightPt, cellPt: 64)
    let inLight = suns.indices.filter { !nights[$0] }
    let count = min(inLight.count, 12)
    // Among them the first and the last one, whose lines reach furthest.
    return (0..<count).reduce(into: Set<TileKey>()) { keys, n in
      keys.formUnion(overlayTiles(outline, sun: suns[inLight[n * (inLight.count - 1) / max(1, count - 1)]]))
    }.count
  }()

  /// The step at an instant or the nearest one to it; nil: the day has none.
  func step(at t: Instant) -> Int? {
    guard !steps.isEmpty else { return nil }
    let length = Double(key.resolution.stepMinutes) * 60_000
    return min(max(Int((Double(t - key.day.start) / length).rounded()), 0), steps.count - 1)
  }

  func store(_ step: ComputedStep, at i: Int) {
    if let old = computed[i] { bytes -= old.bytes } else { readySteps += 1 }
    computed[i] = step
    bytes += step.bytes
  }

  /// The state of the cell under the centre.
  func centreState(at i: Int) -> StepState {
    if nights[i] { return .night }
    guard let step = computed[i] else { return .notComputed }
    switch step.state(column: centre.column, row: centre.row) {
    case .sun: return .sun
    case .shade: return .shade
    case .unknown, nil: return .unknown
    }
  }

  /// A step of this day whose cells a step of another day may take over (OVL-8); nil: none.
  func reusable(at i: Int, for other: OverlayDay) -> (step: ComputedStep, cells: Int, sunShift: Double)? {
    guard key.day == other.key.day, key.resolution == other.key.resolution, key.area.mapZoom == other.key.area.mapZoom,
      !nights[i], !other.nights[i], let step = computed[i]
    else { return nil }
    let cells = overlap(with: other.grid)
    guard cells > 0 else { return nil }
    let (a, b) = (key.area.centre, other.key.area.centre)
    let east = abs((a.lon - b.lon).remainder(dividingBy: 360))
    let shift = step.sunShift + max(abs(a.lat - b.lat), east)
    return shift <= Self.mostSunShift ? (step, cells, shift) : nil
  }

  /// The cells of an overlay share the sun at its centre (OVL-3). Cells of an earlier overlay are taken
  /// over while its sun stood in the same place but for this: a pan by half a phone's screen at zoom 11.
  private static let mostSunShift = 0.12

  private func overlap(with other: OverlayGrid) -> Int {
    let columns =
      min(grid.firstColumn + grid.columns, other.firstColumn + other.columns) - max(grid.firstColumn, other.firstColumn)
    let rows = min(grid.firstRow + grid.rows, other.firstRow + other.rows) - max(grid.firstRow, other.firstRow)
    return max(0, columns) * max(0, rows)
  }
}
