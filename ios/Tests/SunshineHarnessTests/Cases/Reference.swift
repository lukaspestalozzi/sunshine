import Foundation
import SunshineCore

@testable import SunshineHarness

/// Calculations for the tests of the case runner: a second, slow and plain reading of the rules, with
/// nothing of the app's code in it. With them the approved cases on synthetic terrain and the
/// elevation cases pass, so the runner reads and compares them rightly; with a fault put into one of
/// them, they fail.
enum Reference {
  static let root = URL(filePath: #filePath).appending(path: "../../../../..").standardized
  static let hour: Int64 = 3_600_000

  /// The calculations that every test starts from.
  static func calculations(cornerPixels: Bool = false, refraction: Double = 0.13) -> Calculations {
    var c = Calculations()
    c.groundMetresPerPt = metresPerPt
    c.worldPt = { p, zoom in
      let (x, y) = mercator(p)
      return (x * 512 * exp2(zoom), y * 512 * exp2(zoom))
    }
    c.demPixel = { demPixel($0, $1, side: 512, corner: cornerPixels) }
    c.heightAt = { height($0, $1, $2, corner: cornerPixels) }
    c.altitude = { p, reader in abs(p.lat) > 85.0511287798 ? nil : height(p, 12, reader, corner: cornerPixels) }
    c.altitudeTiles = { p in
      abs(p.lat) > 85.0511287798 ? [] : corners(p, 12, side: 512, corner: false).keys.sorted { "\($0)" < "\($1)" }
    }
    c.heightBound = bound
    c.day = { date, zone in
      let clock = try? CaseClock(date: "\(date)", zone: zone.id)
      let start = (try? clock?.instant("00:00")) ?? Instant(ms: 0)
      return Day(date: date, start: start, end: (try? clock?.instant("24:00")) ?? start)
    }
    c.steps = { day, minutes in
      stride(from: day.start.ms, to: day.end.ms, by: minutes * 60_000).map { Instant(ms: $0) }
    }
    c.apparentElevation = { h in h > 0 ? h + 1.02 / tan((h + 10.3 / (h + 5.11)) * .pi / 180) / 60 : h }
    c.upperEdge = { h in (h > 0 ? h + 1.02 / tan((h + 10.3 / (h + 5.11)) * .pi / 180) / 60 : h) + 0.266 }
    c.traceHorizon = { trace($0, $1, $2, refraction: refraction) }
    c.horizonBounds = bounds
    let edge = c.upperEdge
    c.sunState = { sun, horizon in
      let edge = edge(sun.geometricElevation)
      guard edge > 0 else { return .shade }
      guard let horizon else { return .unknown }
      let (lower, upper) = bounds(horizon, sun.azimuth)
      return edge > upper ? .sun : edge <= lower ? .shade : .unknown
    }
    return c
  }

  static func metresPerPt(latitude: Double, zoom: Double) -> Double {
    2 * .pi * 6_371_000 * cos(latitude * .pi / 180) / (512 * exp2(zoom))
  }

  /// Web Mercator with the world 1 wide.
  static func mercator(_ p: LatLon) -> (x: Double, y: Double) {
    let phi = p.lat * .pi / 180
    return ((p.lon + 180) / 360, (1 - log(tan(phi) + 1 / cos(phi)) / .pi) / 2)
  }

  static func demPixel(_ p: LatLon, _ zoom: Int, side: Int, corner: Bool = false) -> (x: Double, y: Double) {
    let n = Double(side) * exp2(Double(zoom))
    let (x, y) = mercator(p)
    return (x * n - (corner ? 0 : 0.5), y * n - (corner ? 0 : 0.5))
  }

  /// The pixels around a position, by their tiles, with the weights of the bilinear interpolation.
  private static func corners(_ p: LatLon, _ zoom: Int, side: Int, corner: Bool) -> [TileKey: [(Int, Int, Double)]] {
    let (x, y) = demPixel(p, zoom, side: side, corner: corner)
    let (x0, y0) = (x.rounded(.down), y.rounded(.down))
    let across = side << zoom
    var out: [TileKey: [(Int, Int, Double)]] = [:]
    for (dx, wx) in [(0, 1 - (x - x0)), (1, x - x0)] {
      for (dy, wy) in [(0, 1 - (y - y0)), (1, y - y0)] {
        let column = ((Int(x0) + dx) % across + across) % across
        let row = Int(y0) + dy
        out[TileKey(z: zoom, x: column / side, y: row / side), default: []].append((column % side, row % side, wx * wy))
      }
    }
    return out
  }

  static func height(_ p: LatLon, _ zoom: Int, _ reader: any TerrainReader, corner: Bool = false) -> Double? {
    if let stated = reader as? any StatedTerrain { return stated.groundHeight(p, demZoom: zoom) }
    let side = (reader as? any SizedTiles)?.tileSize ?? 512
    var sum = 0.0
    for (key, pixels) in corners(p, zoom, side: side, corner: corner) {
      guard case .tile(let tile) = reader.heights(key) else { return nil }
      for (column, row, weight) in pixels { sum += weight * Double(tile.height(column: column, row: row)) }
    }
    return sum
  }

  static func bound(_ p: LatLon) -> Double {
    (35...72).contains(p.lat) && (-25...35).contains(p.lon) ? 4810 : 8849
  }

  static func destination(_ p: LatLon, _ bearing: Double, _ metres: Double) -> LatLon {
    let rad = Double.pi / 180
    let (lat, turn, d) = (p.lat * rad, bearing * rad, metres / 6_371_000)
    let to = asin(sin(lat) * cos(d) + cos(lat) * sin(d) * cos(turn))
    let lon = atan2(sin(turn) * sin(d) * cos(lat), cos(d) - sin(lat) * sin(to))
    return LatLon(lat: to / rad, lon: p.lon + lon / rad)
  }

  /// TERR-4 and TERR-5 by a plain march. Without `towards` only the azimuths that a case names are
  /// traced; the others stay at −90°.
  static func trace(_ p: LatLon, _ reader: any TerrainReader, _ towards: ClosedRange<Double>?, refraction k: Double)
    -> Horizon?
  {
    guard let eye = height(p, 14, reader) else { return nil }
    let azimuths: [Double] =
      towards.map { [$0.lowerBound, $0.upperBound] } ?? [90, 90.25, 180, 180.25, 270, 270.25, 310, 310.25]
    var lower = [Float](repeating: -90, count: 1440)
    var upper = lower
    var complete = true
    for azimuth in azimuths {
      var (most, gap) = (-90.0, -90.0)
      var d = 5.0
      while d <= 150_000 {
        let h = height(destination(p, azimuth, d), d < 1500 ? 14 : d < 6000 ? 12 : d < 25_000 ? 11 : 10, reader)
        let angle = atan(((h ?? bound(p)) - eye - d * d * (1 - k) / (2 * 6_371_000)) / d) * 180 / .pi
        if h == nil { gap = max(gap, angle) } else { most = max(most, angle) }
        d += min(60, max(5, d / 50))
      }
      let i = Int((azimuth * 4).rounded()) % 1440
      lower[i] = Float(most)
      upper[i] = Float(max(most, gap))
      if gap > most { complete = false }
    }
    return Horizon(lower: lower, upper: complete ? nil : upper, groundHeight: eye)
  }

  static func bounds(_ h: Horizon, _ azimuth: Double) -> (lower: Double, upper: Double) {
    let at = azimuth * 4
    let i = Int(at.rounded(.down)) % 1440
    let t = at - at.rounded(.down)
    let j = t == 0 ? i : (i + 1) % 1440
    let lower = Double(h.lower[i]) * (1 - t) + Double(h.lower[j]) * t
    guard let upper = h.upper, upper[i] > h.lower[i] || upper[j] > h.lower[j] else { return (lower, lower) }
    return (lower, Double(max(upper[i], upper[j])))
  }

  /// Runs an approved case with some calculations.
  static func run(_ name: String, _ calculations: Calculations) throws -> CaseResult {
    try CaseRunner(root: root, calculations: calculations, stubs: []).run(name)
  }

  /// Runs an approved case with the reference and one change of it.
  static func run(_ name: String, _ change: (inout Calculations) -> Void) throws -> CaseResult {
    var c = calculations()
    change(&c)
    return try run(name, c)
  }

  /// Runs a case that the test writes: everything from `rules` on, without `description` and `ref`.
  static func run(text: String, _ change: (inout Calculations) -> Void = { _ in }) throws -> CaseResult {
    var c = calculations()
    change(&c)
    let file = try CaseFile(name: "made", text: "ref = \"\"\ndescription = \"made\"\nrules = []\n\(text)")
    return try CaseRunner(root: root, calculations: c, stubs: []).run(file)
  }
}
