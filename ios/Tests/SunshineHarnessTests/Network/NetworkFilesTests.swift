import Foundation
import SunshineCore
import Testing

@testable import SunshineHarness

@Suite("The files of the answer rules")
struct NetworkFilesTests {
  let key = TileKey(z: 12, x: 2137, y: 1445)
  var subject: RequestSubject { .tile(.elevation, key) }
  static let plain = TileImages.elevation { _, _ in 500 }

  /// A pinned tile of real terrain (spec/testdata).
  static func pinned() throws -> Data {
    try #require(
      FileManager.default.contents(atPath: "\(Repository.root)/spec/testdata/mapterhorn/12/2137/1445.webp"))
  }

  @Test("no answer and no WebP do not decode")
  func undecodable() throws {
    var files = TileFiles()
    for defect in [NetworkRules.Defect.unreadableBody, .undecodableFile] {
      let (file, isImage) = try files.file(with: defect, for: subject, plain: Self.plain)
      #expect(!isImage && !file.isEmpty)
      #expect(throws: DecodeFailure.notWebP) { try decodeElevationTile(file, key: key) }
      #expect(throws: (any Error).self) { try JSONSerialization.jsonObject(with: file) }
    }
  }

  @Test("a map tile that changes has another image each time, also after its 15 shades of grey")
  func changes() throws {
    var files = TileFiles()
    let all = try (0...300).map { try files.changed(Data(), .tile(.map, key), times: $0) }
    #expect(Set(all).count == all.count)
    #expect(all[15] == TileImages.map(red: 15, green: 15, blue: 15))
    #expect(throws: StepError.self) { try files.changed(Data(), .tile(.map, key), times: 4096) }
  }

  @Test("an image of another size is a WebP or a PNG of that size")
  func sizes() throws {
    var files = TileFiles()
    let (tile, _) = try files.file(with: .image(width: 256, height: 300), for: subject, plain: Self.plain)
    #expect(throws: DecodeFailure.wrongSize(256, 300)) { try decodeElevationTile(tile, key: key) }
    let (map, _) = try files.file(with: .image(width: 256, height: 300), for: .tile(.map, key), plain: Data())
    #expect(Array(map[16..<24]) == [0, 0, 1, 0, 0, 0, 1, 44])
    #expect(throws: StepError.self) {
      try files.file(with: .image(width: 0, height: 1), for: subject, plain: Self.plain)
    }
  }

  @Test("a pixel of a height is the top left one of the terrain's tile", arguments: [-1000, 15383.5])
  func pixelInRange(_ height: Double) throws {
    var files = TileFiles()
    let terrain = try Self.pinned()
    let (file, _) = try files.file(with: .pixel(height), for: subject, plain: terrain)
    let (before, after) = (try decodeElevationTile(terrain, key: key), try decodeElevationTile(file, key: key))
    #expect(after.heights[0] == Float(height) && before.heights[0] != Float(height))
    #expect(after.heights.dropFirst() == before.heights.dropFirst())
  }

  @Test("heights that TERR-1 refuses", arguments: [-1001, 15384])
  func pixelOutOfRange(_ height: Double) throws {
    var files = TileFiles()
    let (file, _) = try files.file(with: .pixel(height), for: subject, plain: Self.plain)
    #expect(throws: DecodeFailure.heightOutOfRange) { try decodeElevationTile(file, key: key) }
  }

  @Test("a padded elevation tile has the size and the same heights", arguments: [400, 1535])
  func paddedWebP(_ kib: Int) throws {
    var files = TileFiles()
    for tile in [Self.plain, try Self.pinned()] {
      let file = try files.padded(tile, toKiB: kib)
      #expect(file.count == kib * 1024)
      #expect(try decodeElevationTile(file, key: key).heights == decodeElevationTile(tile, key: key).heights)
      // Padding a file of the extended format adds a chunk and no second header.
      let twice = try files.padded(file, toKiB: kib + 1)
      #expect(twice.count == file.count + 1024)
      #expect(try decodeElevationTile(twice, key: key).heights == decodeElevationTile(tile, key: key).heights)
    }
    #expect(throws: StepError.self) { try files.padded(try Self.pinned(), toKiB: 1) }
  }

  /// The shared tools' Node reads the chunks with their checksums and the pixels.
  @Test("a padded map tile has the size, sound chunks and the same pixels", arguments: [716, 1024, 1025, 3000])
  func paddedPNG(_ kib: Int) throws {
    var files = TileFiles()
    let tile = try files.padded(TileImages.map(red: 1, green: 2, blue: 3), toKiB: kib)
    #expect(tile.count == kib * 1024)
    let path = NSTemporaryDirectory() + "sunshine-padded-\(UUID().uuidString).png"
    defer { try? FileManager.default.removeItem(atPath: path) }
    try tile.write(to: URL(fileURLWithPath: path))
    let script = """
      const f = require('fs').readFileSync(process.argv[1]), z = require('zlib'); let at = 8, data = [], types = [];
      while (at < f.length) { const n = f.readUInt32BE(at), type = f.toString('latin1', at + 4, at + 8);
        if (z.crc32(f.subarray(at + 4, at + 8 + n)) !== f.readUInt32BE(at + 8 + n)) throw new Error('checksum of ' + type);
        if (type === 'IDAT') data.push(f.subarray(at + 8, at + 8 + n));
        if (types.at(-1) !== type) types.push(type);
        at += n + 12; }
      const rows = z.inflateSync(Buffer.concat(data));
      process.stdout.write(types.join(' ') + ' ' + rows.length + ' ' + [...rows.subarray(1, 4)]);
      """
    let read = String(decoding: try Repository.node(["-e", script, path]), as: UTF8.self)
    #expect(read == "IHDR sRGB IDAT saNd IEND \(256 * (256 * 3 + 1)) 1,2,3")
  }
}

