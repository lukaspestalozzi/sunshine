import Foundation
import SunshineCore

/// Synthetic terrain as step 21 states it (STEPS 4.3 and 6.3): a height for every position, or none.
/// Its distances and bearings are the harness's own, so that a fault in the app's cannot move the
/// terrain with it. Trust-critical (QA-8).
struct StatedTerrainShape: Sendable, Equatable {
  /// A part between two distances from the anchor, the nearer one included, within its azimuths.
  struct Area: Sendable, Equatable {
    var from: Double
    var to: Double
    var azimuths = Azimuths.all
  }

  /// Azimuths clockwise from one to another, both included.
  struct Azimuths: Sendable, Equatable {
    var from: Double
    /// How far the range turns clockwise, in degrees.
    var turn: Double

    static let all = Azimuths(from: 0, turn: 360)
    /// The azimuths of TERR-4's grid are so far apart.
    static let step = 0.25

    init(from: Double, turn: Double) {
      self.from = from
      self.turn = turn
    }
    init(from: Double, to: Double) { self.init(from: from, turn: Self.clockwise(from: from, to: to)) }

    /// `0°–359.75°` names every azimuth of the grid. It is the whole circle: the wedge of a quarter of
    /// a degree that would be left before north lies between two neighbours of the grid.
    var isCircle: Bool { turn >= 360 - Self.step }

    func holds(_ azimuth: Double) -> Bool { isCircle || Self.clockwise(from: from, to: azimuth) <= turn }

    /// The turn from one azimuth clockwise to another, in [0°, 360°).
    static func clockwise(from: Double, to: Double) -> Double {
      let turn = (to - from).truncatingRemainder(dividingBy: 360)
      return turn < 0 ? turn + 360 : turn
    }
  }

  enum Height: Sendable, Equatable {
    case absolute(Double)
    case aboveTheGround(Double)
    /// Seen from the anchor's ground at this elevation angle.
    case at(angle: Double)
  }
  struct Sector: Sendable, Equatable {
    var area: Area
    var height: Height
  }
  /// Between two distances north of the anchor, the southern one included, at every longitude.
  struct Band: Sendable, Equatable {
    var from: Double
    var to: Double
    var height: Double
  }

  var anchor: LatLon
  /// The height within 5 m of the anchor.
  var ground = 500.0
  /// The height where no other part has one; nil: the ground's.
  var plain: Double?
  var gaps: [Area] = []
  var sectors: [Sector] = []
  var bands: [Band] = []

  static let groundRadius = 5.0
  /// R and k of EARTH-3.
  static let earthRadius = 6_371_000.0
  static let refraction = 0.13

  init(anchor: LatLon) { self.anchor = anchor }

  /// The height at a position; nil where there is none. Of the parts that hold it the first one
  /// decides: no heights, the ground, a sector, a band, the plain.
  func height(at p: LatLon) -> Double? {
    let (distance, azimuth) = Self.path(from: anchor, to: p)
    if gaps.contains(where: { $0.holds(distance, azimuth) }) { return nil }
    if distance <= Self.groundRadius { return ground }
    if let sector = sectors.first(where: { $0.area.holds(distance, azimuth) }) {
      return height(of: sector, at: distance)
    }
    return heightOutsideSectors(lat: p.lat)
  }

  func height(of sector: Sector, at d: Double) -> Double {
    switch sector.height {
    case .absolute(let height): height
    case .aboveTheGround(let height): ground + height
    case .at(let angle): ground + d * tan(angle * .pi / 180) + d * d * (1 - Self.refraction) / (2 * Self.earthRadius)
    }
  }

  /// A band's height or the plain's: the same at every longitude.
  func heightOutsideSectors(lat: Double) -> Double {
    let north = (lat - anchor.lat) * .pi / 180 * Self.earthRadius
    return bands.first { $0.from <= north && north < $0.to }?.height ?? plain ?? ground
  }

  /// The great-circle distance in metres and the initial bearing in degrees.
  static func path(from a: LatLon, to b: LatLon) -> (distance: Double, azimuth: Double) {
    Meridian(of: a).path(to: Parallel(b.lat, from: a.lat), Turned(b.lon, from: a.lon))
  }
}

extension StatedTerrainShape.Area {
  func holds(_ distance: Double, _ azimuth: Double) -> Bool {
    from <= distance && distance < to && azimuths.holds(azimuth)
  }
}

