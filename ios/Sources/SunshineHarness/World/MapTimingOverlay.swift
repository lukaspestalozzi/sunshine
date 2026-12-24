import Foundation
import SunshineAgent
import SunshineCore
import SunshinePlatform

// The overlay checks of STEPS 6.12: which class each counted pixel of the map has. The simulator gives
// the window's pixels. The model draws nothing: there the app's cells stand in for them, painted on a
// raster of 1 pt; a place without a cell is untinted and one without a map tile is blank, as they would
// look. Package 13. Trust-critical (QA-8).

enum OverlayClass: String, Sendable {
  case sun, shade, unknown
}

/// The overlay's colours at an opacity, over a white map (LOOK-3).
struct OverlayColours: Sendable {
  static let white = Colour8(255, 255, 255)
  let shade, fog, hatch: Colour8

  init(opacity: Double) {
    func over(_ c: Colour8) -> Colour8 {
      let mix = c.channels.map { Int((255 + (Double($0) - 255) * opacity).rounded()) }
      return Colour8(mix[0], mix[1], mix[2])
    }
    shade = over(Colour8(0x3A, 0x64, 0x96))
    fog = over(Colour8(0xE1, 0xE6, 0xEB))
    hatch = over(Colour8(0x66, 0x71, 0x7D))
  }

  /// Whether a pixel may stand in an area of the class; for `unknown` both colours must be there too.
  func fits(_ c: Colour8, _ expected: OverlayClass) -> Bool {
    switch expected {
    case .sun: c.difference(Self.white) <= 8
    case .shade: c.difference(shade) <= 8
    case .unknown: Pixels.isMix(c, hatch, fog)
    }
  }
}

/// Judges an area pixel by pixel.
struct OverlayJudge {
  let expected: OverlayClass
  let colours: OverlayColours
  private var counted = 0
  private var hasFog = false
  private var hasHatch = false

  init(_ expected: OverlayClass, _ colours: OverlayColours) {
    self.expected = expected
    self.colours = colours
  }

  mutating func add(_ c: Colour8, at p: ScreenPoint) throws {
    counted += 1
    guard colours.fits(c, expected) else {
      throw StepError("the pixel at (\(Layout.short(p.x)), \(Layout.short(p.y))) pt is \(c), not \(expected.rawValue)")
    }
    guard expected == .unknown else { return }
    hasFog = hasFog || c.difference(colours.fog) <= 8
    hasHatch = hasHatch || c.difference(colours.hatch) <= 8
  }

  func finish() throws {
    guard counted > 0 else { throw StepError("no pixel of the map counts there") }
    guard expected != .unknown || hasFog && hasHatch else { throw StepError("there is no hatching") }
  }
}

/// The `Overlay opacity` that a step has chosen, 0 to 1, and how many frames of the map the app had drawn by
/// then. S stands still while a step chooses it: at that instant there are frames of the old value, those that
/// the thumb passed on its way, and frames of the new one.
struct ChosenOpacity: Equatable {
  var value: Double
  var frames: Int

  /// Whether the map may have drawn its overlay so in its `index`th frame.
  func allows(_ frame: FrameReport, at index: Int) -> Bool {
    index < frames || frame.overlays.allSatisfy { abs($0.opacity - value) < 0.005 }
  }

  /// The slider's stop after an arrow key; nil: no key that moves it.
  func percent(after key: Key) -> Int? {
    let now = Int((value * 100).rounded())
    return switch key {
    case .arrowRight, .arrowUp: min(now + 10, 90)
    case .arrowLeft, .arrowDown: max(now - 10, 20)
    default: nil
    }
  }
}

extension World {
  /// Steps 144 and 145.
  func checkOverlay(_ expected: OverlayClass, in area: ScreenRect) async throws {
    guard !device.kind.isModel else { return try await checkCells(expected, in: area) }
    var judge = OverlayJudge(expected, overlayColours())
    try await countedPixels(in: area) { try judge.add($0, at: $1) }
    try judge.finish()
  }

  /// The colours at the `Overlay opacity` that the scenario has chosen: the app is never asked for it.
  func overlayColours() -> OverlayColours { OverlayColours(opacity: overlayOpacity.value) }

  /// The `Overlay opacity` that the scenario's own steps have led to: 60 % until one says otherwise (CFG-1).
  var overlayOpacity: ChosenOpacity {
    extras["map-opacity"] as? ChosenOpacity ?? ChosenOpacity(value: Self.standardOpacity, frames: 0)
  }
  static let standardOpacity = 0.6
  static let opacitySetting = "Overlay opacity"

