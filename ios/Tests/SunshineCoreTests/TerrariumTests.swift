import CWebPDecoder
import CWebPEncoder
import Foundation
import Synchronization
import Testing

@testable import SunshineCore

/// TERR-1: the decoder of elevation tiles, on every pinned tile and on files that are no tile.
struct TerrariumTests {
  private static let mapterhorn = URL(filePath: #filePath).appending(path: "../../../../spec/testdata/mapterhorn")
    .standardized
  private static let key = TileKey(z: 12, x: 2137, y: 1445)

  private static func pinned(_ key: TileKey) throws -> Data {
    try Data(contentsOf: mapterhorn.appending(path: "\(key).webp"))
  }

  /// A lossless WebP file of an image given pixel by pixel as `0xRRGGBB`.
  private static func webp(width: Int, height: Int, _ colour: (Int) -> UInt32) throws -> Data {
    let rgb = (0..<width * height).flatMap { pixel in
      let c = colour(pixel)
      return [UInt8(c >> 16 & 0xFF), UInt8(c >> 8 & 0xFF), UInt8(c & 0xFF)]
    }
    var output: UnsafeMutablePointer<UInt8>?
    let size = WebPEncodeLosslessRGB(rgb, Int32(width), Int32(height), Int32(width * 3), &output)
    let bytes = try #require(output)
    defer { WebPFree(bytes) }
    return Data(bytes: bytes, count: size)
  }

  private static func failure(_ file: Data) -> DecodeFailure? {
    do {
      _ = try decodeElevationTile(file, key: key)
      return nil
    } catch { return error as? DecodeFailure }
  }

  @Test func aColourIsTheHeightOfTERR1() {
    #expect(terrariumHeight(r: 0x80, g: 0, b: 0) == 0)
    #expect(terrariumHeight(r: 0x82, g: 0x38, b: 0) == 568)
    #expect(terrariumHeight(r: 0x7F, g: 0xFF, b: 0x80) == -0.5)
    #expect(terrariumHeight(r: 0xBC, g: 0x17, b: 0x80) == 15383.5)
    // Exact to the last bit of every channel.
    #expect(terrariumHeight(r: 0, g: 0, b: 1) == -32768 + 1.0 / 256)
    #expect(terrariumHeight(r: 255, g: 255, b: 255) == 32768 - 1.0 / 256)
  }

  /// Every tile of `spec/testdata/`: the heights are those of the file's RGB bytes, computed here by
  /// another path: the pixels as BGRA words, in whole 1/256 m, with a checksum over the positions.
  @Test func everyPinnedTileHasTheHeightsOfItsBytes() throws {
    let files = try #require(FileManager.default.enumerator(at: Self.mapterhorn, includingPropertiesForKeys: nil))
      .compactMap { $0 as? URL }.filter { $0.pathExtension == "webp" }.sorted { $0.path < $1.path }
    #expect(files.count == 1057)
    let wrong = Mutex<[String]>([])
    DispatchQueue.concurrentPerform(iterations: files.count) { i in
      let parts = files[i].deletingPathExtension().pathComponents.suffix(3).joined(separator: "/")
      guard let key = TileKey(parts), let file = try? Data(contentsOf: files[i]),
        let tile = try? decodeElevationTile(file, key: key), tile.key == key, tile.heights.count == 512 * 512,
        Self.checksum(of: tile) == Self.checksum(ofFile: file)
      else { return wrong.withLock { $0.append(parts) } }
    }
    #expect(wrong.withLock { $0 } == [])
  }

  private static func checksum(of tile: ElevationTile) -> UInt64 {
    tile.heights.withUnsafeBufferPointer { heights in
      var sum: UInt64 = 1
      var i = 0
      while i < heights.count {
        sum = sum &* 1_099_511_628_211 ^ UInt64(bitPattern: Int64(heights[i] * 256))
        i &+= 1
      }
      return sum
    }
  }

  private static func checksum(ofFile file: Data) -> UInt64? {
    file.withUnsafeBytes { (bytes: UnsafeRawBufferPointer) in
      var width: Int32 = 0
      var height: Int32 = 0
      guard
        let pixels = WebPDecodeBGRA(bytes.bindMemory(to: UInt8.self).baseAddress, bytes.count, &width, &height)
      else { return nil }
      defer { WebPFree(pixels) }
      return pixels.withMemoryRebound(to: UInt32.self, capacity: 512 * 512) { words in
        var sum: UInt64 = 1
        var i = 0
        while i < 512 * 512 {
          let height256 = Int64(UInt32(littleEndian: words[i]) & 0xFF_FFFF) - 32768 * 256
          sum = sum &* 1_099_511_628_211 ^ UInt64(bitPattern: height256)
          i &+= 1
        }
        return sum
      }
    }
  }

  @Test func theHeightOfAPixelIsAtItsColumnAndRow() throws {
    let tile = try decodeElevationTile(Self.pinned(Self.key), key: Self.key)
    // Case ref-42-interlaken: #823800 at column 237, row 454.
    #expect(tile.height(column: 237, row: 454) == 568)
    let steps = try decodeElevationTile(
      Self.webp(width: 512, height: 512) { 0x800000 + UInt32($0 % 512) * 256 + UInt32($0 / 512) / 2 }, key: Self.key)
    #expect(steps.height(column: 3, row: 0) == 3)
    #expect(steps.height(column: 0, row: 6) == 3.0 / 256)
    #expect(steps.height(column: 511, row: 511) == 511 + 255.0 / 256)
  }

  @Test func aFileThatIsNoWebPOrIsCutOffDoesNotDecode() throws {
    #expect(Self.failure(Data()) == .notWebP)
    #expect(Self.failure(Data("<html>not a tile</html>".utf8)) == .notWebP)
    let whole = try Self.pinned(Self.key)
    #expect(Self.failure(whole.prefix(20)) == .notWebP)
    #expect(Self.failure(whole.prefix(whole.count / 2)) == .notWebP)
    #expect(Self.failure(whole) == nil)
    // A slice of a larger buffer starts at another index than 0.
    #expect(Self.failure((Data([1, 2, 3]) + whole).dropFirst(3)) == nil)
  }

  @Test func anotherSizeThan512IsRefusedByTheHeader() throws {
    let small = try Self.webp(width: 256, height: 256) { _ in 0x800000 }
    #expect(Self.failure(small) == .wrongSize(256, 256))
    #expect(Self.failure(try Self.webp(width: 512, height: 511) { _ in 0x800000 }) == .wrongSize(512, 511))
    // The size counts before the pixels: a header alone is enough to refuse the file.
    #expect(Self.failure(small.prefix(32)) == .wrongSize(256, 256))
  }

  @Test(arguments: [
    // −1000 m and 15 383.5 m are the bounds; 1/256 m beyond them is out of range.
    (0x7C1800 as UInt32, true), (0x7C17FF, false), (0xBC1780, true), (0xBC1781, false), (0x000000, false),
  ])
  func aHeightOutOfRangeMakesTheTileUnavailable(_ colour: UInt32, _ fine: Bool) throws {
    // One pixel decides, wherever it lies.
    let file = try Self.webp(width: 512, height: 512) { $0 == 512 * 300 + 17 ? colour : 0x800000 }
    #expect(Self.failure(file) == (fine ? nil : .heightOutOfRange))
  }
}
