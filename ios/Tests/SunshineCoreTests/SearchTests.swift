import Foundation
import Testing

@testable import SunshineCore

/// FIND-4, FIND-5, FIND-7, FIND-8, NETW-7 and EARTH-6 without network and storage.
struct SearchTests {
  private func place(_ id: String, _ title: String, _ lat: Double = 46.6, _ lon: Double = 8) -> Place {
    Place(osmID: id, title: title, line: "peak", position: LatLon(lat: lat, lon: lon))
  }

  // MARK: NETW-7

  private func query(_ text: String, _ lat: Double, _ lon: Double) -> [String] {
    photonQuery(text: text, bias: LatLon(lat: lat, lon: lon)).map { "\($0.name)=\($0.value)" }
  }

  @Test func theQueryHasTheTextTheRoundedCentreAndTheLimit() {
    #expect(
      query("  Kleine \u{a0} Scheidegg\n", 46.6863, 7.8632) == [
        "q=kleine scheidegg", "lat=46.7", "lon=7.9", "limit=10",
      ])
    #expect(query("ZÜRICH", -41.26, -72.34) == ["q=zürich", "lat=-41.3", "lon=-72.3", "limit=10"])
  }

  @Test func aHalfOfTheCentreIsRoundedUp() {
    #expect(query("a", 46.25, 7.75)[1...2] == ["lat=46.3", "lon=7.8"])
    #expect(query("a", -46.25, -7.75)[1...2] == ["lat=-46.2", "lon=-7.7"])
    #expect(query("a", -0.05, 0.04)[1...2] == ["lat=0.0", "lon=0.0"])
    #expect(query("a", -0.06, -179.98)[1...2] == ["lat=-0.1", "lon=-180.0"])
  }

  // MARK: The answer

  private func answer(_ properties: String..., lat: Double = 46.6) throws -> [Place] {
    let features = properties.enumerated().map { n, properties in
      """
      {"type":"Feature","geometry":{"type":"Point","coordinates":[8.0,\(lat)]},
       "properties":{"osm_type":"N","osm_id":\(n + 1)\(properties.isEmpty ? "" : ",")\(properties)}}
      """
    }
    return try parsePhotonAnswer(
      Data(#"{"type":"FeatureCollection","features":[\#(features.joined(separator: ","))]}"#.utf8))
  }

  @Test func theTitleIsTheNameElseTheAddressElseTheStreet() throws {
    let places = try answer(
      #""name":"Hotel Eiger","street":"Höheweg","housenumber":"5","osm_key":"tourism","osm_value":"hotel""#,
      #""street":"Eigerstrasse","housenumber":"12","osm_key":"building","osm_value":"yes","type":"house""#,
      #""name":"","street":"Dorfstrasse","osm_key":"highway","osm_value":"residential""#,
      #""name":"Bahnhofstrasse","osm_key":"highway","osm_value":"residential","type":"street""#)
    #expect(places.map(\.title) == ["Hotel Eiger", "Eigerstrasse 12", "Dorfstrasse", "Bahnhofstrasse"])
    #expect(places.map(\.line) == ["hotel", "address", "street", "street"])
    #expect(places.map(\.osmID) == ["N1", "N2", "N3", "N4"])
  }

  @Test func theLineHasTheKindAndTheAreaAsFarAsKnown() throws {
    let places = try answer(
      #""name":"a","osm_key":"tourism","osm_value":"alpine_hut","city":"Wilderswil","county":"x","state":"Bern","countrycode":"CH""#,
      #""name":"b","osm_key":"aerial_way","osm_value":"yes","county":"Interlaken-Oberhasli","countrycode":"CH""#,
      #""name":"c","osm_key":"natural","osm_value":"peak","city":" ","state":"Bern""#,
      #""name":"d","city":"Bern""#)
    #expect(
      places.map(\.line) == [
        "alpine hut · Wilderswil, Bern, CH", "aerial way · Interlaken-Oberhasli, CH", "peak · Bern", "Bern",
      ])
  }

  @Test func whatHasNoNameOrLiesBeyondTheMapIsDropped() throws {
    #expect(try answer(#""housenumber":"7","city":"Grindelwald""#, #""name":"  ""#, "").isEmpty)
    #expect(try answer(#""name":"Far north""#, lat: 85.06).isEmpty)
    #expect(try answer(#""name":"Near the limit""#, lat: -85.05).count == 1)
  }

  @Test func theExtentIsReadInPhotonsOrder() throws {
    let place = try #require(try answer(#""name":"a","extent":[7.45,46.75,8.55,46.65]"#).first)
    #expect(place.extent == Place.Extent(west: 7.45, south: 46.65, east: 8.55, north: 46.75))
    #expect(try answer(#""name":"a","extent":[7.45,46.75]"#).first?.extent == nil)
  }

  @Test func anEmptyAnswerHasNoPlaces() throws { #expect(try answer().isEmpty) }

  @Test(arguments: ["", "<html>", "[]", "{}", "null", #"{"features":{}}"#, #"{"features":[1]}"#, #"{"features":["#])
  func anUnreadableAnswerThrows(_ text: String) {
    #expect(throws: (any Error).self) { try parsePhotonAnswer(Data(text.utf8)) }
  }

  @Test func aResultWithoutAPositionOrAMapObjectIsDropped() throws {
    let text = """
      {"features":[{"properties":{"osm_type":"N","osm_id":1,"name":"a"}},
       {"geometry":{"coordinates":[8,46]},"properties":{"name":"b"}},
       {"geometry":{"coordinates":[8,46]},"properties":{"osm_type":"W","osm_id":11111111111,"name":"c"}}]}
      """
    #expect(try parsePhotonAnswer(Data(text.utf8)).map(\.osmID) == ["W11111111111"])
  }

  // MARK: The list

  @Test func entriesOfOneNameNearEachOtherAreOne() {
    let places = [
      place("N1", "Mürren", 46.5590), place("N2", "MURREN", 46.56035), place("N3", "Murren", 46.5644),
      place("N4", "Gimmelwald", 46.5590),
    ]
    #expect(mergeAndCap(places).map(\.osmID) == ["N1", "N3", "N4"])
  }

  @Test func theListHoldsTenEntriesAfterTheMerging() {
    let same = (0..<12).map { place("N\($0)", "Hotel") }
    let others = (0..<12).map { place("W\($0)", "Hotel \($0)") }
    #expect(mergeAndCap(same + others).map(\.osmID) == ["N0"] + (0..<9).map { "W\($0)" })
  }

  @Test(arguments: [
    (0.0, "0 m"), (4.9, "0 m"), (5, "10 m"), (170.2, "170 m"), (994.9, "990 m"), (995, "1.0 km"), (1049, "1.0 km"),
    (1050, "1.1 km"), (9949, "9.9 km"), (9950, "10 km"), (10_499, "10 km"), (10_500, "11 km"), (16_300, "16 km"),
  ])
  func distances(_ metres: Double, _ text: String) { #expect(distanceText(metres: metres) == text) }

  // MARK: FIND-5

  @Test func everyTypedWordStartsAWordOfTheTitle() {
    let scheidegg = place("N1", "Kleine Scheidegg")
    for words in ["sch kl", "scheidegg", "KLEINE", "kleine  schei "] { #expect(matches(scheidegg, words: words)) }
    for words in ["eidegg", "kleine gr", "", " ", "-"] { #expect(!matches(scheidegg, words: words)) }
    #expect(matches(place("N1", "Mürren"), words: "MUR") && matches(place("N1", "Murten"), words: "mürt"))
    #expect(matches(place("N1", "Dent d’Hérens"), words: "herens d'"))
    #expect(matches(place("N1", "Große Scheidegg"), words: "gross") && matches(place("N1", "Tromsø"), words: "tromso"))
    #expect(matches(place("N1", "Eigerstrasse 12"), words: "12 eiger"))
    // The same letter, written as one character or as two.
    #expect(matches(place("N1", "Mu\u{308}rren"), words: "m\u{fc}r"))
  }

  // MARK: FIND-7

  private func zoomFor(_ extent: Place.Extent?, current: Double, lat: Double = 46.7, lon: Double = 8) -> Double {
    var place = place("N1", "a", lat, lon)
    place.extent = extent
    return zoom(for: place, currentZoom: current, viewPt: (402, 874))
  }

  @Test func aPlaceThatFitsKeepsTheZoomWithin13To17() {
    let small = Place.Extent(west: 7.9995, south: 46.6996, east: 8.0005, north: 46.7004)
    for extent in [nil, small] {
      #expect([10, 13, 15.5, 17].map { zoomFor(extent, current: $0) } == [13, 13, 15.5, 17])
    }
  }

  @Test func aLargeOneGetsTheLargestZoomAtWhichItFits() {
    let wide = Place.Extent(west: 7.45, south: 46.65, east: 8.55, north: 46.75)
    #expect(abs(zoomFor(wide, current: 12) - log2(402 * 360 / (512 * 1.1))) < 1e-9)
    // It is seen whole although its position is not its middle.
    let aside = Place.Extent(west: 7.9, south: 46.65, east: 8.55, north: 46.75)
    #expect(abs(zoomFor(aside, current: 17) - log2(402 * 360 / (512 * 1.1))) < 1e-9)
    #expect(zoomFor(Place.Extent(west: -180, south: -85, east: 180, north: 85), current: 12, lat: 0, lon: 0) == 5)
    // Across the 180° meridian: 2° to each side of the position.
    let fiji = Place.Extent(west: 177, south: -17.1, east: -179, north: -16.9)
    #expect(abs(zoomFor(fiji, current: 12, lat: -17, lon: 179) - log2(402 * 360 / (512 * 4))) < 1e-9)
    #expect(abs(zoomFor(fiji, current: 12, lat: -17, lon: -179.5) - log2(402 * 360 / (512 * 7))) < 1e-9)
  }

  // MARK: FIND-8

  @Test func theFiveMostRecentEntriesAreKeptEachOnce() {
    var entries: [RecentEntry] = []
    for text in ["a", "b", "c", "d", "e", "f"] { entries = recording(.text(text), in: entries) }
    #expect(entries == ["f", "e", "d", "c", "b"].map(RecentEntry.text))
    entries = recording(.text("  C "), in: entries)
    #expect(entries == ["c", "f", "e", "d", "b"].map(RecentEntry.text))
    for text in [" \n", "46.6863, 7.8632", "2'632'479, 1'170'652"] {
      #expect(recording(.text(text), in: entries) == entries)
    }
  }

  @Test func aPlaceOrTextThatIsThereMovesToTheTopAsItWasFirst() {
    let first = place("N1", "Eiger")
    let entries = recording(.text("Eiger"), in: recording(.text("Mürren  Dorf"), in: recording(.place(first), in: [])))
    #expect(entries == [.text("Eiger"), .text("Mürren Dorf"), .place(first)])
    #expect(recording(.place(place("N1", "Eiger (new)")), in: entries).first == .place(first))
    #expect(recording(.text("MÜRREN DORF"), in: entries) == [.text("Mürren Dorf"), .text("Eiger"), .place(first)])
    // Accents make another text.
    #expect(recording(.text("murren dorf"), in: entries).count == 4)
  }
}
