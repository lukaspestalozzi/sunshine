import SunshineCore
import SunshineState
import Testing

/// EARTH-4 and EARTH-2: which tiles the map shows, where, and how large.
struct TileLayoutTests {
  private func layout(
    _ zoom: Double, lat: Double = 46.6863, lon: Double = 7.8632, width: Double = 393, height: Double = 852
  ) -> [PlacedTile] {
    tileLayout(Camera(centre: LatLon(lat: lat, lon: lon), zoom: zoom), widthPt: width, heightPt: height)
  }

  @Test(arguments: [
    (5.0, 6, 256.0), (12, 13, 256), (12.4, 13, 337.79), (12.5, 14, 181.02), (16.5, 17, 362.04), (17, 17, 512),
  ])
  func zoomAndSize(_ zoom: Double, _ tileZoom: Int, _ size: Double) {
    let tiles = layout(zoom)
    #expect(!tiles.isEmpty)
    #expect(tiles.allSatisfy { $0.key.z == tileZoom && abs($0.width - size) < 0.01 && $0.width == $0.height })
  }

  @Test(arguments: [5.0, 9.3, 12, 12.5, 17])
  func coversTheViewOnceAndNothingBeside(_ zoom: Double) {
    let tiles = layout(zoom)
    #expect(Set(tiles.map(\.key)).count == tiles.count)
    #expect(tiles.allSatisfy { $0.x < 393 && $0.x + $0.width > 0 && $0.y < 852 && $0.y + $0.height > 0 })
    let area = tiles.reduce(0) { sum, tile in
      let width = min(tile.x + tile.width, 393) - max(tile.x, 0)
      return sum + width * (min(tile.y + tile.height, 852) - max(tile.y, 0))
    }
    #expect(abs(area - 393 * 852) < 0.01)
  }

  @Test func theNearestTilesComeFirst() {
    let tiles = layout(12)
    let first = tiles[0]
    #expect((first.x...first.x + first.width).contains(196.5) && (first.y...first.y + first.height).contains(426))
    let distances = tiles.map {
      let (x, y) = ($0.x + $0.width / 2 - 196.5, $0.y + $0.height / 2 - 426)
      return x * x + y * y
    }
    #expect(zip(distances, distances.dropFirst()).allSatisfy { $0 <= $1 + 1e-6 })
  }

  @Test func theMapEndsInTheNorthAndGoesRoundInTheEast() {
    let north = layout(12, lat: Earth.latitudeLimit)
    #expect(!north.isEmpty && north.allSatisfy { $0.key.y >= 0 && $0.y >= 425.9 })
    let south = layout(12, lat: -Earth.latitudeLimit)
    #expect(!south.isEmpty && south.allSatisfy { $0.key.y < 1 << 13 })
    let east = layout(12, lat: 0, lon: 180)
    #expect(Set(east.map(\.key.x)) == [0, 8191])
    #expect(east.allSatisfy { ($0.key.x == 0) == ($0.x > 196) })
  }

  @Test func aViewWithoutASizeShowsNone() {
    #expect(layout(12, width: 0).isEmpty && layout(12, height: 0).isEmpty)
  }
}
