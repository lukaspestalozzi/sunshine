// EARTH-1 to EARTH-4, EARTH-6. Stubs: package 14 writes the bodies.

public enum Earth {
  public static let radius = 6_371_000.0
  public static let refraction = 0.13
  public static let latitudeLimit = 85.0511287798
}

public func groundMetresPerPt(latitude: Double, mapZoom: Double) -> Double { 0 }
public func worldPt(_ p: LatLon, mapZoom: Double) -> (x: Double, y: Double) { (0, 0) }
public func demPixel(_ p: LatLon, demZoom: Int) -> (x: Double, y: Double) { (0, 0) }
public func distanceMetres(_ a: LatLon, _ b: LatLon) -> Double { 0 }
public func wgs84ToLV95(_ p: LatLon) -> (east: Double, north: Double) { (0, 0) }
public func lv95ToWGS84(east: Double, north: Double) -> LatLon { LatLon(lat: 0, lon: 0) }
public func isInLV95Area(_ p: LatLon) -> Bool { false }
