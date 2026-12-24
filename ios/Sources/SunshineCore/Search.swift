// The place search without its network and its storage (FIND-2 to FIND-7, NETW-7, EARTH-6).
import Foundation

/// A place that Photon gave (FIND-4).
public struct Place: Hashable, Sendable, Codable {
  /// The corners of a place's extent, in degrees.
  public struct Extent: Hashable, Sendable, Codable {
    public var west, south, east, north: Double

    public init(west: Double, south: Double, east: Double, north: Double) {
      self.west = west
      self.south = south
      self.east = east
      self.north = north
    }
  }

  /// The map object: OpenStreetMap's type and id, such as `N240109189`.
  public var osmID: String
  public var title: String
  /// `<kind> · <place>, <region>, <country code>`.
  public var line: String
  public var position: LatLon
  public var extent: Extent?

  public init(osmID: String, title: String, line: String, position: LatLon, extent: Extent? = nil) {
    self.osmID = osmID
    self.title = title
    self.line = line
    self.position = position
    self.extent = extent
  }
}

// MARK: The request (NETW-7)

/// The parameters of a search request (NETW-7), in order.
public func photonQuery(text: String, bias: LatLon) -> [(name: String, value: String)] {
  [
    ("q", collapsedWhitespace(text).lowercased()), ("lat", tenthsText(bias.lat)), ("lon", tenthsText(bias.lon)),
    ("limit", "10"),
  ]
}

/// `46.7`: rounded half up, so that -41.25 gives -41.2.
private func tenthsText(_ degrees: Double) -> String {
  let tenths = Int((degrees * 10 + 0.5).rounded(.down))
  return "\(tenths < 0 ? "-" : "")\(abs(tenths) / 10).\(abs(tenths) % 10)"
}

/// A text without white space at its ends, and with one space where it has some inside.
public func collapsedWhitespace(_ text: String) -> String {
  text.split(whereSeparator: \.isWhitespace).joined(separator: " ")
}

// MARK: The answer (FIND-4)

/// An answer that is no list of places.
public struct UnreadableAnswer: Error, Sendable {
  public init() {}
}

/// The places of an answer, without those that FIND-4 drops. Throws when it is unreadable. A result
/// without a map object or a position cannot be a place and is dropped too.
public func parsePhotonAnswer(_ json: Data) throws -> [Place] {
  let answer = try JSONSerialization.jsonObject(with: json) as? [String: Any]
  guard let features = answer?["features"] as? [[String: Any]] else { throw UnreadableAnswer() }
  return features.compactMap(place)
}

private func place(_ feature: [String: Any]) -> Place? {
  let geometry = feature["geometry"] as? [String: Any]
  let properties = feature["properties"] as? [String: Any] ?? [:]
  // An empty or a blank text counts as none.
  let text = { (name: String) in
    (properties[name] as? String).map(collapsedWhitespace).flatMap { $0.isEmpty ? nil : $0 }
  }
  guard let lonLat = (geometry?["coordinates"] as? [Any])?.compactMap({ $0 as? Double }), lonLat.count >= 2,
    abs(lonLat[1]) <= Earth.latitudeLimit, abs(lonLat[0]) <= 180,
    let type = text("osm_type"), let id = properties["osm_id"] as? Int64
  else { return nil }

  let (name, street, number) = (text("name"), text("street"), text("housenumber"))
  guard let title = name ?? street.map({ number == nil ? $0 : "\($0) \(number!)" }) else { return nil }
  let kind: String?
  if name == nil, number != nil {
    kind = "address"
  } else if name == nil || text("type") == "street" {
    kind = "street"
  } else {
    let value = text("osm_value")
    kind = (value == "yes" ? text("osm_key") : value ?? text("osm_key"))?.replacing("_", with: " ")
  }
  let area = [text("city") ?? text("county"), text("state"), text("countrycode")].compactMap { $0 }
  return Place(
    osmID: "\(type)\(id)", title: title,
    line: [kind, area.isEmpty ? nil : area.joined(separator: ", ")].compactMap { $0 }.joined(separator: " · "),
    position: LatLon(lat: lonLat[1], lon: lonLat[0]), extent: extent(properties["extent"]))
}

