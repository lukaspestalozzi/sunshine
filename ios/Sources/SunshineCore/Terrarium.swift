// The elevation tiles of TERR-1: lossless WebP files of 512 × 512 px whose colours are heights.
// The app, the case runner and the timing tests decode with these functions, on every system.
import CWebPDecoder
import Foundation

/// The height that a pixel's colour stands for, in metres (TERR-1). Exact: 24 bits of colour fit in
/// a `Float`.
@inlinable public func terrariumHeight(r: UInt8, g: UInt8, b: UInt8) -> Float {
  Float(r) * 256 + Float(g) + Float(b) / 256 - 32768
}

/// A decoded elevation tile: the height at each pixel's centre, in metres.
public final class ElevationTile: Sendable {
  /// The side of every tile of the source, in pixels.
  public static let side = 512

  public let key: TileKey
  /// The side of this tile in pixels: `ElevationTile.side`, but for a case that states a smaller
  /// tile (`SizedTiles`).
  public let size: Int
  /// The heights row by row from the top, each row from the left: `size * size` of them.
  public let heights: [Float]

  /// A tile of heights that are known already. `heights` holds `size * size` of them.
  public init(key: TileKey, size: Int = ElevationTile.side, heights: [Float]) {
    precondition(size > 0 && heights.count == size * size, "a tile of \(size) × \(size) px has \(size * size) heights")
    self.key = key
    self.size = size
    self.heights = heights
  }

  /// The height at the centre of a pixel; columns and rows count from 0 at the top left.
  public func height(column: Int, row: Int) -> Float { heights[row * size + column] }
}

/// Why a file is no elevation tile. The tile is then unavailable (TERR-1).
public enum DecodeFailure: Error, Hashable, Sendable {
  /// It is no WebP file, or one that does not decode, such as a file that was cut off.
  case notWebP
  /// It has another size than 512 × 512 px: width, height.
  case wrongSize(Int, Int)
  /// A height lies below −1000 m or above 15 383.5 m.
  case heightOutOfRange
}

/// Decodes an elevation tile (TERR-1): the exact RGB values of the file, without colour conversion,
/// premultiplied alpha or resampling. It reads the size from the header first, so that a file of
/// another size is refused before anything is allocated for its pixels.
public func decodeElevationTile(_ webp: Data, key: TileKey) throws -> ElevationTile {
  let side = ElevationTile.side
  let rgb = try webp.withUnsafeBytes { (file: UnsafeRawBufferPointer) throws -> [UInt8] in
    let bytes = file.bindMemory(to: UInt8.self).baseAddress
    var width: Int32 = 0
    var height: Int32 = 0
    guard file.count > 0, WebPGetInfo(bytes, file.count, &width, &height) != 0 else { throw DecodeFailure.notWebP }
    guard Int(width) == side, Int(height) == side else { throw DecodeFailure.wrongSize(Int(width), Int(height)) }
    let size = side * side * 3
    return try [UInt8](unsafeUninitializedCapacity: size) { buffer, count in
      guard WebPDecodeRGBInto(bytes, file.count, buffer.baseAddress, size, Int32(side * 3)) != nil else {
        throw DecodeFailure.notWebP
      }
      count = size
    }
  }
  var lowest = Float.infinity
  var highest = -Float.infinity
  let heights = [Float](unsafeUninitializedCapacity: side * side) { out, count in
    rgb.withUnsafeBufferPointer { rgb in
      for i in 0..<side * side {
        let h = terrariumHeight(r: rgb[3 * i], g: rgb[3 * i + 1], b: rgb[3 * i + 2])
        out[i] = h
        lowest = h < lowest ? h : lowest
        highest = h > highest ? h : highest
      }
    }
    count = side * side
  }
  guard lowest >= -1000, highest <= 15383.5 else { throw DecodeFailure.heightOutOfRange }
  return ElevationTile(key: key, heights: heights)
}
