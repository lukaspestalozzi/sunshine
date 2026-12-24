import Foundation
import SunshineCore
import Testing

@testable import SunshineHarness

/// The terrain that the runner gives to the app's code (README 2.4, 2.5).
struct CasesTerrainTests {
  private static let anchor = LatLon(lat: 46.6863, lon: 7.8632)
  private let testdata = Reference.root.appending(path: "spec/testdata")

  @Test func pinnedTilesAreServedBySetAndNoOther() throws {
    let tiles = try PinnedTiles(testdata: testdata)
    #expect(tiles.rows.count == 1057 && tiles.sets.count == 13)
    let terrain = try PinnedTerrain(tiles, sets: ["T-ELE"])
    guard case .tile(let tile) = terrain.heights(TileKey(z: 12, x: 2137, y: 1445)) else {
      Issue.record("the tile is in T-ELE")
      return
    }
    #expect(tile.height(column: 237, row: 454) == 568)
    #expect(terrain.record.finding == nil)
    // A tile of another set only, and one of no set.
    guard case .unavailable = terrain.heights(TileKey(z: 10, x: 534, y: 361)),
      case .unavailable = terrain.heights(TileKey(z: 12, x: 0, y: 0))
    else {
      Issue.record("a tile outside the sets was served")
      return
    }
    #expect(
      terrain.record.finding == "read the elevation tile 10/534/361 and 1 more, which is outside the case's sets T-ELE")
    #expect(terrain.record.asked.count == 3)
    #expect(throws: CaseFailure.self) { try PinnedTerrain(tiles, sets: ["T-ELE", "T-NONE"]) }
  }

  @Test func aHintCountsAsARead() throws {
    let terrain = try PinnedTerrain(PinnedTiles(testdata: testdata), sets: [])
    #expect(terrain.record.finding == nil)
    terrain.want([TileKey(z: 12, x: 2137, y: 1445)])
    #expect(terrain.record.finding == "read the elevation tile 12/2137/1445, but the case serves none")
  }

  @Test func aRecorded404IsSeaOrNotPublished() throws {
    let folder = FileManager.default.temporaryDirectory.appending(path: "cases-\(UUID().uuidString)")
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    defer { try? FileManager.default.removeItem(at: folder) }
    let manifest = "z,x,y,status,bytes,sha256,sets\n12,1,1,404,,,A\n13,2,2,404,,,A B\n14,4,4,200,1,x,A\n"
    try Data(manifest.utf8).write(to: folder.appending(path: "manifest.csv"))
    let terrain = try PinnedTerrain(PinnedTiles(testdata: folder), sets: ["A"])
    let answers = [TileKey(z: 12, x: 1, y: 1), TileKey(z: 13, x: 2, y: 2), TileKey(z: 14, x: 4, y: 4)].map {
      "\(terrain.heights($0))"
    }
    // The third has its row but no file: no answer that the app could use.
    #expect(answers == ["sea", "notPublished", "unavailable"])
    #expect(terrain.record.finding == nil && terrain.record.hadUnavailable)
  }

  private func terrain(_ text: String, at anchor: LatLon = Self.anchor) throws -> SyntheticTerrain {
    SyntheticTerrain(try .read(try TomlReader.read(text)), anchor: anchor)
  }

  @Test func theEntriesOfASyntheticTerrainInTheirOrder() throws {
    let terrain = try terrain(
      """
      ground_m = 500.0
      plain_m = 100.0
      sectors = [
        { from_m = 1000.0, to_m = 2000.0, azimuth_from_deg = 350.0, azimuth_to_deg = 10.0, height_m = 900.0 },
        { from_m = 1500.0, to_m = 3000.0, azimuth_from_deg = 0.0, azimuth_to_deg = 360.0, above_eye_m = 50.0 },
        { from_m = 5000.0, to_m = 6000.0, azimuth_from_deg = 80.0, azimuth_to_deg = 100.0, elevation_deg = 2.0 },
      ]
      bands = [ { north_from_m = -100.0, north_to_m = 0.0, height_m = 1500.0 } ]
      missing = [ { from_m = 1900.0, to_m = 2500.0, azimuth_from_deg = 0.0, azimuth_to_deg = 5.0 } ]
      """)
    let at = { (bearing: Double, d: Double) in
      terrain.groundHeight(Reference.destination(Self.anchor, bearing, d), demZoom: 12)
    }
    #expect(at(0, 0) == 500 && at(77, 0.9) == 500)
    #expect(at(77, 1.1) == 100)
    #expect(at(180, 50) == 1500 && at(180, 101) == 100)
    #expect(at(355, 1200) == 900 && at(5, 1200) == 900 && at(11, 1200) == 100 && at(349, 1200) == 100)
    // The first sector that holds the position wins, and missing heights before every sector.
    #expect(at(3, 1700) == 900 && at(20, 1700) == 550)
    #expect(terrain.record.hadUnavailable == false)
    #expect(at(3, 1950) == nil && at(3, 2400) == nil && at(6, 1950) == 900)
    #expect(terrain.record.hadUnavailable)
    // 2° above the eye, with the curvature and the refraction of EARTH-3 taken into account.
    let expected = 500 + 5500 * tan(2 * Double.pi / 180) + 5500 * 5500 * 0.87 / (2 * 6_371_000)
    #expect(abs((at(90, 5500) ?? 0) - expected) < 1e-3)
    #expect(terrain.record.finding == nil)
  }

  @Test func aTileReadOnSyntheticTerrainFailsTheCase() throws {
    let result = try Reference.run("ref-46") { c in
      let trace = c.traceHorizon
      c.traceHorizon = { p, reader, towards in
        _ = reader.heights(TileKey(z: 14, x: 1, y: 1))
        return trace(p, reader, towards)
      }
    }
    #expect(result.values.isEmpty)
    #expect(result.message == "read the elevation tile 14/1/1, but its case stands on synthetic terrain")
  }

  @Test(arguments: [
    "plain_m = 1.0", "ground_m = 1.0\nsea_m = 1",
    "ground_m = 1.0\nsectors = [{ from_m = 1.0, to_m = 2.0, azimuth_from_deg = 0.0, azimuth_to_deg = 1.0 }]",
    "ground_m = 1.0\nsectors = [{ from_m = 1.0, to_m = 2.0, azimuth_from_deg = 0.0, azimuth_to_deg = 1.0, height_m = 1.0, above_eye_m = 1.0 }]",
    "ground_m = 1.0\nmissing = [{ from_m = 1.0, to_m = 2.0, azimuth_from_deg = 0.0, azimuth_to_deg = 1.0, height_m = 1.0 }]",
    "ground_m = 1.0\nbands = [{ north_from_m = 0.0, height_m = 1.0 }]",
  ])
  func refusesATerrainThatIsNotWrittenAsTheReadmeSays(_ text: String) {
    #expect(throws: CaseFailure.self) { try terrain(text) }
  }

  /// A read outside the case's set fails the case although its value is right.
  @Test func aReadOutsideTheSetFailsARightValue() throws {
    let result = try Reference.run("ref-41") { c in
      let height = c.altitude
      c.altitude = { p, reader in
        reader.want([TileKey(z: 14, x: 8549, y: 5783)])
        return height(p, reader)
      }
    }
    #expect(result.values.isEmpty && !result.passed)
    #expect(result.message == "read the elevation tile 14/8549/5783, which is outside the case's sets T-ELE")
  }
}
