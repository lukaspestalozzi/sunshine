// How positions are written (EARTH-5). Stub: package 14 writes the body.

/// The values of the setting `Coordinates`.
public enum CoordinateFormat: String, Sendable, Codable, CaseIterable {
  case decimal
  case dms
  case lv95
}

/// A position as the app shows it.
public func coordinatesText(_ p: LatLon, format: CoordinateFormat) -> String { "" }