/// Photon's order is west, north, east, south.
private func extent(_ value: Any?) -> Place.Extent? {
  guard let edges = (value as? [Any])?.compactMap({ $0 as? Double }), edges.count == 4,
    edges.allSatisfy({ abs($0) <= 180 })
  else { return nil }
  return Place.Extent(west: edges[0], south: min(edges[1], edges[3]), east: edges[2], north: max(edges[1], edges[3]))
}

/// Joins entries of the same place and keeps the first 10 (FIND-4).
public func mergeAndCap(_ places: [Place]) -> [Place] {
  var kept: [(place: Place, name: String)] = []
  for place in places where kept.count < 10 {
    let name = normalisedSearchText(place.title)
    let isKnown = kept.contains { $0.name == name && distanceMetres($0.place.position, place.position) <= 300 }
    if !isKnown { kept.append((place, name)) }
  }
  return kept.map(\.place)
}

/// `170 m`, `1.0 km`, `16 km` (FIND-4).
public func distanceText(metres: Double) -> String {
  let rounded = { (unit: Double) in Int((metres / unit + 0.5).rounded(.down)) }
  if rounded(10) < 100 { return "\(rounded(10) * 10) m" }
  let tenths = rounded(100)
  return tenths < 100 ? "\(tenths / 10).\(tenths % 10) km" : "\(rounded(1000)) km"
}

// MARK: Saved places (FIND-5)

/// Whether every typed word starts a word of the place's title (FIND-5).
public func matches(_ place: Place, words: String) -> Bool {
  let (typed, title) = (searchWords(words), searchWords(place.title))
  return !typed.isEmpty && typed.allSatisfy { word in title.contains { $0.hasPrefix(word) } }
}

/// The words of a text as `matches` compares them: split at everything but letters and digits.
public func searchWords(_ text: String) -> [String] {
  normalisedSearchText(text).split { !$0.isLetter && !$0.isNumber }.map(String.init)
}

/// A text without case and accents, its whitespace collapsed: what `matches` compares.
public func normalisedSearchText(_ text: String) -> String {
  var plain = String.UnicodeScalarView()
  for scalar in collapsedWhitespace(text).lowercased().decomposedStringWithCanonicalMapping.unicodeScalars {
    switch scalar {
    case "ß": plain.append(contentsOf: "ss".unicodeScalars)
    case "ø": plain.append("o")
    default: if scalar.properties.generalCategory != .nonspacingMark { plain.append(scalar) }
    }
  }
  return String(plain)
}

// MARK: Choosing a place (FIND-7)

/// The map zoom that shows a chosen place (FIND-7). An extent fits when the whole of it lies in the
/// map view, whose centre is the place's position.
public func zoom(for place: Place, currentZoom: Double, viewPt: (Double, Double)) -> Double {
  let current = min(max(currentZoom, 13), 17)
  guard let extent = place.extent else { return current }
  let centre = place.position
  // Around the 180° meridian, the edges lie west and east of the position.
  let west = centre.lon - extent.west + (centre.lon < extent.west && extent.west > extent.east ? 360 : 0)
  let east = extent.east - centre.lon + (centre.lon > extent.east && extent.west > extent.east ? 360 : 0)
  let y = { (lat: Double) in worldPt(clampToMap(LatLon(lat: lat, lon: 0)), mapZoom: 0).y }
  // The sizes in pt at map zoom 0; both double with each zoom.
  let width = 2 * max(west, east, 0) / 360 * 512
  let height = 2 * max(y(centre.lat) - y(extent.north), y(extent.south) - y(centre.lat), 0)
  let largest = min(log2(viewPt.0 / width), log2(viewPt.1 / height))
  return largest >= 13 ? current : max(largest, 5)
}
