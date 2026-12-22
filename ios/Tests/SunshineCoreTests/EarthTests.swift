import Foundation
import SunshineCore
import Testing

struct EarthTests {
  private static let interlaken = LatLon(lat: 46.6863, lon: 7.8632)

  private func near(_ a: Double, _ b: Double, _ tolerance: Double) -> Bool { abs(a - b) <= tolerance }

  // MARK: EARTH-2, EARTH-4

  @Test func aPositionOnTheMapStaysAsItIs() {
    for p in [
      Self.interlaken, LatLon(lat: Earth.latitudeLimit, lon: 180), LatLon(lat: -Earth.latitudeLimit, lon: -180),
    ] {
      #expect(clampToMap(p) == p)
    }
  }

  @Test func aPositionBeyondTheLimitMovesToTheNearestLatitude() {
    #expect(clampToMap(LatLon(lat: 89, lon: 10)) == LatLon(lat: 85.0511287798, lon: 10))
    #expect(clampToMap(LatLon(lat: -89, lon: 10)) == LatLon(lat: -85.0511287798, lon: 10))
  }

  @Test func aLongitudeBeyond180DegreesGoesOnAtTheOtherSide() {
    #expect(clampToMap(LatLon(lat: 0, lon: 190)).lon == -170)
    #expect(clampToMap(LatLon(lat: 0, lon: -190)).lon == 170)
    #expect(clampToMap(LatLon(lat: 0, lon: 730)).lon == 10)
  }

  @Test func onePtCoversLessGroundInTheNorthAndHalfAtTheNextZoom() {
    #expect(near(groundMetresPerPt(latitude: 0, mapZoom: 0) * 512, 2 * .pi * 6_371_000, 1e-6))
    #expect(near(groundMetresPerPt(latitude: 60, mapZoom: 12) * 2, groundMetresPerPt(latitude: 0, mapZoom: 12), 1e-9))
    #expect(near(groundMetresPerPt(latitude: 46, mapZoom: 13) * 2, groundMetresPerPt(latitude: 46, mapZoom: 12), 1e-9))
  }

  @Test(arguments: [(5, 6), (12, 13), (12.4, 13), (12.5, 14), (15.99, 17), (16.5, 17), (17, 17)])
  func theTileZoomIsOneMoreRoundedHalfUp(mapZoom: Double, tileZoom: Int) {
    #expect(mapTileZoom(forMapZoom: mapZoom) == tileZoom)
  }

  @Test func theWorldIs512PtWideAtZoom0AndSquare() {
    let centre = worldPt(LatLon(lat: 0, lon: 0), mapZoom: 0)
    #expect(centre.x == 256 && centre.y == 256)
    let corner = worldPt(LatLon(lat: Earth.latitudeLimit, lon: -180), mapZoom: 3)
    #expect(corner.x == 0 && near(corner.y, 0, 1e-6))
    let opposite = worldPt(LatLon(lat: -Earth.latitudeLimit, lon: 180), mapZoom: 3)
    #expect(opposite.x == 4096 && near(opposite.y, 4096, 1e-6))
  }

  @Test func theWorldPointLeadsBackToThePosition() {
    for lat in stride(from: -85.0, through: 85, by: 17) {
      for lon in [-180.0, -78.5, 0, 7.8632, 180] {
        for zoom in [5, 12.4, 17] {
          let point = worldPt(LatLon(lat: lat, lon: lon), mapZoom: zoom)
          let back = latLon(worldPtX: point.x, y: point.y, mapZoom: zoom)
          #expect(near(back.lat, lat, 1e-11) && near(back.lon, lon, 1e-11), "\(lat), \(lon) at \(zoom)")
        }
      }
    }
  }

  /// The numbers of the scenario of EARTH-4: 100 pt to the east at map zoom 12.
  @Test func aPointBesideTheCentreIsFoundByTheScaleOfTheWorld() {
    let centre = worldPt(Self.interlaken, mapZoom: 12)
    let p = latLon(worldPtX: centre.x + 100, y: centre.y, mapZoom: 12)
    #expect(near(p.lon, 7.880366, 5e-7) && near(p.lat, 46.6863, 1e-11))
  }

  /// TERR-1: x = (λ + 180) / 360 · N − 0.5, y = (1 − ln(tan φ + 1 / cos φ) / π) / 2 · N − 0.5.
  @Test func pixelCentresLieAtWholeCoordinates() {
    let first = demPixel(LatLon(lat: 0, lon: 0), demZoom: 12)
    #expect(first.x == 1_048_575.5 && first.y == 1_048_575.5)
    let n = 512.0 * 16_384
    for p in [Self.interlaken, LatLon(lat: -46.6863, lon: -7.8632)] {
      let pixel = demPixel(p, demZoom: 14)
      let f = p.lat * .pi / 180
      #expect(near(pixel.x, (p.lon + 180) / 360 * n - 0.5, 1e-8))
      #expect(near(pixel.y, (1 - log(tan(f) + 1 / cos(f)) / .pi) / 2 * n - 0.5, 1e-6))
    }
  }

