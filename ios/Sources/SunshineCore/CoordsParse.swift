// The coordinates that the search recognises (FIND-6).
import Foundation

/// Typed coordinates: where they are, and the typed values in their own format.
public struct TypedCoordinates: Sendable, Hashable {
  public var position: LatLon
  public var title: String

  public init(position: LatLon, title: String) {
    self.position = position
    self.title = title
  }
}

/// The coordinates that a text states; nil when it is searched as a name.
public func parseCoordinates(_ text: String) -> TypedCoordinates? {
  let title = collapsedWhitespace(text)
  // The marks that a keyboard or another app writes, each as one character; the title keeps the typed ones.
  let marks: [Character: Character] = ["−": "-", "º": "°", "’": "'", "′": "'", "”": "\"", "″": "\""]
  let plain = String(title.map { marks[$0] ?? $0 }).uppercased()
  guard let position = swissGrid(plain) ?? degreesWithLetters(plain) ?? signedDegrees(plain) else { return nil }
  return TypedCoordinates(position: position, title: title)
}

/// `2'632'479, 1'170'652`, in either order. Only an east begins with 2, and only a north with 1.
private func swissGrid(_ text: String) -> LatLon? {
  guard let match = text.wholeMatch(of: /([12]'?\d{3}'?\d{3})(?: ?, ?| )([12]'?\d{3}'?\d{3})/) else { return nil }
  let metres = [match.1, match.2].compactMap { Double($0.filter { $0 != "'" }) }.sorted()
  guard metres.count == 2, metres[0] < 2_000_000, metres[1] >= 2_000_000 else { return nil }
  let position = lv95ToWGS84(east: metres[1], north: metres[0])
  return isInLV95Area(position) ? position : nil
}

/// `-33.9249, 18.4241`: the latitude first.
private func signedDegrees(_ text: String) -> LatLon? {
  let value = /([+-]?\d{1,3}(?:\.\d+)?) ?°?(?: ?, ?| )([+-]?\d{1,3}(?:\.\d+)?) ?°?/
  guard let match = text.wholeMatch(of: value), let lat = Double(match.1), let lon = Double(match.2) else { return nil }
  return onMap(lat: lat, lon: lon)
}

/// Two values with their hemisphere letters, all behind the values or all before them, in either order.
private func degreesWithLetters(_ text: String) -> LatLon? {
  let behind = /([^NSEW]+)([NSEW])(?: ?, ?| ?)([^NSEW]+)([NSEW])/
  let before = /([NSEW])([^NSEW]+?)(?: ?, ?| ?)([NSEW])([^NSEW]+)/
  let values: [(size: Substring, letter: Substring)]
  if let match = text.wholeMatch(of: behind) {
    values = [(match.1, match.2), (match.3, match.4)]
  } else if let match = text.wholeMatch(of: before) {
    values = [(match.2, match.1), (match.4, match.3)]
  } else {
    return nil
  }
  var (lat, lon): (Double?, Double?)
  for value in values {
    guard let size = degrees(value.size.trimmingCharacters(in: .whitespaces)) else { return nil }
    switch value.letter {
    case "N": lat = size
    case "S": lat = -size
    case "E": lon = size
    default: lon = -size
    }
  }
  guard let lat, let lon else { return nil }
  return onMap(lat: lat, lon: lon)
}

/// `46.6863`, `46.6863°` or `46°41'10.7"`, without a sign.
private func degrees(_ text: String) -> Double? {
  if let match = text.wholeMatch(of: /(\d{1,3}(?:\.\d+)?) ?°?/) { return Double(match.1) }
  guard let match = text.wholeMatch(of: /(\d{1,3}) ?° ?(\d{1,2}) ?' ?(\d{1,2}(?:\.\d+)?) ?"/),
    let whole = Double(match.1), let minutes = Double(match.2), let seconds = Double(match.3),
    minutes < 60, seconds < 60
  else { return nil }
  return whole + minutes / 60 + seconds / 3600
}

private func onMap(lat: Double, lon: Double) -> LatLon? {
  abs(lat) <= Earth.latitudeLimit && abs(lon) <= 180 ? LatLon(lat: lat, lon: lon) : nil
}
