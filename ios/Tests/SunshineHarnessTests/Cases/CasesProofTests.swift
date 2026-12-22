import Foundation
import SunshineCore
import Testing

@testable import SunshineHarness

/// The proof of the case runner (GEN-13 point 2, QA-2): for every kind the right calculation passes,
/// a wrong one fails, and at the edge of the tolerance the value passes on each side and fails just
/// beyond it.
struct CasesProofTests {
  /// Runs a case with a value that is off by the tolerance on each side, and by a little more.
  private func edges(
    _ name: String, below: Double, above: Double, beyond: Double = 1e-6, field: String,
    location: SourceLocation = #_sourceLocation, _ change: (Double) -> (inout Calculations) -> Void
  ) throws {
    for off in [-below, 0, above] {
      #expect(try Reference.run(name, change(off)).failure == nil, "off by \(off)", sourceLocation: location)
    }
    for off in [-below - beyond, above + beyond] {
      let result = try Reference.run(name, change(off))
      #expect(result.values.map(\.field) == [field], "off by \(off)", sourceLocation: location)
      #expect(result.message == nil, sourceLocation: location)
    }
  }

  @Test func theProofCoversEveryKind() throws {
    let kinds = Set(caseKinds().map { $0.name })
    let runner = try CaseRunner(root: Reference.root)
    let used = try Set(runner.names().map { try runner.read($0).kind })
    #expect(kinds == used)
    #expect(kinds.count == 16)
  }

  // MARK: the sun and the day

  private func sun(_ azimuth: Double, _ geometric: Double, _ apparent: Double) -> (inout Calculations) -> Void {
    {
      $0.sunPosition = { _, _ in SunPosition(azimuth: azimuth, geometricElevation: geometric) }
      $0.apparentElevation = { _ in apparent }
    }
  }

  @Test func sunPosition() throws {
    try edges("ref-3", below: 0.2, above: 0.2, field: "azimuth_deg") { sun(126.1 + $0, 0.53, 0.9) }
    try edges("ref-3", below: 0.1, above: 0.1, field: "geometric_elevation_deg") { sun(126.1, 0.53 + $0, 0.9) }
    try edges("ref-3", below: 0.1, above: 0.1, field: "elevation_deg") { sun(126.1, 0.53, 0.9 + $0) }
    // No tolerance: the refraction below the horizon is exactly 0.
    try edges("ref-4", below: 0, above: 0, field: "refraction_deg") { sun(120, -0.7, -0.7 + $0) }
    #expect(try !Reference.run("ref-1", sun(173.5, 19.7, 19.4)).passed)
    #expect(try !Reference.run("ref-1", sun(.nan, 19.7, 19.7)).passed)
  }

  @Test func sunPositionAroundNorth() throws {
    let text = """
      kind = "sun-position"
      dem = []
      [input]
      lat = 46.0
      lon = 8.0
      date = "2025-12-21"
      time = "12:00"
      zone = "Europe/Zurich"
      [expected]
      azimuth_deg = 359.9
      [tolerance]
      azimuth_deg = 0.2
      """
    #expect(try Reference.run(text: text, sun(0.1, 0, 0)).passed)
    #expect(try !Reference.run(text: text, sun(0.11, 0, 0)).passed)
    #expect(try Reference.run(text: text, sun(359.7, 0, 0)).passed)
    #expect(try !Reference.run(text: text, sun(359.69, 0, 0)).passed)
  }

  /// The threshold of SKY-3 is read from the app's own sunrise: `ref-6` at 08:11 has the sun above
  /// the horizon, `ref-7` at 08:05 below.
  @Test func aboveTheHorizon() throws {
    let clock = try CaseClock(date: "2025-12-21", zone: "Europe/Zurich")
    let risingAt = { (time: String) throws -> (inout Calculations) -> Void in
      let events = SunEvents(
        civilDawn: nil, sunrise: try clock.instant(time), sunset: try clock.instant("16:40"), civilDusk: nil,
        dayLengthSeconds: 8.5 * 3600)
      return {
        $0.sunPosition = { _, _ in SunPosition(azimuth: 125, geometricElevation: -0.725) }
        $0.sunEvents = { _, _ in events }
      }
    }
    #expect(try Reference.run("ref-6", risingAt("08:10")).passed)
    #expect(try Reference.run("ref-6", risingAt("08:12")).values.map(\.field) == ["above_horizon"])
    #expect(try Reference.run("ref-7", risingAt("08:10")).passed)
    #expect(try Reference.run("ref-7", risingAt("08:04")).values.map(\.field) == ["above_horizon"])
  }

