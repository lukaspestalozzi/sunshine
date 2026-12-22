import SunshineCore

/// The functions of `SunshineCore` that the cases compute with: the app's own code, not a copy
/// (QA-4). `Calculations()` is the app's; the proof of the harness puts a wrong one in its place.
struct Calculations: Sendable {
  // Earth, coordinates, time
  var groundMetresPerPt: @Sendable (_ latitude: Double, _ mapZoom: Double) -> Double = {
    SunshineCore.groundMetresPerPt(latitude: $0, mapZoom: $1)
  }
  var worldPt: @Sendable (LatLon, _ mapZoom: Double) -> (x: Double, y: Double) = {
    SunshineCore.worldPt($0, mapZoom: $1)
  }
  var demPixel: @Sendable (LatLon, _ demZoom: Int) -> (x: Double, y: Double) = {
    SunshineCore.demPixel($0, demZoom: $1)
  }
  var distanceMetres: @Sendable (LatLon, LatLon) -> Double = { SunshineCore.distanceMetres($0, $1) }
  var wgs84ToLV95: @Sendable (LatLon) -> (east: Double, north: Double) = { SunshineCore.wgs84ToLV95($0) }
  var lv95ToWGS84: @Sendable (_ east: Double, _ north: Double) -> LatLon = {
    SunshineCore.lv95ToWGS84(east: $0, north: $1)
  }
  var isInLV95Area: @Sendable (LatLon) -> Bool = { SunshineCore.isInLV95Area($0) }
  var coordinatesText: @Sendable (LatLon, CoordinateFormat) -> String = {
    SunshineCore.coordinatesText($0, format: $1)
  }
  var parseCoordinates: @Sendable (String) -> TypedCoordinates? = { SunshineCore.parseCoordinates($0) }
  var day: @Sendable (CivilDate, any ZoneRules) -> Day = { SunshineCore.day(of: $0, in: $1) }
  var steps: @Sendable (Day, _ stepMinutes: Int) -> [Instant] = { SunshineCore.steps(of: $0, stepMinutes: $1) }

  // Sun
  var sunPosition: @Sendable (Instant, LatLon) -> SunPosition = { SunshineCore.sunPosition(at: $0, $1) }
  var apparentElevation: @Sendable (_ geometric: Double) -> Double = { SunshineCore.apparentElevation(geometric: $0) }
  var upperEdge: @Sendable (_ geometric: Double) -> Double = { SunshineCore.upperEdge(geometric: $0) }
  var sunEvents: @Sendable (Day, LatLon) -> SunEvents = { SunshineCore.sunEvents(of: $0, $1) }

  // Terrain
  var terrariumHeight: @Sendable (UInt8, UInt8, UInt8) -> Float = {
    SunshineCore.terrariumHeight(r: $0, g: $1, b: $2)
  }
  var heightAt: @Sendable (LatLon, _ demZoom: Int, any TerrainReader) -> Double? = {
    TerrainSampler($2).height($0, demZoom: $1)
  }
  var altitude: @Sendable (LatLon, any TerrainReader) -> Double? = { SunshineCore.altitude(at: $0, $1) }
  var altitudeTiles: @Sendable (LatLon) -> [TileKey] = { SunshineCore.altitudeTiles(at: $0) }
  var heightBound: @Sendable (LatLon) -> Double = { SunshineCore.heightBound(at: $0) }
  var traceHorizon: @Sendable (LatLon, any TerrainReader, _ towards: ClosedRange<Double>?) -> Horizon? = {
    SunshineCore.traceHorizon(at: $0, $1, towards: $2, cancel: .never)
  }
  var horizonBounds: @Sendable (Horizon, _ azimuth: Double) -> (lower: Double, upper: Double) = {
    SunshineCore.horizonBounds($0, azimuth: $1)
  }

  // Sunshine
  var sunState: @Sendable (SunPosition, Horizon?) -> SunState = { SunshineCore.sunState(sun: $0, horizon: $1) }
  var sunPeriods: @Sendable (Day, LatLon, Horizon?) -> SunPeriods? = {
    SunshineCore.sunPeriods(of: $0, at: $1, horizon: $2)
  }
  /// A new overlay, without kept days (README 3.10).
  var computeOverlay: @Sendable (OverlayGrid, SunPosition, any TerrainReader) -> OverlayCells? = {
    SunshineCore.computeOverlay($0, sun: $1, $2, reuse: nil, cancel: .never)
  }
  /// The cells of a grid, once `OverlayGrid` has them.
  var lattice: @Sendable (OverlayGrid) -> (any CellLattice)? = { ($0 as Any) as? any CellLattice }
}

