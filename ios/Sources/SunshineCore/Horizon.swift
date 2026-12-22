// The horizon of a position (TERR-4, TERR-5).
//
// Each azimuth is a ray along a great circle. Between two pixel centres the terrain is the bilinear
// interpolation of TERR-1, so along a ray it is a quadratic in the distance inside every square of
// four centres: the walk goes from square to square and takes the exact maximum of each, instead of
// sampling. A ray ends where terrain at the height bound could not rise above its angle any more.
import Foundation

/// The angle of the terrain in 1440 directions: 0°, 0.25°, … from north, clockwise.
public struct Horizon: Sendable, Hashable {
  public static let azimuths = 1440

  /// Degrees; the lower bounds where data was missing. −90° where no terrain is known.
  public var lower: [Float]
  /// The upper bounds; nil when the horizon is complete.
  public var upper: [Float]?
  /// Metres.
  public var groundHeight: Double

  public init(lower: [Float], upper: [Float]? = nil, groundHeight: Double) {
    self.lower = lower
    self.upper = upper
    self.groundHeight = groundHeight
  }
}

/// Traces the horizon, or only the azimuths of `towards`. nil: no ground height, or cancelled.
///
/// `towards` is a range of degrees, which may go past 360° or below 0°. The grid azimuths that a
/// direction in it lies between are traced; every other one has the bounds −90° and 90°, so that
/// the horizons of several ranges join into one by the larger lower and the smaller upper bound.
public func traceHorizon(
  at p: LatLon, _ reader: any TerrainReader, towards azimuths: ClosedRange<Double>?, cancel: CancelFlag
) -> Horizon? {
  guard isOnMap(p), !cancel.isCancelled else { return nil }
  let stated = reader as? any StatedTerrain
  let tiles = TerrainTiles(reader)
  let eyeZoom = DistanceBand.all[0].zoom
  let ground =
    if let stated { stated.groundHeight(p, demZoom: eyeZoom) } else { tiles.height(p, zoom: eyeZoom, cancel: cancel) }
  guard let ground else { return nil }

  let sight = Sight(eye: ground, bound: heightBound(at: p))
  let trace = HorizonTrace(at: p, sight: sight, tiles: tiles)
  var rays = gridAzimuths(azimuths).map { Ray(azimuth: $0) }
  var active = Array(rays.indices)
  while !active.isEmpty {
    // Every ray goes on until it needs a tile that was not read yet; then all of these tiles are
    // read together. So only tiles that a ray really reaches are asked for (PRIN-4).
    var waiting: [Int] = []
    for n in active {
      if cancel.isCancelled { return nil }
      if let stated {
        trace.follow(&rays[n], over: stated)
      } else if !trace.follow(&rays[n]) {
        waiting.append(n)
      }
    }
    active = waiting
    if !active.isEmpty { tiles.load(cancel: cancel) }
  }

  var lower = [Float](repeating: -90, count: Horizon.azimuths)
  var upper = [Float](repeating: 90, count: Horizon.azimuths)
  for ray in rays {
    lower[ray.azimuth] = degrees(ray.highest)
    upper[ray.azimuth] = degrees(max(ray.highest, ray.possible))
  }
  return Horizon(lower: lower, upper: upper == lower ? nil : upper, groundHeight: ground)
}

/// The bounds of the angle in any direction, between the grid's azimuths.
public func horizonBounds(_ h: Horizon, azimuth: Double) -> (lower: Double, upper: Double) {
  let place = azimuth / gridStep
  let before = place.rounded(.down)
  let share = place - before
  let a = gridIndex(Int(before))
  let first = (lower: Double(h.lower[a]), upper: Double(h.upper?[a] ?? h.lower[a]))
  if share == 0 { return first }
  let b = gridIndex(Int(before) + 1)
  let second = (lower: Double(h.lower[b]), upper: Double(h.upper?[b] ?? h.lower[b]))
  let lower = first.lower + (second.lower - first.lower) * share
  // TERR-5: complete only between two complete azimuths.
  let complete = first.upper <= first.lower && second.upper <= second.lower
  return (lower, complete ? lower : max(first.upper, second.upper))
}

/// The degrees between two grid azimuths.
private let gridStep = 360 / Double(Horizon.azimuths)

private func gridIndex(_ n: Int) -> Int { n - floorDivided(n, by: Horizon.azimuths) * Horizon.azimuths }

