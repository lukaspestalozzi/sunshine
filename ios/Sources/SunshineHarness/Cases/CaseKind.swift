import SunshineCore

/// One kind of case (`spec/cases/README.md` section 3): its input and expected values as types, and
/// the comparison, which computes with the run's `Calculations` and with nothing else (QA-4).
protocol CaseKind {
  associatedtype Input: Sendable
  associatedtype Expected: Sendable

  static var name: String { get }
  /// Reads `[input]`. A field that it does not read fails the case.
  static func input(_ fields: inout FieldReader, _ file: CaseFile) throws -> Input
  /// Reads `[expected]` with its `[tolerance]`; the same holds for both.
  static func expected(_ fields: inout FieldReader, _ tolerance: inout FieldReader, _ input: Input) throws -> Expected
  /// Computes what `[expected]` asks for and compares.
  static func check(_ input: Input, _ expected: Expected, _ run: inout CaseRun) throws
}

/// What a kind works with while one case runs.
struct CaseRun {
  let calculations: Calculations
  let stubs: Set<Calculation>
  let pinned: PinnedTiles
  var findings = Findings()
  /// The terrain that the case gave to the app's code.
  private(set) var terrains: [any CaseTerrain] = []

  init(calculations: Calculations, stubs: Set<Calculation>, pinned: PinnedTiles) {
    self.calculations = calculations
    self.stubs = stubs
    self.pinned = pinned
  }

  /// Fails the case when one of the functions that it needs is still a stub.
  func need(_ functions: Calculation...) throws {
    let missing = functions.filter(stubs.contains).map(\.rawValue)
    if !missing.isEmpty { throw CaseFailure.noCalculation(missing) }
  }

  /// Registers a terrain, so that a read outside it fails the case.
  mutating func serve<T: CaseTerrain>(_ terrain: T) -> T {
    terrains.append(terrain)
    return terrain
  }

  mutating func serve(_ terrain: TerrainInput) throws -> any CaseTerrain {
    switch terrain {
    case .pinned(let sets): serve(try PinnedTerrain(pinned, sets: sets))
    case .synthetic(let description, let anchor): serve(SyntheticTerrain(description, anchor: anchor))
    }
  }
}

/// Every kind that the runner knows.
func caseKinds() -> [any CaseKind.Type] {
  [
    SunPositionKind.self, SunEventsKind.self, DayStepsKind.self, SunPeriodsKind.self, TerrariumDecodeKind.self,
    ElevationKind.self, HorizonKind.self, HeightBoundKind.self, PointStateKind.self, OverlayKind.self,
    MapScaleKind.self, WGS84ToLV95Kind.self, LV95ToWGS84Kind.self, CoordinateTextKind.self, CoordinateSearchKind.self,
    DistanceKind.self,
  ]
}

/// The terrain of a case: tiles of `dem`, or `[input.terrain]` (README 2.4, 2.5).
enum TerrainInput: Sendable {
  case pinned([String])
  case synthetic(SyntheticTerrain.Description, anchor: LatLon)

  static func read(_ fields: inout FieldReader, _ file: CaseFile, anchor: LatLon) throws -> TerrainInput {
    guard let table = try fields.optional("terrain", { try $0.table($1) }) else { return .pinned(file.dem) }
    guard file.dem.isEmpty else { throw CaseFailure.malformed("a case on synthetic terrain has dem = []") }
    return .synthetic(try .read(table), anchor: anchor)
  }
}

/// The sun of a case: at instants of a zone, or stated (README 2.6).
enum SunInput: Sendable {
  case at([Instant])
  case stated(azimuth: Double, upperEdges: [Double])

  var count: Int {
    switch self {
    case .at(let instants): instants.count
    case .stated(_, let edges): edges.count
    }
  }

  /// `many`: the kind takes `times` or a list of upper edges, otherwise `time` or one upper edge.
  static func read(_ fields: inout FieldReader, many: Bool) throws -> SunInput {
    if fields.has("sun_azimuth_deg") || fields.has("upper_edge_deg") {
      let azimuth = try fields.number("sun_azimuth_deg")
      let edges = many ? try fields.numbers("upper_edge_deg") : [try fields.number("upper_edge_deg")]
      return .stated(azimuth: azimuth, upperEdges: edges)
    }
    let clock = try CaseClock.read(&fields)
    return .at(try (many ? try fields.texts("times") : [try fields.text("time")]).map(clock.instant))
  }

  /// The positions of the sun for the app's code, seen from `p`.
  func positions(_ p: LatLon, _ run: CaseRun) throws -> [SunPosition] {
    switch self {
    case .at(let instants):
      try run.need(.sunPosition)
      return instants.map { run.calculations.sunPosition($0, p) }
    case .stated(let azimuth, let edges):
      try run.need(.upperEdge)
      return try edges.map {
        SunPosition(
          azimuth: azimuth, geometricElevation: try Self.elevation(ofUpperEdge: $0, run.calculations.upperEdge))
      }
    }
  }

  /// The geometric elevation at which the app's own SKY-2 gives a stated upper edge: the app's code
  /// takes the sun's position, a case states its upper edge. SKY-2 rises with the elevation, and
  /// jumps at 0°; an upper edge inside the jump belongs to no position.
  static func elevation(ofUpperEdge edge: Double, _ upperEdge: (Double) -> Double) throws -> Double {
    var low = -90.0
    var high = 90.0
    while true {
      let middle = (low + high) / 2
      if middle <= low || middle >= high { break }
      if upperEdge(middle) <= edge { low = middle } else { high = middle }
    }
    guard let best = [low, high].min(by: { abs(upperEdge($0) - edge) < abs(upperEdge($1) - edge) }),
      abs(upperEdge(best) - edge) <= Tolerance.floatingPoint
    else { throw CaseFailure.malformed("no position of the sun has its upper edge at \(edge)°") }
    return best
  }
}

extension CaseClock {
  static func read(_ fields: inout FieldReader) throws -> CaseClock {
    try CaseClock(date: try fields.text("date"), zone: try fields.text("zone"))
  }
}

extension SunState {
  /// The name of README 3.9.
  var name: String {
    switch self {
    case .sun: "sun"
    case .shade: "shade"
    case .unknown: "unknown"
    }
  }

  /// Reads the name in a case.
  static func read(_ value: TomlValue) throws -> SunState? {
    guard case .text(let name) = value else { return nil }
    switch name {
    case "sun": return .sun
    case "shade": return .shade
    case "unknown": return .unknown
    default: throw CaseFailure.malformed("`\(name)` is no sunshine state")
    }
  }
}
