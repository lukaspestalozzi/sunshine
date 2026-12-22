// The place search without its network and its storage (FIND-2 to FIND-7, NETW-7, EARTH-6). Stub:
// package 16 writes the bodies.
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

/// The parameters of a search request (NETW-7), in order.
public func photonQuery(text: String, bias: LatLon) -> [(name: String, value: String)] { [] }

/// The places of an answer, without those that FIND-4 drops. Throws when it is unreadable.
public func parsePhotonAnswer(_ json: Data) throws -> [Place] { [] }

/// Joins entries of the same place and keeps the first 10 (FIND-4).
public func mergeAndCap(_ places: [Place]) -> [Place] { places }

/// `170 m`, `1.0 km`, `16 km` (FIND-4).
public func distanceText(metres: Double) -> String { "" }

/// Whether every typed word starts a word of the place's title (FIND-5).
public func matches(_ place: Place, words: String) -> Bool { false }

/// A text without case and accents, its whitespace collapsed: what `matches` compares.
public func normalisedSearchText(_ text: String) -> String { text }

/// The map zoom that shows a chosen place (FIND-7).
public func zoom(for place: Place, currentZoom: Double, viewPt: (Double, Double)) -> Double { currentZoom }
