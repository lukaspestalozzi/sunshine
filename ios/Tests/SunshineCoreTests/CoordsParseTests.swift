import Testing

@testable import SunshineCore

/// FIND-6. The cases REF-74, 75, 78 and 79 hold the positions of LV95 and of the typographic marks.
struct CoordsParseTests {
  private func isAt(_ text: String, _ lat: Double, _ lon: Double) -> Bool {
    guard let found = parseCoordinates(text)?.position else { return false }
    return abs(found.lat - lat) < 0.00002 && abs(found.lon - lon) < 0.00002
  }

  @Test(arguments: [
    "46.6863, 7.8632", "46.6863 7.8632", " 46.6863,7.8632 ", "+46.6863 , 7.8632", "46.6863°, 7.8632°",
    "46.6863° N, 7.8632° E", "46.6863 n 7.8632 e", "46.6863N7.8632E", "N 46.6863, E 7.8632", "7.8632 E, 46.6863 N",
    "E 7.8632 N 46.6863", "46°41′10.68″ N, 7°51′47.52″ E", "46° 41' 10.68\" N 7° 51' 47.52\" E",
    "46°41’10.68” N, 7°51’47.52” E", "N 46°41′10.68″, E 7°51′47.52″", "7°51′47.52″ E 46°41′10.68″ N",
    "2632479 1170652", "1'170'652, 2'632'479", "2’632’479,1’170’652",
  ])
  func theSpellingsOfInterlaken(_ text: String) {
    #expect(isAt(text, 46.6863, 7.8632), "\(text): \(String(describing: parseCoordinates(text)))")
  }

  @Test func theSouthAndTheWestAreNegative() {
    #expect(isAt("-33.9249, 18.4241", -33.9249, 18.4241))
    #expect(isAt("−33.9249 −70.5", -33.9249, -70.5))
    #expect(isAt("40.7128 N, 74.0060 W", 40.7128, -74.006))
    #expect(isAt("33°30′00.0″ S, 70°30′00.0″ W", -33.5, -70.5))
    #expect(isAt("7.8632, 46.6863", 7.8632, 46.6863))
  }

  @Test func theBoundsOfTheMap() {
    #expect(isAt("85.05, 8.0", 85.05, 8))
    #expect(isAt("46.7, 180.0", 46.7, 180))
    #expect(isAt("46.7, -180", 46.7, -180))
    #expect(isAt("46°59′59.9″ N, 7°51′47.5″ E", 46.999972, 7.863194))
  }

  @Test(arguments: [
    // Beyond the map, or minutes and seconds of 60.
    "85.06, 8.0", "-85.06, 8.0", "46.7, 180.5", "46.7, -180.5", "74 W, 91 N", "46°60′00.0″ N, 7°51′47.5″ E",
    "46°41′60.0″ N, 7°51′47.5″ E",
    // LV95 outside its area, or no pair of an east and a north.
    "2'700'000, 1'400'000", "2632479 2632479", "1170652 1170652", "2632479", "263247 1170652",
    // Not both axes, or a sign with a letter.
    "46.7 N, 47.0 N", "46.7 N, 8.0", "46.7, 8.0 E", "-46.7 N, 8.0 E", "46°41′10.7″, 7°51′47.5″",
    // No coordinates.
    "", "  ", "46.7", "46.7,", "46.7, 8.0, 3", "Eiger", "Eiger 46.7, 8.0", "Hotel 12 E", "N, E", "12a 13b",
  ])
  func theseAreNames(_ text: String) {
    #expect(parseCoordinates(text) == nil)
  }

  @Test(arguments: [
    ("2'632'479, 1'170'652", "2'632'479, 1'170'652"), ("46°41′10.7″ N, 7°51′47.5″ E", "46°41′10.7″ N, 7°51′47.5″ E"),
    ("  1170652   2632479 ", "1170652 2632479"), ("46°41’10.7” n 7°51’47.5” e", "46°41’10.7” n 7°51’47.5” e"),
  ])
  func theTitleRepeatsWhatWasTyped(_ text: String, _ title: String) {
    #expect(parseCoordinates(text)?.title == title)
  }

  /// What the app shows can be typed again, in each format.
  @Test(
    arguments: CoordinateFormat.allCases, [LatLon(lat: 46.6863, lon: 7.8632), LatLon(lat: -41.2601, lon: -72.3405)])
  func theAppsOwnTextsAreRecognised(_ format: CoordinateFormat, _ p: LatLon) throws {
    let text = coordinatesText(p, format: format)
    let found = try #require(parseCoordinates(text))
    #expect(found.title == text)
    #expect(distanceMetres(found.position, p) < 10)
  }
}
