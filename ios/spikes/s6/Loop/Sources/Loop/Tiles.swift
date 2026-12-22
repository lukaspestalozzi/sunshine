import CWebP
import Foundation

/// The version of the libwebp that is linked.
public func webPVersion() -> Int { Int(WebPGetDecoderVersion()) }

/// The heights of one pinned elevation tile, 512 x 512 (TERR-1).
final class Tile {
  let heights: UnsafeMutablePointer<Float>
  init(heights: UnsafeMutablePointer<Float>) { self.heights = heights }
  deinit { heights.deallocate() }
}

/// The pinned tiles of a folder, each decoded once and then kept in memory.
public final class Tiles: @unchecked Sendable {
  private let folder: String
  private let lock = NSLock()
  private var held: [Int: Tile?] = [:]

  public init(folder: String) { self.folder = folder }

  public var count: Int {
    lock.lock()
    defer { lock.unlock() }
    return held.values.filter { $0 != nil }.count
  }

  func tile(_ zoom: Int, _ x: Int, _ y: Int) -> Tile? {
    let key = zoom << 40 | x << 20 | y
    lock.lock()
    defer { lock.unlock() }
    if let known = held[key] { return known }
    let tile = decode("\(folder)/\(zoom)/\(x)/\(y).webp")
    held[key] = .some(tile)
    return tile
  }

  private func decode(_ path: String) -> Tile? {
    guard let data = FileManager.default.contents(atPath: path) else { return nil }
    let side = 512
    var rgb = [UInt8](repeating: 0, count: side * side * 3)
    let decoded = data.withUnsafeBytes { bytes in
      WebPDecodeRGBInto(
        bytes.bindMemory(to: UInt8.self).baseAddress, bytes.count, &rgb, side * side * 3, Int32(side * 3))
    }
    if decoded == nil { return nil }
    let heights = UnsafeMutablePointer<Float>.allocate(capacity: side * side)
    for index in 0..<(side * side) {
      let r = Float(rgb[index * 3])
      let g = Float(rgb[index * 3 + 1])
      let b = Float(rgb[index * 3 + 2])
      heights[index] = r * 256 + g + b / 256 - 32768
    }
    return Tile(heights: heights)
  }
}

/// Reads heights of one zoom and remembers the last tile, so that a ray takes no lock per sample.
struct Cursor {
  private let tiles: Tiles
  private let zoom: Int
  /// Pixels of the whole world at this zoom.
  private let world: Double
  private var x = -1
  private var y = -1
  private var tile: Tile?

  init(_ tiles: Tiles, zoom: Int) {
    self.tiles = tiles
    self.zoom = zoom
    world = Double(512 << zoom)
  }

  private mutating func pixel(_ px: Int, _ py: Int) -> Float {
    if px >> 9 != x || py >> 9 != y {
      x = px >> 9
      y = py >> 9
      tile = tiles.tile(zoom, x, y)
    }
    guard let tile else { return .nan }
    return tile.heights[(py & 511) << 9 | (px & 511)]
  }

  /// The height at a place of the map's unit square, bilinear between pixel centres; NaN without data.
  mutating func height(_ u: Double, _ v: Double) -> Double {
    let px = u * world - 0.5
    let py = v * world - 0.5
    let left = Int(px)
    let top = Int(py)
    let across = Float(px - Double(left))
    let down = Float(py - Double(top))
    let a = pixel(left, top)
    let b = pixel(left + 1, top)
    let c = pixel(left, top + 1)
    let d = pixel(left + 1, top + 1)
    let upper = a + (b - a) * across
    let lower = c + (d - c) * across
    return Double(upper + (lower - upper) * down)
  }
}