  @Test func aboveTheHorizonOnDaysWithFewerEvents() {
    let day = Day(date: CivilDate(year: 2025, month: 6, day: 1), start: Instant(ms: 0), end: Instant(ms: 86_400_000))
    let above = { (sunrise: Int64?, sunset: Int64?, seconds: Double, at: Int64) in
      SunPositionKind.isAbove(
        at: Instant(ms: at), day,
        SunEvents(
          civilDawn: nil, sunrise: sunrise.map { Instant(ms: $0) }, sunset: sunset.map { Instant(ms: $0) },
          civilDusk: nil, dayLengthSeconds: seconds))
    }
    #expect(above(nil, nil, 86_400, 100) && !above(nil, nil, 0, 100))
    #expect(!above(500, nil, 1, 499) && above(500, nil, 1, 500))
    #expect(above(nil, 500, 1, 499) && !above(nil, 500, 1, 500))
    // A sunset before the sunrise of the same day, as at Tromsø in May.
    #expect(above(900, 500, 1, 100) && !above(900, 500, 1, 600) && above(900, 500, 1, 901))
  }

  private func events(
    _ zone: String, _ date: String, _ times: [String: String], off: Double = 0, moved: String? = nil,
    minutes: Double = 0
  ) throws -> (inout Calculations) -> Void {
    let clock = try CaseClock(date: date, zone: zone)
    let at = { (event: String) throws -> Instant? in
      guard let time = times[event] else { return nil }
      let shift = moved == nil || moved == event ? Int64((off * 60_000).rounded()) : 0
      return try clock.instant(time) + shift
    }
    let events = SunEvents(
      civilDawn: try at("civil_dawn"), sunrise: try at("sunrise"), sunset: try at("sunset"),
      civilDusk: try at("civil_dusk"),
      dayLengthSeconds: minutes * 60)
    return { $0.sunEvents = { _, _ in events } }
  }

  @Test func sunEvents() throws {
    let june = ["civil_dawn": "04:55", "sunrise": "05:34", "sunset": "21:25", "civil_dusk": "22:06"]
    for event in june.keys {
      // One millisecond beyond the 2 min.
      for (off, passes) in [(-2.0, true), (2, true), (-2 - 1.0 / 60_000, false), (2 + 1.0 / 60_000, false)] {
        let result = try Reference.run("ref-8", events("Europe/Zurich", "2025-06-21", june, off: off, moved: event))
        #expect(result.values.map(\.field) == (passes ? [] : [event]))
      }
    }
    // The right clock time of the wrong offset.
    #expect(try !Reference.run("ref-8", events("Europe/Zurich", "2025-06-21", june, off: 60)).passed)
  }

  @Test func sunEventsInAWindowAndInOrder() throws {
    let right = ["sunset": "00:05", "sunrise": "01:14"]
    let run = { (times: [String: String]) in
      try Reference.run("ref-20", events("Europe/Oslo", "2025-05-17", times)).values.map(\.field)
    }
    #expect(try run(right) == [])
    // 00:03 to 00:08, each end widened by 2 min, after rounding to the minute.
    #expect(try run(["sunset": "00:00:30", "sunrise": "01:14"]) == [])
    #expect(try run(["sunset": "00:00:29", "sunrise": "01:14"]) == ["sunset_between"])
    #expect(try run(["sunset": "00:10:29", "sunrise": "01:14"]) == [])
    #expect(try run(["sunset": "00:10:30", "sunrise": "01:14"]) == ["sunset_between"])
    let turned = try run(["sunset": "01:14", "sunrise": "00:05"])
    #expect(turned == ["sunrise_between", "sunset_between", "order"])
    #expect(try run(["sunrise": "01:14"]) == ["sunset_between", "order"])
  }

