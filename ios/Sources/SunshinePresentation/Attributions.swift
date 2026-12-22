// The attribution lines of SRC-2, word for word, for the map screen, the search and About.

/// A line with the texts in it that are links, in order.
public struct AttributionLine: Sendable {
  public let text: String
  public let links: [(text: String, address: String)]

  public static let map = AttributionLine(
    text: "Map data: © OpenStreetMap contributors, SRTM | Map style: © OpenTopoMap (CC-BY-SA)",
    links: [
      ("OpenStreetMap", "https://www.openstreetmap.org/copyright"),
      ("OpenTopoMap", "https://opentopomap.org"),
      ("CC-BY-SA", "https://creativecommons.org/licenses/by-sa/3.0/"),
    ])
  public static let elevation = AttributionLine(
    text: "Elevation: © Mapterhorn and its sources",
    links: [("Mapterhorn", "https://mapterhorn.com/attribution/")])
  public static let search = AttributionLine(
    text: "Search: Photon by komoot, © OpenStreetMap contributors",
    links: [
      ("Photon", "https://photon.komoot.io/"),
      ("OpenStreetMap", "https://www.openstreetmap.org/copyright"),
    ])
}
