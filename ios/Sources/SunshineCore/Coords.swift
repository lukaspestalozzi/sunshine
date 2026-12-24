// How positions are written (EARTH-5).

/// The values of the setting `Coordinates`.
public enum CoordinateFormat: String, Sendable, Codable, CaseIterable {
  case decimal
  case dms
  case lv95
}

/// A position as the app shows it. Outside the Swiss grid's area of use, `lv95` shows it as `decimal`.
public func coordinatesText(_ p: LatLon, format: CoordinateFormat) -> String {
  switch format {
  case .lv95 where isInLV95Area(p):
    let grid = wgs84ToLV95(p)
    return "\(metresText(grid.east)), \(metresText(grid.north))"
  case .decimal, .lv95:
    return "\(decimalText(p.lat, "N", "S")), \(decimalText(p.lon, "E", "W"))"
  case .dms:
    return "\(dmsText(p.lat, "N", "S")), \(dmsText(p.lon, "E", "W"))"
  }
}

/// `46.6863° N`. The rounding comes first, so that the letter follows the value that is shown.
private func decimalText(_ value: Double, _ positive: String, _ negative: String) -> String {
  let units = Int((value * 10_000).rounded())
  let size = abs(units)
  return "\(size / 10_000).\(padded(size % 10_000, 4))° \(units < 0 ? negative : positive)"
}

/// `46°49′05.5″ N`, from whole tenths of an arcsecond, which carry by themselves.
private func dmsText(_ value: Double, _ positive: String, _ negative: String) -> String {
  let units = Int((value * 36_000).rounded())
  let size = abs(units)
  let seconds = "\(padded(size / 10 % 60, 2)).\(size % 10)"
  return "\(size / 36_000)°\(padded(size / 600 % 60, 2))′\(seconds)″ \(units < 0 ? negative : positive)"
}

/// `2'632'479`: whole metres, a half rounded up.
private func metresText(_ metres: Double) -> String {
  var rest = Int((metres + 0.5).rounded(.down))
  var groups: [String] = []
  while rest >= 1000 {
    groups.append(padded(rest % 1000, 3))
    rest /= 1000
  }
  groups.append(String(rest))
  return groups.reversed().joined(separator: "'")
}

private func padded(_ n: Int, _ width: Int) -> String {
  let digits = String(n)
  return String(repeating: "0", count: max(0, width - digits.count)) + digits
}
