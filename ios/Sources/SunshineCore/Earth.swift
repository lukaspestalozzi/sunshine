// Positions, the map's projection and distances (EARTH-1 to EARTH-6).
import Foundation

/// The constants of the earth and the map.
public enum Earth {
  /// Metres.
  public static let radius = 6_371_000.0
  /// The share of the earth's curvature that refraction takes back.
  public static let refraction = 0.13
  /// The map's limit in degrees, north and south.
  public static let latitudeLimit = 85.0511287798
}

private func radians(_ degrees: Double) -> Double { degrees * .pi / 180 }
private func degrees(_ radians: Double) -> Double { radians * 180 / .pi }

/// A longitude within ±180°; one that lies there already stays as it is.
private func wrapped(longitude: Double) -> Double {
  abs(longitude) <= 180 ? longitude : longitude - 360 * ((longitude + 180) / 360).rounded(.down)
}

// MARK: The map

/// The nearest position on the map: the latitude within the limit, the longitude within ±180°.
public func clampToMap(_ p: LatLon) -> LatLon {
  LatLon(lat: min(max(p.lat, -Earth.latitudeLimit), Earth.latitudeLimit), lon: wrapped(longitude: p.lon))
}

/// The width of the Mercator world in pt at a map zoom (EARTH-4), and in pixels at a DEM zoom (TERR-1).
private func worldSize(zoom: Double) -> Double { 512 * exp2(zoom) }

/// The metres on the ground that 1 pt of the map covers at a latitude.
public func groundMetresPerPt(latitude: Double, mapZoom: Double) -> Double {
  2 * .pi * Earth.radius * cos(radians(latitude)) / worldSize(zoom: mapZoom)
}

/// The zoom of the map tiles for a map zoom: `min(17, z + 1 rounded half up)`.
public func mapTileZoom(forMapZoom z: Double) -> Int { min(17, Int((z + 1.5).rounded(.down))) }

/// A position on a Mercator world of size 1. `asinh(tan φ)` is `ln(tan φ + 1 / cos φ)`, without the
/// difference of two nearly equal numbers that the logarithm takes in the south.
private func unitWorld(_ p: LatLon) -> (x: Double, y: Double) {
  ((p.lon + 180) / 360, (1 - asinh(tan(radians(p.lat))) / .pi) / 2)
}

/// A position on the Mercator world, which is 512 · 2^z pt wide; x to the east, y to the south.
public func worldPt(_ p: LatLon, mapZoom: Double) -> (x: Double, y: Double) {
  let size = worldSize(zoom: mapZoom)
  let unit = unitWorld(p)
  return (unit.x * size, unit.y * size)
}

/// The position at a point of the Mercator world. A point beside the world gives a longitude beyond
/// ±180° or a latitude beyond the limit; `clampToMap` puts it on the map.
public func latLon(worldPtX: Double, y: Double, mapZoom: Double) -> LatLon {
  let size = worldSize(zoom: mapZoom)
  return LatLon(lat: degrees(atan(sinh(.pi * (1 - 2 * y / size)))), lon: worldPtX / size * 360 - 180)
}

/// A position in pixels of the elevation tiles of a zoom, by TERR-1's pixel centres.
public func demPixel(_ p: LatLon, demZoom: Int) -> (x: Double, y: Double) {
  let size = worldSize(zoom: Double(demZoom))
  let unit = unitWorld(p)
  return (unit.x * size - 0.5, unit.y * size - 0.5)
}

// MARK: Great circles on the sphere of EARTH-3

/// The great-circle distance.
public func distanceMetres(_ a: LatLon, _ b: LatLon) -> Double {
  let sinLat = sin(radians(b.lat - a.lat) / 2)
  let sinLon = sin(radians(b.lon - a.lon) / 2)
  // The haversine formula: exact for near points, and `min` for opposite ones.
  let h = min(1, sinLat * sinLat + cos(radians(a.lat)) * cos(radians(b.lat)) * sinLon * sinLon)
  return 2 * Earth.radius * atan2(h.squareRoot(), (1 - h).squareRoot())
}

/// The position that lies so many metres away along a great circle.
public func destination(from p: LatLon, bearingDegrees: Double, metres: Double) -> LatLon {
  let lat = radians(p.lat)
  let bearing = radians(bearingDegrees)
  let angle = metres / Earth.radius
  // The end as a vector: towards the start's meridian, to the east of it, and to the north pole.
  let meridian = cos(angle) * cos(lat) - sin(angle) * cos(bearing) * sin(lat)
  let east = sin(angle) * sin(bearing)
  let north = cos(angle) * sin(lat) + sin(angle) * cos(bearing) * cos(lat)
  return LatLon(
    lat: degrees(atan2(north, (meridian * meridian + east * east).squareRoot())),
    lon: wrapped(longitude: p.lon + degrees(atan2(east, meridian))))
}

/// The direction of the great circle at its start, in degrees from north, clockwise: 0 up to 360.
public func initialBearingDegrees(from a: LatLon, to b: LatLon) -> Double {
  let (from, to) = (radians(a.lat), radians(b.lat))
  let east = radians(b.lon - a.lon)
  let bearing = degrees(atan2(sin(east) * cos(to), cos(from) * sin(to) - sin(from) * cos(to) * cos(east)))
  let turned = bearing < 0 ? bearing + 360 : bearing
  return turned < 360 ? turned : 0
}

// MARK: The Swiss grid, by swisstopo's approximate formulas (EARTH-5)

/// The Swiss grid's coordinates of a position, in metres.
public func wgs84ToLV95(_ p: LatLon) -> (east: Double, north: Double) {
  // Latitude and longitude from Bern, in units of 10 000″.
  let f = (p.lat * 3600 - 169_028.66) / 10_000
  let l = (p.lon * 3600 - 26_782.5) / 10_000
  let east = 2_600_072.37 + 211_455.93 * l - 10_938.51 * l * f - 0.36 * l * f * f - 44.54 * l * l * l
  let north =
    1_200_147.07 + 308_807.95 * f + 3_745.25 * l * l + 76.63 * f * f - 194.56 * l * l * f + 119.79 * f * f * f
  return (east, north)
}

/// The position of a point of the Swiss grid.
public func lv95ToWGS84(east: Double, north: Double) -> LatLon {
  // East and north from Bern, in units of 1000 km.
  let e = (east - 2_600_000) / 1_000_000
  let n = (north - 1_200_000) / 1_000_000
  // Longitude and latitude in units of 10 000″.
  let l = 2.6779094 + 4.728982 * e + 0.791484 * e * n + 0.1306 * e * n * n - 0.0436 * e * e * e
  let f = 16.9023892 + 3.238272 * n - 0.270978 * e * e - 0.002528 * n * n - 0.0447 * e * e * n - 0.0140 * n * n * n
  return LatLon(lat: f * 100 / 36, lon: l * 100 / 36)
}

/// Whether a position lies in the Swiss grid's area of use (EARTH-5), its bounds included.
public func isInLV95Area(_ p: LatLon) -> Bool {
  (45.81...47.81).contains(p.lat) && (5.95...10.50).contains(p.lon)
}