  // MARK: EARTH-3, EARTH-6

  @Test func distancesOnTheSphere() {
    let quarter = Double.pi / 2 * 6_371_000
    #expect(distanceMetres(Self.interlaken, Self.interlaken) == 0)
    #expect(near(distanceMetres(LatLon(lat: 0, lon: 0), LatLon(lat: 0, lon: 90)), quarter, 1e-6))
    #expect(near(distanceMetres(LatLon(lat: 90, lon: 12), LatLon(lat: 0, lon: 90)), quarter, 1e-6))
    #expect(near(distanceMetres(LatLon(lat: 30, lon: -100), LatLon(lat: -30, lon: 80)), 2 * quarter, 1e-6), "opposite")
    // One metre to the north, and across the 180° meridian.
    let metre = 180 / Double.pi / 6_371_000
    #expect(near(distanceMetres(Self.interlaken, LatLon(lat: 46.6863 + metre, lon: 7.8632)), 1, 1e-7))
    #expect(near(distanceMetres(LatLon(lat: 0, lon: 180 - metre), LatLon(lat: 0, lon: -180 + metre)), 2, 1e-7))
  }

  @Test func aDestinationLiesAtItsDistanceAndBearing() {
    for start in [
      Self.interlaken, LatLon(lat: -33.9, lon: 179.99), LatLon(lat: 78.2, lon: 15.6), LatLon(lat: 0, lon: 0),
    ] {
      for bearing in stride(from: 0.0, to: 360, by: 22.5) {
        for metres in [5, 1500, 150_000, 5_000_000.0] {
          let end = destination(from: start, bearingDegrees: bearing, metres: metres)
          #expect(near(distanceMetres(start, end), metres, 1e-6), "\(start), \(bearing)°, \(metres) m")
          let turn = initialBearingDegrees(from: start, to: end) - bearing
          #expect(near(turn - 360 * (turn / 360).rounded(), 0, 1e-6), "\(start), \(bearing)°, \(metres) m")
          #expect(abs(end.lon) <= 180)
        }
      }
    }
  }

  @Test func aDestinationBeyondThePoleIsOnTheOtherMeridian() {
    let metres = 10 * Double.pi / 180 * 6_371_000
    let end = destination(from: LatLon(lat: 85, lon: 10), bearingDegrees: 0, metres: metres)
    #expect(near(end.lat, 85, 1e-9) && near(end.lon, -170, 1e-9))
  }

  @Test func bearingsAreFrom0UpTo360() {
    let centre = LatLon(lat: 0, lon: 0)
    #expect(initialBearingDegrees(from: centre, to: LatLon(lat: 1, lon: 0)) == 0)
    #expect(near(initialBearingDegrees(from: centre, to: LatLon(lat: 0, lon: 1)), 90, 1e-12))
    #expect(near(initialBearingDegrees(from: centre, to: LatLon(lat: -1, lon: 0)), 180, 1e-12))
    #expect(near(initialBearingDegrees(from: centre, to: LatLon(lat: 0, lon: -1)), 270, 1e-12))
    #expect(initialBearingDegrees(from: centre, to: LatLon(lat: 1, lon: -1e-20)) < 360)
  }

  // MARK: EARTH-5, the Swiss grid

  /// swisstopo's worked example, as in the cases ref-72 and ref-74.
  @Test func swisstoposExample() {
    let grid = wgs84ToLV95(LatLon(lat: 46 + 2 / 60.0 + 38.87 / 3600, lon: 8 + 43 / 60.0 + 49.79 / 3600))
    #expect(near(grid.east, 2_699_999.76, 0.01) && near(grid.north, 1_099_999.97, 0.01))
    let p = lv95ToWGS84(east: 2_700_000, north: 1_100_000)
    #expect(near(p.lat, 46.044127, 1e-6) && near(p.lon, 8.730499, 1e-6))
  }

  /// Both formulas are approximations of their own, so the way back misses the start: by 0.6 m at
  /// Interlaken (spec/notes.md) and by 2.2 m at Geneva.
  @Test func thereAndBackWithinSwitzerland() {
    for p in [
      Self.interlaken, LatLon(lat: 46.9511, lon: 7.4386), LatLon(lat: 46.2, lon: 6.15), LatLon(lat: 46.8, lon: 10.4),
    ] {
      let grid = wgs84ToLV95(p)
      #expect(distanceMetres(lv95ToWGS84(east: grid.east, north: grid.north), p) < 2.5, "\(p)")
    }
  }

  @Test func theAreaOfUseIncludesItsBounds() {
    for p in [(45.81, 5.95), (47.81, 10.50), (46.8, 8)] { #expect(isInLV95Area(LatLon(lat: p.0, lon: p.1))) }
    for p in [(45.8099, 8), (47.8101, 8), (46.8, 5.9499), (46.8, 10.5001), (-46.8, 8)] {
      #expect(!isInLV95Area(LatLon(lat: p.0, lon: p.1)), "\(p)")
    }
  }
}
