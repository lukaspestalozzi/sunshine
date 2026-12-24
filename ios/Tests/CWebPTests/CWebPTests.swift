import CWebPDecoder
import CWebPEncoder
import Foundation
import Testing

/// The vendored libwebp (design D1): the decoder gives the exact RGB values of the pinned elevation
/// tiles (TERR-1, QA-4), and the harness's lossless encoder writes tiles that decode to its input.
struct CWebPTests {
  private static let testdata = URL(filePath: #filePath).appending(path: "../../../../spec/testdata/mapterhorn")
    .standardized

  private struct Image: Equatable {
    var width: Int
    var height: Int
    var rgb: [UInt8]

    func pixel(_ column: Int, _ row: Int) -> [UInt8] {
      let start = (row * width + column) * 3
      return Array(rgb[start..<start + 3])
    }
  }

  private static func decode(_ file: Data) throws -> Image {
    try file.withUnsafeBytes { (bytes: UnsafeRawBufferPointer) in
      let data = bytes.bindMemory(to: UInt8.self).baseAddress
      var width: Int32 = 0
      var height: Int32 = 0
      try #require(WebPGetInfo(data, bytes.count, &width, &height) != 0)
      var image = Image(width: Int(width), height: Int(height), rgb: [])
      image.rgb = [UInt8](repeating: 0, count: image.width * image.height * 3)
      let size = image.rgb.count
      try #require(WebPDecodeRGBInto(data, bytes.count, &image.rgb, size, width * 3) != nil)
      return image
    }
  }

  private static func encode(_ image: Image) throws -> Data {
    var output: UnsafeMutablePointer<UInt8>?
    let size = WebPEncodeLosslessRGB(
      image.rgb, Int32(image.width), Int32(image.height), Int32(image.width * 3), &output)
    let bytes = try #require(output)
    defer { WebPFree(bytes) }
    return Data(bytes: bytes, count: size)
  }

  @Test func decodesThePinnedTileExactly() throws {
    let tile = try Self.decode(Data(contentsOf: Self.testdata.appending(path: "12/2137/1445.webp")))
    #expect(tile.width == 512 && tile.height == 512)
    // Case ref-42-interlaken.
    #expect(tile.pixel(237, 454) == [0x82, 0x38, 0x00])
  }

  @Test func aLosslessEncodeDecodesToTheSamePixels() throws {
    // Every value of every channel, no neighbours alike, and a second image from the terrain.
    var state: UInt32 = 1
    let noise = (0..<512 * 512 * 3).map { _ in
      state = state &* 1_664_525 &+ 1_013_904_223
      return UInt8(truncatingIfNeeded: state >> 24)
    }
    let noisy = Image(width: 512, height: 512, rgb: noise)
    #expect(try Self.decode(Self.encode(noisy)) == noisy)

    let tile = try Self.decode(Data(contentsOf: Self.testdata.appending(path: "12/2137/1445.webp")))
    #expect(try Self.decode(Self.encode(tile)) == tile)
  }

  @Test func refusesWhatIsNoWebP() {
    var width: Int32 = 0
    var height: Int32 = 0
    let text = Array("<html>not a tile</html>".utf8)
    #expect(WebPGetInfo(text, text.count, &width, &height) == 0)
  }

  @Test func severalThreadsDecodeAtOnce() async throws {
    let file = try Data(contentsOf: Self.testdata.appending(path: "12/2137/1445.webp"))
    let expected = try Self.decode(file)
    try await withThrowingTaskGroup(of: Bool.self) { group in
      for _ in 0..<8 { group.addTask { try Self.decode(file) == expected } }
      for try await same in group { #expect(same) }
    }
  }
}
