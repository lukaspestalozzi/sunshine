import Foundation

let earth = 6_371_000.0
/// 1 - k of EARTH-3, over twice the earth's radius: the drop of the line of sight is this times d².
let drop = (1 - 0.13) / (2 * earth)
/// The height that no terrain of the Alps passes (TERR-5).
let highest = 4810.0
private let degree = Double.pi / 180

public struct Place: Sendable {
  public let latitude, longitude: Double
  public init(_ latitude: Double, _ longitude: Double) {
    self.latitude = latitude
    self.longitude = longitude
  }

  /// The place in the unit square of Web Mercator.
  var unit: (u: Double, v: Double) {
    let phi = latitude * degree
    return ((longitude + 180) / 360, (1 - log(tan(phi) + 1 / cos(phi)) / .pi) / 2)
  }

  /// Along the great circle: `distance` in m towards `bearing` in degrees.
  func moved(_ distance: Double, _ bearing: Double) -> Place {
    let phi = latitude * degree
    let along = distance / earth
    let theta = bearing * degree
    let sine = sin(phi) * cos(along) + cos(phi) * sin(along) * cos(theta)
    let east = atan2(sin(theta) * sin(along) * cos(phi), cos(along) - sin(phi) * sine)
    return Place(asin(sine) / degree, longitude + east / degree)
  }
}

/// The zooms by distance (TERR-4), in m.
private let bands: [(from: Double, to: Double, zoom: Int)] = [
  (5, 1500, 14), (1500, 6000, 12), (6000, 25000, 11), (25000, 150_000, 10),
]

private func pixelSize(_ zoom: Int, _ latitude: Double) -> Double {
  2 * .pi * earth * cos(latitude * degree) / Double(512 << zoom)
}

/// The altitude at a place, at zoom 12 (TERR-3).
public func altitude(_ tiles: Tiles, _ place: Place) -> Double {
  var cursor = Cursor(tiles, zoom: 12)
  let at = place.unit
  return cursor.height(at.u, at.v)
}

/// The horizon in degrees at 1440 azimuths, by a march along each ray that ends where no terrain
/// can rise above it any more.
public func horizon(_ tiles: Tiles, _ place: Place, threads: Int) -> [Float] {
  let count = 1440
  var angles = [Float](repeating: 0, count: count)
  var near = Cursor(tiles, zoom: 14)
  let at = place.unit
  let eye = near.height(at.u, at.v)
  angles.withUnsafeMutableBufferPointer { buffer in
    let out = UncheckedBuffer(buffer.baseAddress!)
    let one = { @Sendable (part: Int) in
      var cursors = bands.map { Cursor(tiles, zoom: $0.zoom) }
      for index in stride(from: part, to: count, by: threads) {
        out.pointer[index] = Float(ray(&cursors, place, eye, Double(index) / 4))
      }
    }
    if threads == 1 { one(0) } else { DispatchQueue.concurrentPerform(iterations: threads, execute: one) }
  }
  return angles
}

private struct UncheckedBuffer: @unchecked Sendable {
  let pointer: UnsafeMutablePointer<Float>
  init(_ pointer: UnsafeMutablePointer<Float>) { self.pointer = pointer }
}

private func ray(_ cursors: inout [Cursor], _ place: Place, _ eye: Double, _ azimuth: Double) -> Double {
  var steepest = -Double.infinity
  for (index, band) in bands.enumerated() {
    let step = pixelSize(band.zoom, place.latitude)
    var distance = band.from
    var from = place.moved(distance, azimuth).unit
    // Exact places every 32 samples, straight between them.
    while distance < band.to {
      if (highest - eye) / distance - distance * drop < steepest { return atan(steepest) / degree }
      let to = place.moved(distance + 32 * step, azimuth).unit
      let du = (to.u - from.u) / 32
      let dv = (to.v - from.v) / 32
      for sample in 0..<32 {
        let d = distance + Double(sample) * step
        let height = cursors[index].height(from.u + Double(sample) * du, from.v + Double(sample) * dv)
        let slope = (height - eye) / d - d * drop
        if slope > steepest { steepest = slope }
      }
      distance += 32 * step
      from = to
    }
  }
  return atan(steepest) / degree
}

/// The sun at an instant: azimuth and the apparent elevation of its upper edge, in degrees (SKY-2).
public func sun(_ place: Place, _ unix: Double) -> (azimuth: Double, edge: Double) {
  let n = unix / 86400 - 10957.5
  let g = (357.528 + 0.9856003 * n) * degree
  let lambda = (280.460 + 0.9856474 * n + 1.915 * sin(g) + 0.020 * sin(2 * g)) * degree
  let tilt = (23.439 - 0.0000004 * n) * degree
  let ascension = atan2(cos(tilt) * sin(lambda), cos(lambda))
  let declination = asin(sin(tilt) * sin(lambda))
  let hour = (280.46061837 + 360.98564736629 * n + place.longitude) * degree - ascension
  let phi = place.latitude * degree
  let elevation = asin(sin(phi) * sin(declination) + cos(phi) * cos(declination) * cos(hour)) / degree
  let azimuth = atan2(
    -cos(declination) * sin(hour), sin(declination) * cos(phi) - cos(declination) * sin(phi) * cos(hour))
  let bent = elevation > 0 ? 1.02 / tan((elevation + 10.3 / (elevation + 5.11)) * degree) / 60 : 0
  let turned = azimuth / degree
  return (turned < 0 ? turned + 360 : turned, elevation + bent + 0.266)
}

