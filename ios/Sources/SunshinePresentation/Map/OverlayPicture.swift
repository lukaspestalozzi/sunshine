// The cells of an overlay as pictures of one pixel per cell (OVL-5), for a layer that enlarges them
// without smoothing: Shade where there is shade, clear in sun, and apart from it where the pattern of
// unknown shows. The layer's opacity tints both together, so nothing is tinted twice.
import SunshineCore

public struct OverlayPicture: Sendable, Equatable {
  /// In pixels.
  public let width, height: Int
  /// Shade; four bytes per pixel: red, green, blue and alpha, each 255 or 0 of it.
  public let shade: [UInt8]
  /// In the same form: opaque where the pattern shows. nil: no cell is unknown.
  public let unknown: [UInt8]?

  public init(_ cells: OverlayCells) {
    (width, height) = (cells.grid.columns, cells.grid.rows)
    let tint = Palette.shade
    shade = Self.pixels(cells, .shade, (tint.red, tint.green, tint.blue, 255))
    unknown =
      cells.states.contains(SunState.unknown.rawValue)
      ? Self.pixels(cells, .unknown, (0, 0, 0, 255)) : nil
  }

  private static func pixels(
    _ cells: OverlayCells, _ state: SunState, _ colour: (UInt8, UInt8, UInt8, UInt8)
  ) -> [UInt8] {
    let wanted = state.rawValue
    return cells.states.withUnsafeBufferPointer { states in
      [UInt8](unsafeUninitializedCapacity: 4 * states.count) { out, count in
        for n in 0..<states.count {
          let isIt = states[n] == wanted
          out.initializeElement(at: 4 * n, to: isIt ? colour.0 : 0)
          out.initializeElement(at: 4 * n + 1, to: isIt ? colour.1 : 0)
          out.initializeElement(at: 4 * n + 2, to: isIt ? colour.2 : 0)
          out.initializeElement(at: 4 * n + 3, to: isIt ? colour.3 : 0)
        }
        count = 4 * states.count
      }
    }
  }
}