/// The names of the functions, as a message names them.
enum Calculation: String, Sendable, CaseIterable {
  case groundMetresPerPt, worldPt, demPixel, distanceMetres, wgs84ToLV95, lv95ToWGS84, isInLV95Area
  case coordinatesText, parseCoordinates, day, steps
  case sunPosition, apparentElevation, upperEdge, sunEvents
  case terrariumHeight, altitude, altitudeTiles, heightBound, traceHorizon, horizonBounds
  case terrainSampler = "TerrainSampler"
  case sunState, sunPeriods, computeOverlay
  case overlayGrid = "OverlayGrid"
}

extension Calculations {
  /// Whether a function is still a stub. A stub gives an empty answer ("unknown, empty or nil",
  /// package 04), which could be right for some case; so each function is asked once for something
  /// whose answer is not empty in any version that calculates. It says nothing about whether the
  /// answer is right: that is the cases' work, and a function that is a stub only fails cases.
  func isStub(_ calculation: Calculation) -> Bool {
    let interlaken = LatLon(lat: 46.6863, lon: 7.8632)
    let bern = LatLon(lat: 46.951, lon: 7.4386)
    let date = CivilDate(year: 2025, month: 12, day: 21)
    let noon = Instant(ms: 1_766_314_800_000)  // 2025-12-21T11:00:00Z
    let today = Day(date: date, start: noon - 12 * 3_600_000, end: noon + 12 * 3_600_000)
    let flat = Horizon(lower: [Float](repeating: 1, count: 1440), upper: nil, groundHeight: 0)
    let high = SunPosition(azimuth: 180, geometricElevation: 40)
    let grid = SunshineCore.OverlayGrid(centre: interlaken, mapZoom: 12, widthPt: 20, heightPt: 20, cellPt: 4)
    switch calculation {
    case .groundMetresPerPt: return groundMetresPerPt(46, 12) == 0
    case .worldPt: return worldPt(interlaken, 12) == (0, 0)
    case .demPixel: return demPixel(interlaken, 12) == (0, 0)
    case .distanceMetres: return distanceMetres(interlaken, bern) == 0
    case .wgs84ToLV95: return wgs84ToLV95(bern) == (0, 0)
    case .lv95ToWGS84: return lv95ToWGS84(2_600_000, 1_200_000) == LatLon(lat: 0, lon: 0)
    case .isInLV95Area: return !isInLV95Area(bern)
    case .coordinatesText: return coordinatesText(interlaken, .decimal).isEmpty
    case .parseCoordinates: return parseCoordinates("46.6863, 7.8632") == nil
    case .day:
      let day = day(date, FixedZone())
      return day.start == day.end
    case .steps: return steps(today, 30).isEmpty
    case .sunPosition:
      let positions = [sunPosition(noon, interlaken), sunPosition(noon + 6 * 3_600_000, interlaken)]
      return positions[0].azimuth == positions[1].azimuth
    case .apparentElevation: return apparentElevation(20) == apparentElevation(-20)
    case .upperEdge: return upperEdge(20) == upperEdge(-20)
    case .sunEvents:
      let events = sunEvents(today, interlaken)
      return events.sunrise == nil && events.sunset == nil && events.dayLengthSeconds == 0
    case .terrariumHeight: return terrariumHeight(200, 0, 0) == terrariumHeight(100, 0, 0)
    case .terrainSampler: return heightAt(interlaken, 12, MadeTiles()) == nil
    case .altitude: return altitude(interlaken, MadeTiles()) == nil
    case .altitudeTiles: return altitudeTiles(interlaken).isEmpty
    case .heightBound: return heightBound(interlaken) == 0
    case .traceHorizon: return traceHorizon(interlaken, MadeTiles(), 180...180.25) == nil
    case .horizonBounds: return horizonBounds(flat, 180) == (0, 0)
    case .sunState: return sunState(high, flat) == .unknown
    case .sunPeriods: return sunPeriods(today, interlaken, flat) == nil
    case .computeOverlay:
      return computeOverlay(grid, high, MadeTiles()).map { $0.states.isEmpty } ?? true
    case .overlayGrid: return lattice(grid) == nil
    }
  }

  /// The functions that are still stubs.
  func stubs() -> Set<Calculation> { Set(Calculation.allCases.filter(isStub)) }
}