/// The parts of a great circle that depend on one of its three values alone: a tile has them once for
/// each row and each column.
struct Meridian {
  let sine, cosine: Double
  init(of anchor: LatLon) { (sine, cosine) = (sin(anchor.lat * .pi / 180), cos(anchor.lat * .pi / 180)) }

  func distance(to row: Parallel, _ column: Turned) -> Double {
    let h = row.haversine + cosine * row.cosine * column.haversine
    return 2 * StatedTerrainShape.earthRadius * asin(min(1, h.squareRoot()))
  }
  func azimuth(to row: Parallel, _ column: Turned) -> Double {
    let east = column.sine * row.cosine
    let azimuth = atan2(east, cosine * row.sine - sine * row.cosine * column.cosine) * 180 / .pi
    return azimuth < 0 ? azimuth + 360 : azimuth
  }
  func path(to row: Parallel, _ column: Turned) -> (distance: Double, azimuth: Double) {
    (distance(to: row, column), azimuth(to: row, column))
  }
}
struct Parallel {
  let sine, cosine, haversine: Double
  init(_ lat: Double, from anchor: Double) {
    (sine, cosine) = (sin(lat * .pi / 180), cos(lat * .pi / 180))
    let half = sin((lat - anchor) * .pi / 360)
    haversine = half * half
  }
}
struct Turned {
  let sine, cosine, haversine: Double
  init(_ lon: Double, from anchor: Double) {
    (sine, cosine) = (sin((lon - anchor) * .pi / 180), cos((lon - anchor) * .pi / 180))
    let half = sin((lon - anchor) * .pi / 360)
    haversine = half * half
  }
}

/// A part of the Mercator map between two parallels and two meridians, its edges included: a tile, or
/// a part of one. The numbers are shares of the world, y to the south (TERR-1).
struct MapSquare {
  var x, y, side: Double

  init(x: Double, y: Double, side: Double) {
    self.x = x
    self.y = y
    self.side = side
  }
  init(_ key: TileKey) {
    let side = exp2(-Double(key.z))
    self.init(x: Double(key.x) * side, y: Double(key.y) * side, side: side)
  }

  static func lon(_ x: Double) -> Double { x * 360 - 180 }
  static func lat(_ y: Double) -> Double { atan(sinh(.pi * (1 - 2 * y))) * 180 / .pi }
  /// A point of the square by its shares of the side.
  func point(_ u: Double, _ v: Double) -> LatLon { LatLon(lat: Self.lat(y + v * side), lon: Self.lon(x + u * side)) }
  var corners: [LatLon] { [point(0, 0), point(1, 0), point(0, 1), point(1, 1)] }
  var quarters: [MapSquare] {
    [(0, 0), (1, 0), (0, 1), (1, 1)].map { MapSquare(x: x + $0.0 * side / 2, y: y + $0.1 * side / 2, side: side / 2) }
  }
}

extension StatedTerrainShape {
  /// Whether the square and the area have a position in common. `depth` 0 answers yes where only a
  /// closer look could tell; each step halves the square, so that 12 of them tell to an eighth of a
  /// tile's pixel.
  func touch(_ square: MapSquare, _ area: Area, depth: Int) -> Bool {
    let centre = square.point(0.5, 0.5)
    let (distance, azimuth) = Self.path(from: anchor, to: centre)
    if area.holds(distance, azimuth) { return true }
    // The farthest points from the centre are corners, but not of squares as large as a continent.
    if square.side <= 1.0 / 16 {
      // The corners' distance from the centre, and what the numbers may be off by.
      let radius = (square.corners.map { Self.path(from: centre, to: $0).distance }.max() ?? 0) * 1.001 + 0.001
      if distance + radius < area.from || distance - radius >= area.to { return false }
      if !area.azimuths.isCircle, distance > radius, distance < 9_000_000 {
        // The circle around the centre, as wide as it is seen from the anchor.
        let half = asin(min(1, sin(radius / Self.earthRadius) / sin(distance / Self.earthRadius))) * 180 / .pi
        let turn = Azimuths.clockwise(from: area.azimuths.from, to: azimuth)
        if turn > area.azimuths.turn + half, turn < 360 - half { return false }
      }
    }
    for corner in square.corners {
      let (distance, azimuth) = Self.path(from: anchor, to: corner)
      if area.holds(distance, azimuth) { return true }
    }
    return depth == 0 || square.quarters.contains { touch($0, area, depth: depth - 1) }
  }
}
