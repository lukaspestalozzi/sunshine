// The one pattern that means unknown (LOOK-3): stripes of Hatch, 2 pt in every 8 pt, at 45° on Fog
// (decision 11). The map, the tape and the legend all take it from here.

public struct Hatching: Sendable, Hashable {
  /// Across the stripes, in pt.
  public static let period = 8.0
  public static let stripe = 2.0
  /// Along x or y from one stripe to the next: the period across, times √2.
  public static let step = period * 2.0.squareRoot()

  /// The place that the pattern is fixed to: on the map a place of the terrain.
  public var originX, originY: Double

  public init(originX: Double = 0, originY: Double = 0) {
    self.originX = originX
    self.originY = originY
  }

  /// Whether a point lies on a stripe. A stripe is centred on `x + y = originX + originY + n · step`.
  public func isStripe(x: Double, y: Double) -> Bool {
    let across = (x + y - originX - originY) / 2.0.squareRoot()
    let place = across - (across / Self.period).rounded() * Self.period
    return abs(place) <= Self.stripe / 2
  }

  /// The middle lines of the stripes that touch a rectangle, each from its bottom left to its top
  /// right: drawn `stripe` pt wide and cut at the rectangle, they are the pattern.
  public func lines(in rect: LayoutRect) -> [(from: (x: Double, y: Double), to: (x: Double, y: Double))] {
    guard rect.width > 0, rect.height > 0 else { return [] }
    let origin = originX + originY
    let reach = Self.stripe
    let first = ((rect.x + rect.y - reach - origin) / Self.step).rounded(.up)
    let last = ((rect.x + rect.width + rect.y + rect.height + reach - origin) / Self.step).rounded(.down)
    guard first <= last else { return [] }
    let top = rect.y - reach
    let bottom = rect.y + rect.height + reach
    return stride(from: first, through: last, by: 1).map { n in
      let sum = origin + n * Self.step
      return (from: (x: sum - bottom, y: bottom), to: (x: sum - top, y: top))
    }
  }
}