@Suite("Photon's answers")
struct SearchPlacesTests {
  @Test("a feature per row, with the fields that its cells give")
  func features() throws {
    let json = try SearchPlaces.geoJSON([
      ["osm", "lat", "lon", "key", "value", "name", "street", "city", "extent"],
      ["N31664302", "46.57763", "8.00547", "natural", "peak", "Eiger \"Nord\" ü", "", "<blank>", ""],
      ["R2", "-0.5", "−8", "place", "ocean", "<empty>", "", "", "-180, 85, 180, -85"],
    ])
    let root = try #require(try JSONSerialization.jsonObject(with: json) as? [String: Any])
    #expect(root["type"] as? String == "FeatureCollection")
    let features = try #require(root["features"] as? [[String: Any]])
    #expect(features.count == 2)
    let geometry = features.compactMap { $0["geometry"] as? [String: Any] }
    #expect(geometry.map { $0["type"] as? String } == ["Point", "Point"])
    #expect(geometry.map { $0["coordinates"] as? [Double] } == [[8.00547, 46.57763], [-8, -0.5]])
    let properties = try #require(features.map { $0["properties"] } as? [[String: Any]])
    #expect(
      properties[0].keys.sorted() == ["city", "name", "osm_id", "osm_key", "osm_type", "osm_value"])
    #expect(properties[0]["osm_type"] as? String == "N" && properties[0]["osm_id"] as? Int == 31_664_302)
    #expect(properties[0]["osm_key"] as? String == "natural" && properties[0]["osm_value"] as? String == "peak")
    #expect(properties[0]["name"] as? String == "Eiger \"Nord\" ü" && properties[0]["city"] as? String == "  ")
    #expect(properties[1]["name"] as? String == "")
    #expect(properties[1]["extent"] as? [Double] == [-180, 85, 180, -85])
  }

  @Test("a header alone answers with no places")
  func none() throws {
    #expect(try SearchPlaces.geoJSON([["osm", "lat", "lon"]]) == Servers.noPlaces)
  }

  @Test(
    "tables that step 18 does not know",
    arguments: [
      [["osm", "lat"], ["N1", "46"]], [["osm", "lat", "lon", "height"], ["N1", "46", "8", "5"]],
      [["osm", "lat", "lon"], ["X1", "46", "8"]], [["osm", "lat", "lon"], ["N1", "", "8"]],
      [["osm", "lat", "lon", "extent"], ["N1", "46", "8", "1, 2, 3"]],
    ])
  func unknown(_ table: [[String]]) { #expect(throws: StepError.self) { try SearchPlaces.geoJSON(table) } }
}