  @Test func daysWithoutEvents() throws {
    let none = { (minutes: Double) in try events("Europe/Oslo", "2025-12-21", [:], minutes: minutes) }
    for minutes in [0.0, 2] { #expect(try Reference.run("ref-18", none(minutes)).failure == nil) }
    #expect(try Reference.run("ref-18", none(2.000001)).values.map(\.field) == ["day_length_minutes"])
    #expect(try Reference.run("ref-18", none(1440)).values.map(\.field) == ["day_length_minutes", "whole_day"])
    let risen = try Reference.run("ref-18", events("Europe/Oslo", "2025-12-21", ["sunrise": "12:00"]))
    #expect(risen.values.map(\.field) == ["sunrise", "whole_day"])
    #expect(try !Reference.run("ref-19", events("Europe/Oslo", "2025-05-16", [:], minutes: 1440)).passed)
    #expect(try Reference.run("ref-19", events("Europe/Oslo", "2025-05-16", ["sunrise": "01:10"])).passed)
  }

  @Test func daySteps() throws {
    for name in ["ref-22-winter", "ref-22-fall-back", "ref-22-spring-forward"] {
      #expect(try Reference.run(name) { _ in }.failure == nil)
      for more in [-1, 1] {
        let result = try Reference.run(name) { c in
          let steps = c.steps
          c.steps = { day, minutes in
            let right = steps(day, minutes)
            return more < 0 ? Array(right.dropLast()) : right + [day.end]
          }
        }
        #expect(result.values.map(\.field) == ["step_counts[0]", "step_counts[1]"])
      }
    }
    // A day of 24 hours whatever the clocks do.
    let always24 = { (c: inout Calculations) in
      let day = c.day
      c.day = { Day(date: $0, start: day($0, $1).start, end: day($0, $1).start + 24 * Reference.hour) }
    }
    #expect(try !Reference.run("ref-22-fall-back", always24).passed)
    #expect(try !Reference.run("ref-22-spring-forward", always24).passed)
  }

  private func periods(_ periods: [(String, String)]?, off: Double = 0, start: Bool = true) throws
    -> (inout Calculations) -> Void
  {
    let clock = try CaseClock(date: "2025-12-21", zone: "Europe/Zurich")
    let shift = Int64((off * 1000).rounded())
    let found = try periods.map {
      SunPeriods(
        periods: try $0.map {
          (start: try clock.instant($0.0) + (start ? shift : 0), end: try clock.instant($0.1) + (start ? 0 : shift))
        })
    }
    return {
      $0.sunPeriods = { _, _, _ in found }
      $0.traceHorizon = { _, _, _ in Horizon(lower: [], upper: nil, groundHeight: 0) }
    }
  }

  @Test func sunPeriods() throws {
    for start in [true, false] {
      for (name, right, tolerance) in [
        ("ref-21", [("09:32:52", "15:20:40")], 20.0), ("ref-60", [("10:09", "14:51"), ("15:11", "15:52")], 300),
      ] {
        for (off, passes) in [
          (-tolerance, true), (tolerance, true), (-tolerance - 0.001, false), (tolerance + 0.001, false),
        ] {
          let result = try Reference.run(name, periods(right, off: off, start: start))
          #expect(result.values.map(\.field) == (passes ? [] : ["periods"]), "\(name) off by \(off) s")
        }
      }
    }
    // Sunless: neither a period nor an unknown day is "no period".
    #expect(try Reference.run("ref-68", periods([])).passed)
    #expect(try !Reference.run("ref-68", periods(nil)).passed)
    #expect(try !Reference.run("ref-68", periods([("12:00", "12:01")])).passed)
  }

  @Test func sunPeriodsWithSlivers() throws {
    let passes = { (list: [(String, String)]) in try Reference.run("ref-60", periods(list)).passed }
    let (first, second) = (("10:09", "14:51"), ("15:11", "15:52"))
    // A period or a gap shorter than 5 min may be missing on either side; one of 5 min may not.
    #expect(try passes([("09:50", "09:54:59"), first, second]))
    #expect(try !passes([("09:50", "09:55"), first, second]))
    #expect(try passes([("10:09", "12:00"), ("12:04:59", "14:51"), second]))
    #expect(try !passes([("10:09", "12:00"), ("12:05", "14:51"), second]))
    #expect(try passes([("10:09", "12:00"), ("12:03", "12:04"), ("12:07", "14:51"), second]))
    #expect(try !passes([first]))
    #expect(try !passes([("10:09", "15:52")]))
  }

  @Test func aHorizonThatACaseStatesReachesTheCalculation() throws {
    let result = try Reference.run("ref-21") { c in
      c.sunPeriods = { day, _, horizon in
        guard let horizon, horizon.upper == nil, horizon.lower == [Float](repeating: 10, count: 1440) else {
          return nil
        }
        return SunPeriods(periods: [
          (day.start + (9 * 3600 + 32 * 60 + 52) * 1000, day.start + (15 * 3600 + 20 * 60 + 40) * 1000)
        ])
      }
    }
    #expect(result.failure == nil)
  }

  @Test func theLeastNumberOfPeriods() throws {
    let text = """
      kind = "sun-periods"
      dem = []
      [input]
      lat = 46.0
      lon = 8.0
      date = "2025-12-21"
      zone = "Europe/Zurich"
      horizon_deg = 1.0
      [expected]
      min_period_count = 2
      [tolerance]
      """
    let (a, b, c) = (("10:00", "11:00"), ("12:00", "13:00"), ("14:00", "15:00"))
    #expect(try Reference.run(text: text, periods([a, b])).passed)
    #expect(try Reference.run(text: text, periods([a, b, c])).passed)
    #expect(try !Reference.run(text: text, periods([a])).passed)
    #expect(try !Reference.run(text: text, periods(nil)).passed)
  }

  // MARK: terrain

  @Test func terrariumDecode() throws {
    #expect(try Reference.run("ref-25") { _ in }.passed)
    // The channels in another order; a decode that drops the last channel.
    let swapped = try Reference.run("ref-25") { $0.terrariumHeight = { terrariumHeight(r: $2, g: $1, b: $0) } }
    #expect(swapped.values.map(\.field) == ["heights_m[0]", "heights_m[1]", "heights_m[2]"])
    let whole = try Reference.run("ref-25") { $0.terrariumHeight = { r, g, _ in terrariumHeight(r: r, g: g, b: 0) } }
    #expect(whole.values.map(\.field) == ["heights_m[2]"])
    // Exact: the smallest step of the encoding fails on each side.
    for step: Float in [-1.0 / 256, 1.0 / 256] {
      #expect(
        try !Reference.run("ref-25") { $0.terrariumHeight = { terrariumHeight(r: $0, g: $1, b: $2) + step } }.passed)
    }
  }