  /// A step has chosen a value of the setting (33, 86, 89) or put it back (34, 42; nil). One that is not among
  /// the slider's stops counts as not stored (STATE-4). `frames`: how many the app has drawn by then, where it
  /// runs.
  func choosesOpacity(_ written: String?, after frames: Int? = nil) {
    let percent = (written?.wholeMatch(of: /(\d+) %/)).flatMap { Int($0.1) }
    let isStop = percent.map { (20...90).contains($0) && $0 % 10 == 0 } ?? false
    extras["map-opacity"] = ChosenOpacity(
      value: isStop ? Double(percent ?? 0) / 100 : Self.standardOpacity, frames: frames ?? earlierRecords.frames.count)
  }

  static func isOpacity(_ target: Target?) -> Bool {
    target == .id("setting-overlay-opacity") || target == .text(opacitySetting)
  }

  /// An arrow key has moved the slider by a stop (step 86); it stays at its ends.
  func movesOpacity(by key: Key) async throws {
    guard let next = overlayOpacity.percent(after: key) else { return }
    choosesOpacity("\(next) %", after: try await records().frames.count)
  }

  /// Gives every counted pixel of the map in an area, in bands: a whole window is millions of them.
  func countedPixels(in area: ScreenRect, _ body: (Colour8, ScreenPoint) throws -> Void) async throws {
    let layout = try await Layout(of: self)
    let counts = try layout.countsOnMap()
    guard let area = area.intersection(try layout.window()) else { throw StepError("the area is not in the window") }
    let band = 50.0
    for y in stride(from: area.y, to: area.maxY, by: band) {
      let part = ScreenRect(x: area.x, y: y, width: area.width, height: min(band, area.maxY - y))
      guard Self.wholePixels(of: part, scale: try await device.screen.window().scale) != nil else { continue }
      let (pixels, frame) = try await pixels(in: part)
      let size = (x: frame.width / Double(pixels.width), y: frame.height / Double(pixels.height))
      for row in 0..<pixels.height {
        for column in 0..<pixels.width {
          let p = ScreenPoint(
            x: frame.x + (Double(column) + 0.5) * size.x, y: frame.y + (Double(row) + 0.5) * size.y)
          if let c = pixels[column, row], counts(p) { try body(c, p) }
        }
      }
    }
  }

  /// The same on the model, from the cells.
  private func checkCells(_ expected: OverlayClass, in area: ScreenRect) async throws {
    guard case .cells(let cells) = try await device.side.read(.overlayCells(area)),
      case .tiles(let tiles) = try await device.side.read(.drawnTiles)
    else { throw StepError("the app does not say what the map shows") }
    let layout = try await Layout(of: self)
    guard let area = area.intersection(try layout.window()) else { throw StepError("the area is not in the window") }
    // Neither the crosshair nor the line nor the dot covers a cell: only the floating elements that the
    // app itself places are left out.
    let covers = (Layout.floating + ["location-notice"]).compactMap { id -> ScreenRect? in
      guard let i = try? layout.snapshot.find(.id(id)) else { return nil }
      return try? layout.bounds(i)
    }
    var raster = CellRaster(area)
    for tile in tiles {
      raster.paint(ScreenRect(x: tile.x, y: tile.y, width: tile.width, height: tile.height), OverlayClass.sun.rawValue)
    }
    // Over a blank place an overlay has another colour than over the map.
    for cell in cells { raster.paint(cell.frame, cell.state, onlyOverMap: true) }
    var counted = 0
    for (p, state) in raster.places where !covers.contains(where: { $0.contains(p) }) {
      counted += 1
      guard state == expected.rawValue else {
        let found = state.isEmpty ? "blank" : state
        throw StepError(
          "the map at (\(Layout.short(p.x)), \(Layout.short(p.y))) pt is \(found), not \(expected.rawValue)")
      }
    }
    guard counted > 0 else { throw StepError("no pixel of the map counts there") }
  }
}

/// The classes of an area's places, 1 pt apart; an empty one is blank.
struct CellRaster {
  let area: ScreenRect
  private let columns, rows: Int
  private var classes: [String]

  init(_ area: ScreenRect) {
    self.area = area
    (columns, rows) = (max(1, Int(area.width)), max(1, Int(area.height)))
    classes = Array(repeating: "", count: columns * rows)
  }

  mutating func paint(_ frame: ScreenRect, _ name: String, onlyOverMap: Bool = false) {
    // The places whose middle lies in the frame.
    func places(_ from: Double, _ to: Double, _ origin: Double, _ count: Int) -> Range<Int> {
      let first = min(max(Int((from - origin - 0.5).rounded(.up)), 0), count)
      return first..<max(first, min(max(Int((to - origin - 0.5).rounded(.up)), 0), count))
    }
    for y in places(frame.y, frame.maxY, area.y, rows) {
      for x in places(frame.x, frame.maxX, area.x, columns) where !onlyOverMap || !classes[y * columns + x].isEmpty {
        classes[y * columns + x] = name
      }
    }
  }

  var places: [(ScreenPoint, String)] {
    classes.enumerated().map { i, name in
      (ScreenPoint(x: area.x + Double(i % columns) + 0.5, y: area.y + Double(i / columns) + 0.5), name)
    }
  }
}
