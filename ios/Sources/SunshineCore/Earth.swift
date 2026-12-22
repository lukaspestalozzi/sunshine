// Positions, the map's projection and distances (EARTH-1 to EARTH-4, EARTH-6). Stub: package 14
// writes the bodies.

/// The constants of the earth and the map.
public enum Earth {
  /// Metres.
  public static let radius = 6_371_000.0
  /// The share of the earth's curvature that refraction takes back.
  public static let refraction = 0.13
  /// The map's limit in degrees, north and south.
  public static let latitudeLimit = 85.0511287798
}

/// The nearest position on the map: the latitude within the limit, the longitude within ±180°.
public func clampToMap(_ p: LatLon) -> LatLon { p }

/// The metres on the ground that 1 pt of the map covers at a latitude.
public func groundMetresPerPt(latitude: Double, mapZoom: Double) -> Double { 1 }

/// The zoom of the map tiles for a map zoom: `min(17, z + 1 rounded half up)`.
public func mapTileZoom(forMapZoom z: Double) -> Int { 0 }

/// A position on the Mercator world, which is 512 · 2^z pt wide; x to the east, y to the south.
public func worldPt(_ p: LatLon, mapZoom: Double) -> (x: Double, y: Double) { (0, 0) }

/// The position at a point of the Mercator world.
public func latLon(worldPtX: Double, y: Double, mapZoom: Double) -> LatLon { LatLon(lat: 0, lon: 0) }

/// A position in pixels of the elevation tiles of a zoom, by TERR-1's pixel centres.
public func demPixel(_ p: LatLon, demZoom: Int) -> (x: Double, y: Double) { (0, 0) }

/// The great-circle distance.
public func distanceMetres(_ a: LatLon, _ b: LatLon) -> Double { 0 }

/// The position that lies so many metres away along a great circle.
public func destination(from p: LatLon, bearingDegrees: Double, metres: Double) -> LatLon { p }

/// The direction of the great circle at its start, in degrees from north, clockwise.
public func initialBearingDegrees(from a: LatLon, to b: LatLon) -> Double { 0 }

/// The Swiss grid's coordinates of a position, in metres.
public func wgs84ToLV95(_ p: LatLon) -> (east: Double, north: Double) { (0, 0) }

/// The position of a point of the Swiss grid.
public func lv95ToWGS84(east: Double, north: Double) -> LatLon { LatLon(lat: 0, lon: 0) }

/// Whether a position lies in the Swiss grid's area of use (EARTH-5).
public func isInLV95Area(_ p: LatLon) -> Bool { false }