  @Test func everyElevationCasePassesWithTheReference() throws {
    let runner = try CaseRunner(root: Reference.root, calculations: Reference.calculations(), stubs: [])
    let names = try runner.names().filter { try runner.read($0).kind == "elevation" }
    #expect(names.count == 22)
    for name in names { #expect(runner.run(name).failure == nil, "\(name)") }
  }

  @Test func elevation() throws {
    // Heights at the pixels' corners instead of their centres (TERR-1).
    let corner = Reference.calculations(cornerPixels: true)
    for name in ["ref-26", "ref-42-interlaken", "ref-42-tile-corner"] {
      #expect(try !Reference.run(name, corner).values.isEmpty, "\(name)")
    }
    try edges("ref-41", below: 10, above: 10, field: "elevation_m") { off in { $0.altitude = { _, _ in 1699.5 + off } }
    }
    // An asymmetric tolerance: 10 m below, 1 m above.
    try edges("ref-33", below: 10, above: 1, field: "elevation_m") { off in { $0.altitude = { _, _ in 4273.3 + off } } }
    #expect(try Reference.run("ref-41") { $0.altitude = { _, _ in nil } }.values.first?.actual == CaseValue.none)
  }

  @Test func theTilesOfAnElevation() throws {
    let more = try Reference.run("ref-27-tiles") { c in
      let tiles = c.altitudeTiles
      c.altitudeTiles = { tiles($0) + [TileKey(z: 12, x: 0, y: 0)] }
    }
    #expect(more.values.map(\.field) == ["tiles[0]", "tiles[1]", "tiles[2]"])
    let fewer = try Reference.run("ref-27-tiles") { c in
      let tiles = c.altitudeTiles
      c.altitudeTiles = { Array(tiles($0).prefix(1)) }
    }
    #expect(fewer.values.map(\.field) == ["tiles[1]", "tiles[2]"])
    // Beyond the map's limit the elevation is unknown.
    let known = try Reference.run("ref-27-beyond-limit") { $0.altitude = { _, _ in 0 } }
    #expect(known.values.map(\.field) == ["known[0]", "known[1]", "known[2]", "known[3]"])
  }

  /// A pixel that the case does not copy is the highest height there is: reading one shows.
  @Test func aPixelBesideTheSamplesFailsTheCase() throws {
    let result = try Reference.run("ref-42-interlaken") { c in
      let height = c.altitude
      c.altitude = { p, reader in height(LatLon(lat: p.lat, lon: p.lon + 0.0002), reader) }
    }
    #expect(result.values.map(\.field) == ["elevation_m"])
  }

  @Test func everyHorizonCasePassesWithTheReference() throws {
    let runner = try CaseRunner(root: Reference.root, calculations: Reference.calculations(), stubs: [])
    let names = try runner.names().filter { try runner.read($0).kind == "horizon" }
    #expect(names.count == 9)
    for name in names { #expect(runner.run(name).failure == nil, "\(name)") }
  }

  @Test func horizon() throws {
    let straight = Reference.calculations(refraction: 1)
    for name in ["ref-44", "ref-56"] { #expect(try !Reference.run(name, straight).passed, "\(name)") }
    let bounds = { (lower: Double, upper: Double) in
      { (c: inout Calculations) in
        c.traceHorizon = { _, _, _ in Horizon(lower: [], upper: nil, groundHeight: 100) }
        c.horizonBounds = { _, _ in (lower, upper) }
      }
    }
    try edges("ref-43", below: 0.05, above: 0.05, field: "angle_deg") { bounds(11.29 + $0, 11.29 + $0) }
    try edges("ref-48", below: 0.05, above: 0.05, field: "lower_deg") { bounds(2 + $0, 12.09) }
    try edges("ref-48", below: 0.05, above: 0.05, field: "upper_deg") { bounds(2, 12.09 + $0) }
    #expect(try Reference.run("ref-47", bounds(30, 30.01)).values.map(\.field) == ["complete"])
    #expect(try Reference.run("ref-48", bounds(12.05, 12.05)).values.map(\.field) == ["lower_deg", "complete"])
    try edges("ref-46", below: 0, above: 0, field: "eye_m") { off in
      { $0.traceHorizon = { _, _, _ in Horizon(lower: [], upper: nil, groundHeight: 100 + off) } }
    }
    #expect(try Reference.run("ref-48") { $0.traceHorizon = { _, _, _ in nil } }.values.count == 3)
  }

  @Test func heightBound() throws {
    #expect(try Reference.run("ref-52") { _ in }.passed)
    for step in [-0.001, 0.001] {
      #expect(try Reference.run("ref-52") { $0.heightBound = { Reference.bound($0) + step } }.values.count == 4)
    }
    #expect(
      try Reference.run("ref-52") { $0.heightBound = { _ in 4810 } }.values.map(\.field) == [
        "height_bound_m[2]", "height_bound_m[3]",
      ])
  }

  // MARK: sunshine

  @Test func pointState() throws {
    for name in ["ref-50-point", "ref-51-point", "ref-83"] {
      #expect(try Reference.run(name) { _ in }.failure == nil, "\(name)")
    }
    // Night decided after the horizon; an incomplete horizon taken for a complete one.
    let late = try Reference.run("ref-83") { c in
      let edge = c.upperEdge
      c.sunState = { sun, horizon in
        guard let horizon else { return .unknown }
        let (lower, upper) = Reference.bounds(horizon, sun.azimuth)
        return edge(sun.geometricElevation) > upper ? .sun : edge(sun.geometricElevation) <= lower ? .shade : .unknown
      }
    }
    // At -12° the sun is below the lower bound too, so only the first state shows it.
    #expect(late.values.map(\.field) == ["states[0]"])
    let sure = try Reference.run("ref-50-point") { c in
      c.sunState = { sun, horizon in
        horizon.map { Reference.bounds($0, sun.azimuth).lower < sun.geometricElevation } ?? false ? .sun : .shade
      }
    }
    #expect(sure.values.map(\.field) == ["states[1]"])
  }

  @Test func aStatedUpperEdgeBecomesThePositionThatHasIt() throws {
    let edge = Reference.calculations().upperEdge
    for wanted in [20.0, 5, 1.8, 0.8, 0.2, 0, -3.3, -12] {
      #expect(abs(edge(try SunInput.elevation(ofUpperEdge: wanted, edge)) - wanted) < 1e-9)
    }
    // SKY-2 jumps from 0.266° to 0.75° as the centre crosses 0°.
    #expect(throws: CaseFailure.self) { try SunInput.elevation(ofUpperEdge: 0.5, edge) }
  }

  /// A lattice of square cells around the map centre, whose sample points are the cells' centres.
  private struct Lattice: CellLattice {
    var columns: Int
    var rows: Int
    var cellPt = 2.0
    var mapZoom = 12.0
    var centre: LatLon

    private var origin: (x: Double, y: Double) {
      let (x, y) = Reference.mercator(centre)
      let world = 512 * exp2(mapZoom)
      return (x * world - Double(columns) * cellPt / 2, y * world - Double(rows) * cellPt / 2)
    }

    func cornerPt(column: Int, row: Int) -> (x: Double, y: Double) {
      (origin.x + Double(column) * cellPt, origin.y + Double(row) * cellPt)
    }

    func samplePoint(column: Int, row: Int) -> LatLon {
      let world = 512 * exp2(mapZoom)
      let (x, y) = cornerPt(column: column, row: row)
      return LatLon(
        lat: atan(sinh(.pi * (1 - 2 * (y + cellPt / 2) / world))) * 180 / .pi, lon: (x + cellPt / 2) / world * 360 - 180
      )
    }
  }

  private func overlay(
    _ lattice: Lattice, reads: Bool = false, _ state: @escaping @Sendable (LatLon) -> SunState
  ) -> (inout Calculations) -> Void {
    {
      $0.lattice = { _ in lattice }
      $0.computeOverlay = { grid, _, reader in
        if reads { _ = reader.heights(TileKey(z: 10, x: 534, y: 361)) }
        let states = (0..<lattice.rows).flatMap { row in
          (0..<lattice.columns).map { state(lattice.samplePoint(column: $0, row: row)).rawValue }
        }
        return OverlayCells(grid: grid, states: states)
      }
    }
  }

  private static let interlaken = LatLon(lat: 46.6863, lon: 7.8632)
  private let interlakenView = Lattice(columns: 200, rows: 425, centre: Self.interlaken)

  @Test func overlayRegions() throws {
    let centre = LatLon(lat: 60, lon: 7.8632)
    let lattice = Lattice(columns: 200, rows: 425, centre: centre)
    let side = 2 * Reference.metresPerPt(latitude: 60, zoom: 12)
    let shadow = { (from: Double, to: Double) in
      overlay(lattice) { p in
        let north = (p.lat - centre.lat) * 111_194.93
        return north >= from && north < to ? .shade : .sun
      }
    }
    #expect(try Reference.run("ref-53", shadow(0, 2741)).failure == nil)
    // Within one cell of the bound nothing is checked; the second cell is.
    #expect(try Reference.run("ref-53", shadow(0.9 * side, 2741 - 0.9 * side)).failure == nil)
    #expect(try Reference.run("ref-53", shadow(-0.9 * side, 2741 + 0.9 * side)).failure == nil)
    #expect(try Reference.run("ref-53", shadow(0, 2741 + 2.1 * side)).values.map(\.field) == ["regions[1]"])
    #expect(try Reference.run("ref-53", shadow(0, 2741 - 2.1 * side)).values.map(\.field) == ["regions[0]"])
    #expect(try Reference.run("ref-53", shadow(2.1 * side, 2741)).values.map(\.field) == ["regions[0]"])
  }

  @Test func overlayCells() throws {
    let all = { (state: SunState) in overlay(interlakenView) { _ in state } }
    #expect(try Reference.run("ref-55-sun", all(.sun)).failure == nil)
    #expect(try Reference.run("ref-55-sun", all(.shade)).values.map(\.field) == ["all_cells"])
    // One cell of 85 000.
    let first = interlakenView.samplePoint(column: 0, row: 0)
    #expect(try !Reference.run("ref-55-sun", overlay(interlakenView) { $0 == first ? .unknown : .sun }).passed)
    // The centre lies on the edge of 2 cells here: 200 columns and 425 rows about it.
    #expect(try Reference.run("ref-50-cell-unknown", all(.unknown)).failure == nil)
    let beside = interlakenView.samplePoint(column: 99, row: 212)
    let half = overlay(interlakenView) { $0 == beside ? .sun : .unknown }
    #expect(try Reference.run("ref-50-cell-unknown", half).values.map(\.field) == ["centre_cell"])
  }

  @Test func anOverlayThatLeavesPartOfTheViewOutFails() throws {
    for lattice in [
      Lattice(columns: 199, rows: 425, centre: Self.interlaken),
      Lattice(columns: 200, rows: 424, centre: Self.interlaken),
      Lattice(columns: 100, rows: 213, cellPt: 4, centre: Self.interlaken),
    ] {
      #expect(try Reference.run("ref-55-sun", overlay(lattice) { _ in .sun }).values.map(\.field) == ["cells"])
    }
    // Smaller cells than the resolution's are allowed.
    let fine = Lattice(columns: 400, rows: 850, cellPt: 1, centre: Self.interlaken)
    #expect(try Reference.run("ref-55-sun", overlay(fine) { _ in .sun }).failure == nil)
  }

  @Test func anOverlayAtNightReadsNoTile() throws {
    let night = { (c: inout Calculations) in
      c.sunPosition = { _, _ in SunPosition(azimuth: 46.9, geometricElevation: -60) }
    }
    let run = { (reads: Bool) in
      try Reference.run("ref-64-z12") { c in
        night(&c)
        overlay(interlakenView, reads: reads) { _ in .shade }(&c)
      }
    }
    #expect(try run(false).failure == nil)
    #expect(try run(true).values.map(\.field) == ["shade5_tiles_only"])
  }

  /// `ref-65` asks for 99.5 % of the cells: on each side of it with a point state that is known.
  @Test func overlayAgreement() throws {
    let run = { (wrong: Int) in
      try Reference.run("ref-65") { c in
        let lattice = Lattice(columns: 200, rows: 425, centre: LatLon(lat: 46.5935, lon: 7.9091))
        c.lattice = { _ in lattice }
        c.sunPosition = { _, _ in SunPosition(azimuth: 215, geometricElevation: 12) }
        c.computeOverlay = { grid, _, _ in
          OverlayCells(
            grid: grid, states: (0..<85_000).map { $0 < wrong ? SunState.sun.rawValue : SunState.shade.rawValue })
        }
        c.traceHorizon = { _, _, towards in
          towards == 215...215.25 ? Horizon(lower: [], upper: nil, groundHeight: 0) : nil
        }
        c.sunState = { _, horizon in horizon == nil ? .unknown : .shade }
      }
    }
    #expect(try run(0).failure == nil)
    #expect(try run(425).failure == nil)
    #expect(try run(426).values.map(\.field) == ["min_point_agreement_percent"])
  }

  // MARK: coordinates and distances

  @Test func mapScale() throws {
    #expect(try Reference.run("ref-57") { _ in }.failure == nil)
    // 13.1 m per pt and 5.25 km, each within 1 %: the tighter end of each side decides.
    let field = { (scale: Double) in
      try Reference.run("ref-57") { $0.groundMetresPerPt = { _, _ in scale } }.values.map(\.field)
    }
    #expect(try field(13.1 * 0.99) == ["width_km"])
    #expect(try field(5.25 * 0.99 / 0.4) == [])
    #expect(try field(5.25 * 0.99 / 0.4 - 1e-6) == ["width_km"])
    #expect(try field(13.1 * 1.01) == [])
    #expect(try field(13.1 * 1.01 + 1e-6) == ["m_per_pt"])
    // 256 pt tiles.
    #expect(
      try !Reference.run("ref-57") { c in c.groundMetresPerPt = { Reference.metresPerPt(latitude: $0, zoom: $1 - 1) } }
        .passed)
  }

  @Test func theSwissGrid() throws {
    for name in ["ref-72", "ref-73-lv95"] {
      let (e, n) = name == "ref-72" ? (2_699_999.76, 1_099_999.97) : (2_632_479.47, 1_170_652.02)
      try edges(name, below: 0.01, above: 0.01, field: "e_m") { off in { $0.wgs84ToLV95 = { _ in (e + off, n) } } }
      try edges(name, below: 0.01, above: 0.01, field: "n_m") { off in { $0.wgs84ToLV95 = { _ in (e, n + off) } } }
    }
    let inside: @Sendable (LatLon) -> Bool = { p in (45.81...47.81).contains(p.lat) && (5.95...10.50).contains(p.lon) }
    #expect(try Reference.run("ref-76") { $0.isInLV95Area = inside }.failure == nil)
    let open = try Reference.run("ref-76") { $0.isInLV95Area = { inside($0) && $0.lat > 45.81 && $0.lat < 47.81 } }
    #expect(open.values.map(\.field) == ["defined[0]", "defined[1]"])

    try edges("ref-74", below: 0.00002, above: 0.00002, beyond: 1e-8, field: "lat") { off in
      { $0.lv95ToWGS84 = { _, _ in LatLon(lat: 46.04413 + off, lon: 8.7305) } }
    }
    try edges("ref-74", below: 0.00002, above: 0.00002, beyond: 1e-8, field: "lon") { off in
      { $0.lv95ToWGS84 = { _, _ in LatLon(lat: 46.04413, lon: 8.7305 + off) } }
    }
  }

  @Test func coordinateText() throws {
    let run = { (name: String, text: String) in try Reference.run(name) { $0.coordinatesText = { _, _ in text } }.passed
    }
    #expect(try run("ref-73-text", "2'632'479, 1'170'652"))
    #expect(try !run("ref-73-text", "2’632’479, 1’170’652"))
    #expect(try !run("ref-73-text", "2'632'480, 1'170'652"))
    #expect(try run("ref-77", "46°41′10.7″ N, 7°51′47.5″ E"))
    #expect(try !run("ref-77", "46°41'10.7\" N, 7°51'47.5\" E"))
    // The case's format reaches the app's code.
    #expect(
      try Reference.run("ref-77") { $0.coordinatesText = { $1 == .dms ? "46°41′10.7″ N, 7°51′47.5″ E" : "" } }.passed)
  }

