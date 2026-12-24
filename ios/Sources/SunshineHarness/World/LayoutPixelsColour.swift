import Foundation
import SunshineAgent

// What the drawing checks of STEPS 6.11 read from pixels: a colour, the background and the foreground
// of an element (136), their contrast (137) and the hatching (230). Package 12. Trust-critical (QA-8).

/// A colour of sRGB with 8 bits per channel.
struct Colour8: Hashable, Sendable, CustomStringConvertible {
  var r, g, b: Int

  init(_ r: Int, _ g: Int, _ b: Int) { (self.r, self.g, self.b) = (r, g, b) }
  init(_ channels: [UInt8]) { self.init(Int(channels[0]), Int(channels[1]), Int(channels[2])) }

  var channels: [Int] { [r, g, b] }
  var description: String { String(format: "#%02X%02X%02X", r, g, b) }

  /// The largest difference in a channel.
  func difference(_ o: Colour8) -> Int { max(abs(r - o.r), abs(g - o.g), abs(b - o.b)) }
  /// The square of the distance in RGB.
  func squared(_ o: Colour8) -> Int {
    (r - o.r) * (r - o.r) + (g - o.g) * (g - o.g) + (b - o.b) * (b - o.b)
  }

  /// WCAG 2's relative luminance.
  var luminance: Double {
    let linear = channels.map { c in
      let c = Double(c) / 255
      return c <= 0.04045 ? c / 12.92 : pow((c + 0.055) / 1.055, 2.4)
    }
    return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2]
  }
  func contrast(_ o: Colour8) -> Double {
    let (a, b) = (luminance, o.luminance)
    return (max(a, b) + 0.05) / (min(a, b) + 0.05)
  }
}

/// The pixels of an area, row by row from the top; nil: a pixel that does not count.
struct Pixels: Sendable {
  var width, height: Int
  var colours: [Colour8?]

  init(width: Int, height: Int, colours: [Colour8?]) {
    (self.width, self.height, self.colours) = (width, height, colours)
  }

  init(_ block: PixelBlock) throws {
    let bytes = [UInt8](block.rgba.data)
    guard block.width > 0, block.height > 0, bytes.count == block.width * block.height * 4 else {
      throw StepError("\(bytes.count) bytes are no \(block.width) × \(block.height) pixels")
    }
    let colours = stride(from: 0, to: bytes.count, by: 4).map { (at: Int) -> Colour8? in
      Colour8(Int(bytes[at]), Int(bytes[at + 1]), Int(bytes[at + 2]))
    }
    self.init(width: block.width, height: block.height, colours: colours)
  }

  subscript(x: Int, y: Int) -> Colour8? {
    get { colours[y * width + x] }
    set { colours[y * width + x] = newValue }
  }

  // MARK: Background and foreground (136)

  /// The most common colour of some; of two that are as common, the one farther from `origin`.
  private static func mostCommon(_ colours: [Colour8], farFrom origin: Colour8? = nil) -> Colour8? {
    var counts: [Colour8: Int] = [:]
    for c in colours { counts[c, default: 0] += 1 }
    func rank(_ c: Colour8) -> [Int] { [origin.map { c.squared($0) } ?? 0, c.r, c.g, c.b] }
    return counts.max { a, b in
      a.value == b.value ? rank(a.key).lexicographicallyPrecedes(rank(b.key)) : a.value < b.value
    }?.key
  }

  func background() throws -> Colour8 {
    guard let most = Self.mostCommon(colours.compactMap { $0 }) else { throw StepError("the element has no pixels") }
    return most
  }

  /// STEPS 136, word by word.
  func foreground() throws -> Colour8 {
    let ground = try background()
    let others = colours.compactMap { $0 }.filter { $0.difference(ground) > 8 }
    guard let largest = others.map({ $0.squared(ground) }).max() else {
      throw StepError("the element has no foreground: all its pixels are \(ground)")
    }
    // Distances of at least 0.97 of the largest one, as squares.
    let far = others.filter { Double($0.squared(ground)) >= 0.97 * 0.97 * Double(largest) }
    let seed = Self.mostCommon(far, farFrom: ground)!.channels
    let from = ground.channels
    let blends = others.map(\.channels).filter { c in
      (0..<3).allSatisfy { k in
        let up = seed[k] >= from[k] ? 1 : -1
        let way = (c[k] - from[k]) * up
        return way >= -2 && way <= (seed[k] - from[k]) * up + 8
      }
    }
    let farthest = (0..<3).map { (k: Int) -> Int in
      let values: [Int] = blends.map { $0[k] }
      return values.max { abs($0 - from[k]) < abs($1 - from[k]) } ?? seed[k]
    }
    return Colour8(farthest[0], farthest[1], farthest[2])
  }

