// Elevation tiles and their heights (TERR-1). Placeholder with D4.1's signatures, so that the
// modules above compile: package 03 owns this file and its version replaces it.
import Foundation

/// A decoded elevation tile: 512 × 512 heights in metres.
public final class ElevationTile: Sendable {
  public let key: TileKey
  private let heights: [Float]

  /// `heights`: row by row, 512 · 512 values.
  public init(key: TileKey, heights: [Float]) {
    self.key = key
    self.heights = heights
  }

  public func height(column: Int, row: Int) -> Float { heights[row * 512 + column] }
}

public enum DecodeFailure: Error, Equatable {
  case notWebP
  case wrongSize(Int, Int)
  case heightOutOfRange
}

public func decodeElevationTile(_ webp: Data, key: TileKey) throws -> ElevationTile { throw DecodeFailure.notWebP }

public func terrariumHeight(r: UInt8, g: UInt8, b: UInt8) -> Float { 0 }