/// The grid azimuths around every direction of a range, each once.
private func gridAzimuths(_ range: ClosedRange<Double>?) -> [Int] {
  guard let range, range.upperBound - range.lowerBound < 360 - gridStep else { return Array(0..<Horizon.azimuths) }
  let first = Int((range.lowerBound / gridStep).rounded(.down))
  let last = Int((range.upperBound / gridStep).rounded(.up))
  return (first...last).prefix(Horizon.azimuths).map(gridIndex)
}

private func degrees(_ tangent: Double) -> Float { Float(atan(tangent) * 180 / .pi) }

/// TERR-4: the terrain at a distance is read at this zoom; the overlay reads it the same way.
struct DistanceBand {
  /// Metres.
  let from: Double
  let to: Double
  let zoom: Int

  static let all = [
    DistanceBand(from: 5, to: 1500, zoom: 14),
    DistanceBand(from: 1500, to: 6000, zoom: 12),
    DistanceBand(from: 6000, to: 25000, zoom: 11),
    DistanceBand(from: 25000, to: 150_000, zoom: 10),
  ]
}

/// The line of sight from the ground at a position. Angles are given by their tangent
/// (h − eye − drop · d²) / d, TERR-4's.
private struct Sight {
  let eye: Double
  /// H of TERR-5.
  let bound: Double
  /// The drop of the line of sight over a distance d is `drop` · d² (EARTH-3).
  let drop = (1 - Earth.refraction) / (2 * Earth.radius)

  func tangent(_ height: Double, at d: Double) -> Double { (height - eye) / d - drop * d }

  /// The height that appears at a tangent.
  @inline(__always) func height(_ tangent: Double, at d: Double) -> Double { eye + d * (tangent + drop * d) }

  /// The largest tangent that terrain at the height bound could reach between two distances.
  func possible(from a: Double, to b: Double) -> Double {
    if bound >= eye { return tangent(bound, at: a) }
    // Seen from above the bound, it rises towards the distance where the earth's curve takes over.
    return tangent(bound, at: min(max(((eye - bound) / drop).squareRoot(), a), b))
  }
}

/// What is known of one azimuth so far.
private struct Ray {
  let azimuth: Int
  /// The next of the trace's stretches.
  var stretch = 0
  /// The largest tangent of the known terrain.
  var highest = -Double.infinity
  /// The largest tangent that terrain in the gaps could reach.
  var possible = -Double.infinity
}

/// The rays of one position. They share their distances and their tiles.
private struct HorizonTrace {
  /// A part of every ray, short enough that the great circle is a straight line in the pixels of its
  /// zoom: it leaves that line by less than 0.01 px.
  private struct Stretch {
    let zoom: Int
    let from: Turn
    let to: Turn
  }

  /// A distance as an angle at the earth's centre.
  private struct Turn {
    let metres: Double
    let sine: Double
    let cosine: Double

    init(_ d: Double) {
      metres = d
      (sine, cosine) = (sin(d / Earth.radius), cos(d / Earth.radius))
    }
  }

  private static let pixelsPerStretch = 64.0

  private let place: LatLon
  private let sight: Sight
  private let tiles: TerrainTiles
  private let stretches: [Stretch]
  private let end: Double
  private let sinLat: Double
  private let cosLat: Double

  init(at p: LatLon, sight: Sight, tiles: TerrainTiles) {
    place = p
    self.sight = sight
    self.tiles = tiles
    (sinLat, cosLat) = (sin(p.lat * .pi / 180), cos(p.lat * .pi / 180))
    let around = 2 * Double.pi * Earth.radius * cosLat
    stretches = DistanceBand.all.flatMap { band -> [Stretch] in
      let length = Self.pixelsPerStretch * around / Double(ElevationTile.side << band.zoom)
      let count = Int(((band.to - band.from) / length).rounded(.up))
      let turns = (0...count).map { n in
        Turn(n == count ? band.to : band.from + (band.to - band.from) * Double(n) / Double(count))
      }
      return zip(turns, turns.dropFirst()).map { Stretch(zoom: band.zoom, from: $0, to: $1) }
    }
    end = DistanceBand.all.last?.to ?? 0
  }

  // MARK: The great circle

  /// The point of the great circle at a distance: the turn in longitude in radians, and the sine of
  /// the latitude.
  private func point(_ turn: Turn, sinAzimuth: Double, cosAzimuth: Double) -> (turnEast: Double, sinLat: Double) {
    let north = turn.sine * cosAzimuth
    return (
      atan2(turn.sine * sinAzimuth, turn.cosine * cosLat - north * sinLat),
      turn.cosine * sinLat + north * cosLat
    )
  }

