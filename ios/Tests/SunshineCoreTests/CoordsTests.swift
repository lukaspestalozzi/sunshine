import SunshineCore
import Testing

struct CoordsTests {
  private static let decimals: [(Double, Double, String)] = [
    (46.6863, 7.8632, "46.6863° N, 7.8632° E"),
    (-12.3456, -45.6789, "12.3456° S, 45.6789° W"),
    (-12.5, -45.25, "12.5000° S, 45.2500° W"),
    (0.0001, 0.0999, "0.0001° N, 0.0999° E"),
    // The letter follows the rounded value.
    (-0.00004, -0.00004, "0.0000° N, 0.0000° E"),
    (-0.00006, -0.00006, "0.0001° S, 0.0001° W"),
    // Carries, and an exact half away from 0.
    (46.99996, 179.99996, "47.0000° N, 180.0000° E"),
    (0.00005, -0.00005, "0.0001° N, 0.0001° W"),
  ]

  @Test(arguments: decimals)
  func decimal(lat: Double, lon: Double, text: String) {
    #expect(coordinatesText(LatLon(lat: lat, lon: lon), format: .decimal) == text)
  }

  private static let sexagesimals: [(Double, Double, String)] = [
    (46.6863, 7.8632, "46°41′10.7″ N, 7°51′47.5″ E"),
    (46.8182, 8.2275, "46°49′05.5″ N, 8°13′39.0″ E"),
    (46.99999, 7.99999, "47°00′00.0″ N, 8°00′00.0″ E"),
    // 46°00′59.96″ and −8°59′59.94″.
    (46.01665556, -8.99998333, "46°01′00.0″ N, 8°59′59.9″ W"),
    (-33.8688, 151.2093, "33°52′07.7″ S, 151°12′33.5″ E"),
    (-0.00001, -0.00001, "0°00′00.0″ N, 0°00′00.0″ E"),
    (-0.00002, -0.00002, "0°00′00.1″ S, 0°00′00.1″ W"),
  ]

  @Test(arguments: sexagesimals)
  func degreesMinutesSeconds(lat: Double, lon: Double, text: String) {
    #expect(coordinatesText(LatLon(lat: lat, lon: lon), format: .dms) == text)
  }

  private static let grids: [(Double, Double, String)] = [
    (46.6863, 7.8632, "2'632'479, 1'170'652"),
    (46.044131, 8.730497, "2'700'000, 1'100'000"),
    // Outside the area of use.
    (47.4211, 10.9853, "47.4211° N, 10.9853° E"),
    (45.8099, 8, "45.8099° N, 8.0000° E"),
    (-46.6863, 7.8632, "46.6863° S, 7.8632° E"),
  ]

  @Test(arguments: grids)
  func swissGrid(lat: Double, lon: Double, text: String) {
    #expect(coordinatesText(LatLon(lat: lat, lon: lon), format: .lv95) == text)
  }

  /// Everywhere in the area of use: two numbers of seven digits, which no other format writes.
  @Test func theSwissGridHasSevenDigitsAtTheCornersOfItsArea() {
    for lat in [45.81, 47.81] {
      for lon in [5.95, 10.50] {
        let text = coordinatesText(LatLon(lat: lat, lon: lon), format: .lv95)
        #expect(text.wholeMatch(of: /2'\d{3}'\d{3}, 1'\d{3}'\d{3}/) != nil, "\(text)")
      }
    }
  }
}
