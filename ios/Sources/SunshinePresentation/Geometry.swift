// Sizes and places on the screen in pt, as the layout functions calculate with them: the portable
// modules have no Core Graphics.

public struct LayoutSize: Sendable, Hashable, Codable {
  public var width, height: Double

  public init(width: Double, height: Double) {
    self.width = width
    self.height = height
  }

  public static let zero = LayoutSize(width: 0, height: 0)
}

public struct LayoutRect: Sendable, Hashable, Codable {
  public var x, y, width, height: Double

  public init(x: Double, y: Double, width: Double, height: Double) {
    self.x = x
    self.y = y
    self.width = width
    self.height = height
  }

  public static let zero = LayoutRect(x: 0, y: 0, width: 0, height: 0)
}

/// What the system's bars and the device's shape take from the window.
public struct LayoutInsets: Sendable, Hashable, Codable {
  public var top, left, bottom, right: Double

  public init(top: Double = 0, left: Double = 0, bottom: Double = 0, right: Double = 0) {
    self.top = top
    self.left = left
    self.bottom = bottom
    self.right = right
  }
}