  private func direction(_ ray: Ray) -> (sin: Double, cos: Double) {
    let a = Double(ray.azimuth) * gridStep * .pi / 180
    return (sin(a), cos(a))
  }

  // MARK: Over tiles

  /// Follows a ray to its end. false: it waits for tiles and goes on from its stretch.
  func follow(_ ray: inout Ray) -> Bool {
    let (sinA, cosA) = direction(ray)
    var zoom = -1
    var grid = tiles.grid(zoom: 0)
    var start = 0.0
    var entry = (x: 0.0, y: 0.0)
    while ray.stretch < stretches.count {
      let stretch = stretches[ray.stretch]
      if sight.possible(from: stretch.from.metres, to: end) <= ray.highest { return true }
      let pixel = { (turn: Turn) -> (x: Double, y: Double) in
        let at = point(turn, sinAzimuth: sinA, cosAzimuth: cosA)
        return (start + at.turnEast / (2 * .pi) * Double(grid.side), grid.y(atanhOfSine: atanh(at.sinLat)))
      }
      if stretch.zoom != zoom {
        zoom = stretch.zoom
        grid = tiles.grid(zoom: zoom)
        start = grid.pixel(place).x
        entry = pixel(stretch.from)
      }
      let exit = pixel(stretch.to)
      var walk = SquareWalk(from: entry, at: stretch.from.metres, to: exit, at: stretch.to.metres)
      switch cross(&walk, grid, &ray) {
      case .reachedEnd: break
      case .nothingHigher: return true
      case .waits: return false
      }
      entry = exit
      ray.stretch += 1
    }
    return true
  }

  private enum Crossing {
    case reachedEnd
    /// Nothing further along the ray can rise above its angle.
    case nothingHigher
    case waits
  }

  private func cross(_ walk: inout SquareWalk, _ grid: PixelGrid, _ ray: inout Ray) -> Crossing {
    let size = grid.tileSize
    while true {
      let left = floorDivided(walk.column, by: size) * size
      let top = floorDivided(walk.row, by: size) * size
      let inTile =
        walk.column - left < size - 1 && walk.row - top < size - 1 && walk.row >= 0 && walk.row < grid.side
      if inTile {
        switch tiles.whole(grid.tile(column: walk.column, row: walk.row)) {
        case .tile(let tile):
          let stop = tile.heights.withUnsafeBufferPointer {
            walk.cross($0, size: size, left: left, top: top, sight, &ray.highest)
          }
          switch stop {
          case .reachedEnd: return .reachedEnd
          case .leftTile: continue
          case .unknownHeight: break
          }
        case .missing:
          let from = walk.distance
          let atEnd = walk.skip(size: size, left: left, top: top)
          ray.possible = max(ray.possible, sight.possible(from: from, to: walk.distance))
          if atEnd { return .reachedEnd }
          continue
        case .absent: return waits(ray, at: walk.distance)
        }
      }
      // One square whose four centres lie in several tiles.
      let (a, b) = (walk.distance, walk.exit)
      // A square that the ray only touches at a corner says nothing that its neighbours do not.
      if b - a > SquareWalk.touch {
        switch square(walk, grid) {
        case .known(let square): square.raise(&ray.highest, walk, from: a, to: b, sight)
        case .missing: ray.possible = max(ray.possible, sight.possible(from: a, to: b))
        case .absent: return waits(ray, at: a)
        }
      }
      if walk.advance() { return .reachedEnd }
    }
  }

  /// A tile that nothing depends on any more is not asked for.
  private func waits(_ ray: Ray, at d: Double) -> Crossing {
    sight.possible(from: d, to: end) <= ray.highest ? .nothingHigher : .waits
  }

  private enum Corners {
    case known(Square)
    case missing
    case absent
  }

  private func square(_ walk: SquareWalk, _ grid: PixelGrid) -> Corners {
    // Beyond the map's edge elevation is unknown (EARTH-2).
    guard walk.row >= -1, walk.row < grid.side else { return .missing }
    var heights = (0.0, 0.0, 0.0, 0.0)
    var absent = false
    let read = { (dx: Int, dy: Int, into: inout Double) -> Bool in
      switch tiles.pixel(zoom: grid.zoom, column: walk.column + dx, row: walk.row + dy) {
      case .metres(let h): into = h
      case .missing: return false
      case .absent: absent = true
      }
      return true
    }
    guard read(0, 0, &heights.0), read(1, 0, &heights.1), read(0, 1, &heights.2), read(1, 1, &heights.3) else {
      return .missing
    }
    return absent ? .absent : .known(Square(heights.0, heights.1, heights.2, heights.3))
  }

