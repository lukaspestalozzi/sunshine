import Foundation
import SunshineAgent

// Which pixels the drawing checks of STEPS 6.11 read: of a point, of an element, of the square around
// a point (230). They come from the app's own window through the agent, in sRGB (spike S2); the model
// has none. Package 12. Trust-critical (QA-8).

extension World {
  /// The whole pixels that lie inside an area of the window, and the area that they fill.
  func pixels(in area: ScreenRect) async throws -> (pixels: Pixels, frame: ScreenRect) {
    let window = try await device.screen.window()
    let whole = ScreenRect(x: 0, y: 0, width: window.width, height: window.height)
    guard let part = area.intersection(whole), let frame = Self.wholePixels(of: part, scale: window.scale) else {
      throw StepError("there is no pixel in \(area.written)")
    }
    let pixels = try Pixels(try await device.side.pixels(PixelArea(frame)))
    guard pixels.width == Int((frame.width * window.scale).rounded()),
      pixels.height == Int((frame.height * window.scale).rounded())
    else { throw StepError("the device gave \(pixels.width) × \(pixels.height) pixels for \(frame.written)") }
    return (pixels, frame)
  }

  /// Without the pixels that lie in the area only in part: they show what is beside it too.
  static func wholePixels(of area: ScreenRect, scale: Double) -> ScreenRect? {
    // An edge that rounding has put just beside a pixel's own is that pixel's.
    let (left, top) = (((area.x * scale) - 1e-3).rounded(.up), ((area.y * scale) - 1e-3).rounded(.up))
    let (right, bottom) = (((area.maxX * scale) + 1e-3).rounded(.down), ((area.maxY * scale) + 1e-3).rounded(.down))
    guard right > left, bottom > top else { return nil }
    return ScreenRect(x: left / scale, y: top / scale, width: (right - left) / scale, height: (bottom - top) / scale)
  }

  /// The colour of the pixel that holds a point.
  func colour(at p: ScreenPoint) async throws -> Colour8 {
    let scale = try await device.screen.window().scale
    let area = ScreenRect(
      x: (p.x * scale + 1e-6).rounded(.down) / scale, y: (p.y * scale + 1e-6).rounded(.down) / scale,
      width: 1 / scale, height: 1 / scale)
    guard let colour = try await pixels(in: area).pixels.colours.first ?? nil else { throw StepError("no pixel") }
    return colour
  }

  /// The pixels of an element as far as it is in view.
  func pixels(of target: Target) async throws -> Pixels {
    let layout = try await Layout(of: self)
    let i = try layout.snapshot.elementOrLink(target).element
    var visible: ScreenRect? = try layout.bounds(target)
    var at = layout.snapshot.scroller(of: i)
    while let s = at {
      visible = layout.snapshot.visibleArea(of: s).flatMap { area in visible?.intersection(area) }
      at = layout.snapshot.scroller(of: s)
    }
    guard let visible, visible.intersection(layout.snapshot.elements[0].frame) != nil else {
      throw StepError("\(target) is not in view")
    }
    return try await pixels(in: visible).pixels
  }

  // MARK: Hatching (230)

  /// The app rounds no corner of a swatch by more than this, in pt.
  static let largestCorner = 12.0

  /// The pixels of the 16 × 16 pt square around a point, as far as it lies inside the element drawn
  /// there; those that do not count are nil.
  func hatching(around written: WrittenPoint) async throws -> Pixels {
    let p = try await point(written)
    let square = ScreenRect(x: p.x - 8, y: p.y - 8, width: 16, height: 16)
    let layout = try await Layout(of: self)
    let holder: ScreenRect
    let counts: (ScreenPoint) -> Bool
    switch written {
    case .centre(let target):
      holder = try layout.bounds(target)
      counts = { Self.isInRounded($0, holder, radius: Self.largestCorner) }
    case .tape, .needle:
      holder = try layout.bounds(.id("time-tape-strip"))
      counts = { _ in true }
    case .crosshair, .position:
      holder = try layout.window()
      counts = try layout.countsOnMap()
    }
    guard let area = square.intersection(holder) else { throw StepError("the point lies outside \(holder.written)") }
    var (pixels, frame) = try await self.pixels(in: area)
    let size = (x: frame.width / Double(pixels.width), y: frame.height / Double(pixels.height))
    for y in 0..<pixels.height {
      for x in 0..<pixels.width
      where !counts(ScreenPoint(x: frame.x + (Double(x) + 0.5) * size.x, y: frame.y + (Double(y) + 0.5) * size.y)) {
        pixels[x, y] = nil
      }
    }
    guard pixels.colours.contains(where: { $0 != nil }) else { throw StepError("no pixel around the point counts") }
    return pixels
  }

  /// Whether a point lies in a rectangle less its corners.
  static func isInRounded(_ p: ScreenPoint, _ r: ScreenRect, radius: Double) -> Bool {
    let radius = min(radius, r.width / 2, r.height / 2)
    let dx = max(r.x + radius - p.x, p.x - (r.maxX - radius), 0)
    let dy = max(r.y + radius - p.y, p.y - (r.maxY - radius), 0)
    return hypot(dx, dy) <= radius
  }
}

extension Layout {
  /// Half the width of the sun line with its edge, at most, in pt.
  static let sunLineHalf = 2.5

  /// Which places of the map count for the overlay (STEPS 6.12): none within 2 pt of the crosshair, of
  /// the sun line with its symbol and of the position dot or its circle, and none under a floating
  /// element.
  func countsOnMap() throws -> (ScreenPoint) -> Bool {
    func shown(_ id: String) throws -> ScreenRect? { try snapshot.find(.id(id)).map { try bounds($0) } }
    let boxes = try ["crosshair", "sun-symbol", "position-dot", "position-accuracy"].compactMap(shown)
    var covers = boxes.map { $0.inset(by: -2) }
    covers += try (Self.floating + ["location-notice"]).compactMap(shown)
    var line: (ScreenPoint, ScreenPoint)?
    if let whole = try shown("sun-line") {
      // It runs from the crosshair to its symbol; its box holds much more than the line.
      if let from = try shown("crosshair"), let to = try shown("sun-symbol") {
        line = (from.centre, to.centre)
      } else {
        covers.append(whole.inset(by: -2))
      }
    }
    return { [covers, line] p in
      if covers.contains(where: { $0.contains(p) }) { return false }
      return line.map { Self.distance(p, $0.0, $0.1) > 2 + Self.sunLineHalf } ?? true
    }
  }

  /// From a point to the line between two others.
  static func distance(_ p: ScreenPoint, _ a: ScreenPoint, _ b: ScreenPoint) -> Double {
    let (dx, dy) = (b.x - a.x, b.y - a.y)
    let length = dx * dx + dy * dy
    let share = length == 0 ? 0 : min(max(((p.x - a.x) * dx + (p.y - a.y) * dy) / length, 0), 1)
    return hypot(p.x - a.x - share * dx, p.y - a.y - share * dy)
  }
}