/// The overlay of one instant over 400 x 850 pt at map zoom 12 around `place`, in cells of 2 pt:
/// true is sun. The terrain is swept in lines along the sun's azimuth, from far to near, and
/// each line carries the height of the shadow that reaches it.
public func overlay(_ tiles: Tiles, _ place: Place, azimuth: Double, edge: Double) -> [Bool] {
  let columns = 200
  let rows = 425
  let cell = 2 * 2 * .pi * earth * cos(place.latitude * degree) / Double(512 << 12)
  let slope = tan(edge * degree)
  let toSun = (east: sin(azimuth * degree), north: cos(azimuth * degree))
  let across = (east: toSun.north, north: -toSun.east)
  let halfWidth = Double(columns) / 2 * cell
  let halfHeight = Double(rows) / 2 * cell
  // How far the view reaches along the sun's azimuth and across it.
  let deep = abs(toSun.east) * halfWidth + abs(toSun.north) * halfHeight
  let wide = abs(across.east) * halfWidth + abs(across.north) * halfHeight
  let step = cell / 2
  let samples = Int(2 * deep / step) + 2
  let lines = Int(2 * wide / cell) + 2
  // Farther than this, the ray from the view's lowest ground (about 400 m) passes every summit.
  let reach = min(150_000, (highest - 400) / slope)
  var lit = [Bool](repeating: false, count: samples * lines)
  var cursors = bands.map { Cursor(tiles, zoom: $0.zoom) }
  for line in 0..<lines {
    let start = place.moved(Double(line) * cell - wide, azimuth + 90)
    var shadow = -Double.infinity
    // Beyond the view, by the zooms of the distance from its edge.
    for (index, band) in bands.enumerated().reversed() where band.from < reach {
      let size = pixelSize(band.zoom, place.latitude)
      var distance = min(band.to, reach)
      while distance > band.from {
        let next = max(band.from, distance - 32 * size)
        let far = start.moved(deep + distance, azimuth).unit
        let near = start.moved(deep + next, azimuth).unit
        let count = max(1, Int(((distance - next) / size).rounded()))
        for sample in 0..<count {
          let part = Double(sample) / Double(count)
          let along = deep + distance + (next - distance) * part
          let height =
            cursors[index].height(far.u + (near.u - far.u) * part, far.v + (near.v - far.v) * part)
            - along * along * drop
          // Terrain here shades what lies below the line from its top, down towards the view.
          if height - along * slope > shadow { shadow = height - along * slope }
        }
        distance = next
      }
    }
    // The view itself, from the sun's side.
    let far = start.moved(deep, azimuth).unit
    let near = start.moved(-deep, azimuth).unit
    for sample in 0..<samples {
      let part = Double(sample) / Double(samples - 1)
      let along = deep - 2 * deep * part
      let height =
        cursors[0].height(far.u + (near.u - far.u) * part, far.v + (near.v - far.v) * part) - along * along * drop
      let top = height - along * slope
      lit[line * samples + sample] = top >= shadow
      if top > shadow { shadow = top }
    }
  }
  var cells = [Bool](repeating: false, count: columns * rows)
  for row in 0..<rows {
    for column in 0..<columns {
      let east = (Double(column) + 0.5) * cell - halfWidth
      let north = halfHeight - (Double(row) + 0.5) * cell
      let along = east * toSun.east + north * toSun.north
      let side = east * across.east + north * across.north
      let line = min(lines - 1, max(0, Int(((side + wide) / cell).rounded())))
      let sample = min(samples - 1, max(0, Int(((deep - along) / (2 * deep) * Double(samples - 1)).rounded())))
      cells[row * columns + column] = lit[line * samples + sample]
    }
  }
  return cells
}

/// Every step of 5 min of 21 December 2025 in Interlaken (+01:00) at which the sun is up: the
/// share of the cells in sun, step by step.
public func overlayDay(_ tiles: Tiles, _ place: Place) -> [Double] {
  let midnight = 1_766_271_600.0
  var shares: [Double] = []
  for step in 0..<288 {
    let now = sun(place, midnight + Double(step) * 300)
    if now.edge <= 0 { continue }
    let cells = overlay(tiles, place, azimuth: now.azimuth, edge: now.edge)
    shares.append(Double(cells.filter { $0 }.count) / Double(cells.count))
  }
  return shares
}