  // MARK: Hatching (230)

  /// Why the pixels are no diagonal stripes of `stripe` on `ground`; nil: they are. `scale`: pixels per
  /// pt.
  func notHatched(_ stripe: Colour8, on ground: Colour8, tolerance: Int?, scale: Double) -> String? {
    var stripes = 0
    var grounds = 0
    for c in colours.compactMap({ $0 }) {
      guard Self.isMix(c, stripe, ground) else { return "the pixel \(c) is no mix of \(stripe) and \(ground)" }
      if c.squared(stripe) < c.squared(ground) {
        stripes += 1
        if let tolerance, c.difference(stripe) > tolerance { return "a stripe's pixel is \(c)" }
      } else {
        grounds += 1
      }
    }
    guard stripes > 0 else { return "there is no stripe" }
    guard grounds > 0 else { return "there is no gap between the stripes" }
    return Self.isDiagonal(slope(stripe, ground, scale: scale)) ? nil : "the stripes are not diagonal"
  }

  /// Whether every channel lies within ±8 of one mix of the two colours.
  static func isMix(_ c: Colour8, _ a: Colour8, _ b: Colour8) -> Bool {
    var (low, high) = (0.0, 1.0)
    for ((c, a), b) in zip(zip(c.channels, a.channels), b.channels) {
      let way = Double(a - b)
      if way == 0 {
        if abs(c - b) > 8 { return false }
        continue
      }
      let ends = [(Double(c - b) - 8) / way, (Double(c - b) + 8) / way]
      low = max(low, ends.min()!)
      high = min(high, ends.max()!)
    }
    return low <= high + 1e-9
  }

  /// The sums of the products of the differences to the right and down: they say which way the edges
  /// run, and how much they agree.
  private func slope(_ stripe: Colour8, _ ground: Colour8, scale: Double) -> (xx: Double, yy: Double, xy: Double) {
    // Smoothed over about 2 pt first, the width of a stripe: an edge that is drawn in steps of a pt or
    // two runs the way of its steps.
    let half = Int(scale.rounded())
    let length = Double(max(1, stripe.squared(ground)))
    let shares: [Double?] = colours.map { colour in
      guard let c = colour else { return nil }
      let along = (0..<3).map { (c.channels[$0] - ground.channels[$0]) * (stripe.channels[$0] - ground.channels[$0]) }
      return Double(along.reduce(0, +)) / length
    }
    /// The mean around a pixel; nil where the window or a pixel of it does not count.
    func mean(_ x: Int, _ y: Int) -> Double? {
      guard x >= half, y >= half, x + half < width, y + half < height else { return nil }
      var sum = 0.0
      for row in (y - half)...(y + half) {
        for k in (row * width + x - half)...(row * width + x + half) {
          guard let share = shares[k] else { return nil }
          sum += share
        }
      }
      return sum
    }
    let means = (0..<(width * height)).map { mean($0 % width, $0 / width) }
    var sum = (xx: 0.0, yy: 0.0, xy: 0.0)
    for y in 0..<max(0, height - 1) {
      for x in 0..<max(0, width - 1) {
        let i = y * width + x
        guard let a = means[i], let b = means[i + 1], let c = means[i + width], let d = means[i + width + 1] else {
          continue
        }
        // Over four pixels, both differences belong to one place.
        let (dx, dy) = ((b + d - a - c) / 2, (c + d - a - b) / 2)
        sum = (sum.xx + dx * dx, sum.yy + dy * dy, sum.xy + dx * dy)
      }
    }
    return sum
  }

  /// Stripes run one way: the edges agree. Neither level nor upright: 20° or more from both.
  private static func isDiagonal(_ s: (xx: Double, yy: Double, xy: Double)) -> Bool {
    let all = s.xx + s.yy
    guard all > 0, hypot(s.xx - s.yy, 2 * s.xy) / all >= 0.5 else { return false }
    let across = abs(atan2(2 * s.xy, s.xx - s.yy) / 2 * 180 / .pi)
    return across >= 20 && across <= 70
  }
}