  // MARK: Over stated terrain

  /// The same ray over terrain that is a function of the position: a height per pixel of the
  /// distance's zoom at least.
  func follow(_ ray: inout Ray, over terrain: any StatedTerrain) {
    let (sinA, cosA) = direction(ray)
    let position = { (turn: Turn) -> LatLon in
      let at = point(turn, sinAzimuth: sinA, cosAzimuth: cosA)
      return LatLon(lat: asin(at.sinLat) * 180 / .pi, lon: place.lon + at.turnEast * 180 / .pi)
    }
    for stretch in stretches {
      if sight.possible(from: stretch.from.metres, to: end) <= ray.highest { return }
      let (from, to) = (stretch.from.metres, stretch.to.metres)
      let (a, b) = (position(stretch.from), position(stretch.to))
      for n in 0...Int(Self.pixelsPerStretch) {
        let share = Double(n) / Self.pixelsPerStretch
        let d = from + (to - from) * share
        var p = LatLon(lat: a.lat + (b.lat - a.lat) * share, lon: a.lon + (b.lon - a.lon) * share)
        if p.lon > 180 { p.lon -= 360 } else if p.lon < -180 { p.lon += 360 }
        if isOnMap(p), let h = terrain.groundHeight(p, demZoom: stretch.zoom) {
          ray.highest = max(ray.highest, sight.tangent(h, at: d))
        } else {
          // The gap may begin right after the sample before and end right before the next one.
          let step = (to - from) / Self.pixelsPerStretch
          ray.possible = max(ray.possible, sight.possible(from: max(from, d - step), to: min(to, d + step)))
        }
      }
    }
  }
}

/// The heights at the four pixel centres of a square, in metres.
private struct Square {
  private let northWest: Double
  /// The rises to the east and to the south, and what the south-east centre has beyond both.
  private let east: Double
  private let south: Double
  private let twist: Double

  init(_ northWest: Double, _ northEast: Double, _ southWest: Double, _ southEast: Double) {
    self.northWest = northWest
    east = northEast - northWest
    south = southWest - northWest
    twist = southEast - northEast - southWest + northWest
  }

  /// Raises `highest` to the largest tangent of the terrain between two distances in the square.
  @inline(never)
  func raise(_ highest: inout Double, _ walk: SquareWalk, from a: Double, to b: Double, _ sight: Sight) {
    let first = height(walk, at: a)
    let second = height(walk, at: b)
    highest = max(highest, sight.tangent(first, at: a), sight.tangent(second, at: b))
    // In between the height is the quadratic first + slope · (d − a) + bend · (d − a)(d − b), and
    // the tangent rest / d + … + (bend − drop) · d has a maximum where both ends are negative.
    let bend = twist * walk.perMetre.x * walk.perMetre.y
    guard bend < sight.drop, b - a > SquareWalk.touch else { return }
    let slope = (second - first) / (b - a)
    let rest = first - slope * a + bend * a * b - sight.eye
    guard rest < 0 else { return }
    let d = (rest / (bend - sight.drop)).squareRoot()
    if d > a, d < b { highest = max(highest, rest / d + slope - bend * (a + b) + (bend - sight.drop) * d) }
  }

  private func height(_ walk: SquareWalk, at d: Double) -> Double {
    let (x, y) = walk.placeInSquare(at: d)
    return northWest + east * x + south * y + twist * x * y
  }
}

/// A straight line through the pixels, square by square; a square lies between four pixel centres
/// and is named by its north-western one. Places on the line are given by their distance.
private struct SquareWalk {
  /// Metres on the line that count as nothing: rounding.
  static let touch = 1e-6

  private(set) var column: Int
  private(set) var row: Int
  /// Where the line enters the square.
  private(set) var distance: Double
  /// Where it meets the next line between columns, and between rows.
  private var nextColumn: Double
  private var nextRow: Double

  let perMetre: (x: Double, y: Double)
  private let start: (x: Double, y: Double)
  private let startDistance: Double
  private let end: Double
  private let lastSquare: (column: Int, row: Int)