  @Test func coordinateSearch() throws {
    let found = { (lat: Double, lon: Double) in
      { (c: inout Calculations) in
        c.parseCoordinates = { _ in TypedCoordinates(position: LatLon(lat: lat, lon: lon), title: "") }
      }
    }
    #expect(try Reference.run("ref-78", found(46.686306, 7.863194)).failure == nil)
    for off in [-0.00001, 0.00001] {
      #expect(try Reference.run("ref-78", found(46.686306 + off, 7.863194 + off)).passed)
      #expect(try !Reference.run("ref-78", found(46.686306 + 1.01 * off, 7.863194)).passed)
      #expect(try !Reference.run("ref-78", found(46.686306, 7.863194 + 1.01 * off)).passed)
    }
    #expect(
      try Reference.run("ref-78") { $0.parseCoordinates = { _ in nil } }.values.map(\.field) == [
        "positions[0]", "positions[1]",
      ])
  }

  @Test func distance() throws {
    let right = [16249.0, 1497]
    let run = { (off: Double) in
      try Reference.run("ref-80") { $0.distanceMetres = { right[$1.lat < 46.6 ? 0 : 1] + off } }
    }
    for off in [-1.0, 0, 1] { #expect(try run(off).failure == nil) }
    for off in [-1.000001, 1.000001] {
      #expect(try run(off).values.map(\.field) == ["distances_m[0]", "distances_m[1]"])
    }
    #expect(
      try Reference.run("ref-80") { $0.distanceMetres = { SyntheticTerrain.path(from: $0, to: $1).distance } }.passed)
  }
}
