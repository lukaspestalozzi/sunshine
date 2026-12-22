// EARTH-5. Stubs: package 14 writes the bodies.

public enum CoordinateFormat: String, Sendable, Codable, CaseIterable { case decimal, dms, lv95 }
public func coordinatesText(_ p: LatLon, format: CoordinateFormat) -> String { "" }