  init(from p: (x: Double, y: Double), at a: Double, to q: (x: Double, y: Double), at b: Double) {
    start = p
    startDistance = a
    distance = a
    end = b
    perMetre = ((q.x - p.x) / (b - a), (q.y - p.y) / (b - a))
    let (left, top) = (p.x.rounded(.down), p.y.rounded(.down))
    (column, row) = (Int(left), Int(top))
    lastSquare = (Int(q.x.rounded(.down)), Int(q.y.rounded(.down)))
    // The metres to the first line on the way; never, on a line that keeps its column or row.
    let ahead = { (at: Double, low: Double, perMetre: Double) -> Double in
      if perMetre == 0 { return .infinity }
      return a + (perMetre > 0 ? low + 1 - at : low - at) / perMetre
    }
    nextColumn = ahead(p.x, left, perMetre.x)
    nextRow = ahead(p.y, top, perMetre.y)
  }

  /// Where the line leaves the square, or ends in it.
  var exit: Double { min(nextColumn, nextRow, end) }

  func placeInSquare(at d: Double) -> (x: Double, y: Double) {
    (
      start.x + (d - startDistance) * perMetre.x - Double(column),
      start.y + (d - startDistance) * perMetre.y - Double(row)
    )
  }

  /// Goes to the next square; true at the line's end.
  mutating func advance() -> Bool {
    distance = exit
    if distance >= end { return true }
    if nextColumn <= nextRow {
      column += perMetre.x > 0 ? 1 : -1
      nextColumn += abs(1 / perMetre.x)
    } else {
      row += perMetre.y > 0 ? 1 : -1
      nextRow += abs(1 / perMetre.y)
    }
    return false
  }

  /// Goes through the squares that lie wholly in a tile without looking at them; true at the end.
  mutating func skip(size: Int, left: Int, top: Int) -> Bool {
    let inside = { (column: Int, row: Int) in
      (left..<left + size - 1).contains(column) && (top..<top + size - 1).contains(row)
    }
    if inside(lastSquare.column, lastSquare.row) {
      distance = end
      return true
    }
    while inside(column, row) {
      if advance() { return true }
    }
    return false
  }

  enum Stop {
    case reachedEnd
    case leftTile
    /// The square needs the height of a pixel that is NaN.
    case unknownHeight
  }

  /// Goes through the squares that lie wholly in a tile and raises `highest` to the largest tangent
  /// in them. This is the loop where a horizon spends its time. A square that lies under the line of
  /// sight is passed after four comparisons; the line of sight is a little curved downwards between
  /// the ends of a square, at most 0.2 mm in one of zoom 10, and `Float` rounds it: hence the margin.
  mutating func cross(
    _ heights: UnsafeBufferPointer<Float>, size: Int, left: Int, top: Int, _ sight: Sight, _ highest: inout Double
  ) -> Stop {
    let margin = 0.001
    let inside = UInt(size - 1)
    let columnStep = perMetre.x > 0 ? 1 : -1
    let rowStep = perMetre.y > 0 ? 1 : -1
    let columnMetres = abs(1 / perMetre.x)
    let rowMetres = abs(1 / perMetre.y)
    var best = highest
    var a = distance
    var sightAtA = sight.height(best, at: a)
    var (i, j) = (column - left, row - top)
    var (toColumn, toRow) = (nextColumn, nextRow)
    var stop = Stop.leftTile
    while true {
      let sideways = toColumn <= toRow
      let next = sideways ? toColumn : toRow
      let b = next < end ? next : end
      var sightAtB = sight.height(best, at: b)
      let limit = Float((sightAtA < sightAtB ? sightAtA : sightAtB) - margin)
      let p = j * size + i
      let (h0, h1, h2, h3) = (heights[p], heights[p + 1], heights[p + size], heights[p + size + 1])
      if !(h0 <= limit && h1 <= limit && h2 <= limit && h3 <= limit) {
        (column, row) = (i + left, j + top)
        if (h0 + h1 + h2 + h3).isNaN {
          stop = .unknownHeight
          break
        }
        Square(Double(h0), Double(h1), Double(h2), Double(h3)).raise(&best, self, from: a, to: b, sight)
        sightAtB = sight.height(best, at: b)
      }
      a = b
      if next >= end {
        stop = .reachedEnd
        break
      }
      sightAtA = sightAtB
      if sideways {
        i += columnStep
        toColumn += columnMetres
        if UInt(bitPattern: i) >= inside { break }
      } else {
        j += rowStep
        toRow += rowMetres
        if UInt(bitPattern: j) >= inside { break }
      }
    }
    highest = best
    (column, row) = (i + left, j + top)
    (distance, nextColumn, nextRow) = (a, toColumn, toRow)
    return stop
  }
}
