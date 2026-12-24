import SunshineAgent
import SunshineCore
import Testing

@testable import SunshineHarness

@Suite("The layout checks")
struct LayoutPixelsGeometryTests {
  typealias Box = (Double, Double, Double, Double)

  func rect(_ b: Box) -> ScreenRect { ScreenRect(x: b.0, y: b.1, width: b.2, height: b.3) }

  /// The map screen of 400 × 850 pt with a panel that holds a headline and a list whose second row is
  /// scrolled out of view.
  func screen(_ boxes: [String: Box], headline: Box = (16, 620, 300, 24)) -> [ElementSnapshot] {
    func element(_ id: String, _ role: String, _ box: Box, _ children: [Int] = []) -> ElementSnapshot {
      var e = ElementSnapshot()
      (e.id, e.role, e.children, e.frame) = (id, role, children, rect(box))
      return e
    }
    var all = [element("", "window", (0, 0, 400, 850), [1]), element("map-screen", "page", (0, 0, 400, 850))]
    let standard: [String: Box] = [
      "crosshair": (180, 405, 40, 40), "coordinates-label": (8, 67, 320, 48), "overlay-toggle": (8, 123, 200, 48),
      "sun-panel": (0, 600, 400, 250),
    ]
    for (id, box) in standard.merging(boxes, uniquingKeysWith: { $1 }).sorted(by: { $0.key < $1.key }) {
      all.append(element(id, "group", box))
    }
    all[1].children = Array(2..<all.count)
    let panel = all.firstIndex { $0.id == "sun-panel" }!
    let first = all.count
    all += [
      element("sunshine-headline", "text", headline),
      element("details", "group", (0, 700, 400, 100), [first + 2, first + 3]),
      element("details-altitude", "text", (16, 700, 300, 30)), element("details-azimuth", "text", (16, 790, 300, 60)),
      element("", "group", (0, 600, 400, 250)),
    ]
    all[first + 1].scroll = .init(offset: 0, contentHeight: 300, visibleHeight: 100)
    all[panel].children = [first, first + 1, first + 4]
    return all
  }
  func layout(_ boxes: [String: Box] = [:], headline: Box = (16, 620, 300, 24)) -> Layout {
    Layout(Snapshot(screen(boxes, headline: headline)))
  }
  let window = WindowMetrics(width: 400, height: 850, top: 59, bottom: 34)

  @Test("rectangles: gaps, corners and the ±0.5 pt")
  func rectangles() {
    let a = rect((0, 0, 10, 10))
    #expect(a.distance(to: rect((13, 14, 5, 5))) == 5 && a.distance(to: rect((5, 5, 5, 5))) == 0)
    #expect(!a.overlaps(rect((9.6, 0, 10, 10))) && a.overlaps(rect((9.4, 0, 10, 10))))
    #expect(a.isApart(rect((17.5, 0, 5, 5)), atLeast: 8) && !a.isApart(rect((17.4, 0, 5, 5)), atLeast: 8))
    #expect(LayoutSide.left.gap(a, rect((15, 0, 5, 5))) == 5 && LayoutSide.below.gap(a, rect((0, 15, 5, 5))) == -20)
  }

  @Test("the two layouts")
  func layouts() throws {
    #expect(try layout().notCompact() == nil)
    #expect(try layout().notWide() != nil)
    let wide: [String: Box] = [
      "coordinates-label": (8, 67, 160, 48), "overlay-toggle": (8, 123, 160, 48), "sun-panel": (232, 67, 160, 500),
    ]
    #expect(try layout(wide).notWide() == nil)
    #expect(try layout(wide).notCompact() != nil)
    let oneSide = wide.merging(["sun-panel": (8, 180, 160, 500)]) { $1 }
    #expect(try layout(oneSide).notWide() == "no floating element lies right of the crosshair's box")
    #expect(try layout(["overlay-toggle": (8, 360, 200, 48)]).notCompact() != nil)
  }

  @Test("the docked panel counts by what can be seen of its content")
  func safeArea() throws {
    #expect(try layout().outsideSafeArea(window, margin: 8) == nil)
    let low = try layout(headline: (16, 810, 300, 24)).outsideSafeArea(window, margin: 0)
    #expect(low == "#sun-panel's content at (16, 810, 300 × 24) is not 0 pt inside (0, 59, 400 × 757)")
    // A panel that is not docked counts by its own bounds.
    #expect(try layout(["sun-panel": (200, 500, 200, 330)]).outsideSafeArea(window, margin: 0) != nil)
  }

  @Test("an element inside another one is no pair of step 129")
  func nested() throws {
    var all = screen(["attribution": (16, 190, 300, 60), "first-run-hint": (8, 180, 320, 120)])
    #expect(try Layout(Snapshot(all)).tooNear(8) == "#attribution and #first-run-hint overlap")
    let (card, hint) = (all.firstIndex { $0.id == "attribution" }!, all.firstIndex { $0.id == "first-run-hint" }!)
    all[1].children.removeAll { $0 == card }
    all[hint].children = [card]
    #expect(try Layout(Snapshot(all)).tooNear(8) == nil)
  }

  @Test("touch targets that overlap, and what the device says of them")
  func touchTargets() throws {
    var all = screen(["settings-button": (336, 67, 48, 48)])
    let button = all.firstIndex { $0.id == "settings-button" }!
    #expect(try Layout(Snapshot(all)).tooNear(8) == nil)
    all[button].touchFrame = rect((320, 60, 70, 60))
    #expect(
      try Layout(Snapshot(all)).tooNear(8) == "the touch targets of #coordinates-label and #settings-button overlap")
    #expect(try Layout(Snapshot(all)).touch(.id("settings-button")) == rect((320, 60, 70, 60)))
  }

  @Test("a line without room is no content that a drag could move (step 250)")
  func givenWay() throws {
    var all = screen([:])
    let headline = try #require(all.firstIndex { $0.id == "sunshine-headline" })
    let panel = try #require(all.firstIndex { $0.id == "sun-panel" })
    #expect(Layout(Snapshot(all)).parts(of: panel).map(\.name).first == "#sunshine-headline")
    all[headline].isShown = false
    #expect(!Layout(Snapshot(all)).parts(of: panel).map(\.name).contains("#sunshine-headline"))
  }

  @Test("without a floating element, and without bounds, nothing is proved")
  func nothing() throws {
    var empty = Array(screen([:]).prefix(1))
    empty[0].children = []
    #expect(throws: StepError.self) { try Layout(Snapshot(empty)).floating() }
    let model = Layout(Snapshot(screen([:])), placed: [0])
    #expect { try model.bounds(.id("sun-panel")) } throws: { ($0 as? SideError)?.kind == .notOnThisDevice }
  }

  @Test("what counts on the map: not the line, not its box")
  func counted() throws {
    let counts = try layout(["sun-line": (200, 325, 100, 100), "sun-symbol": (290, 315, 20, 20)]).countsOnMap()
    // From (200, 425) up to the right.
    #expect(!counts(ScreenPoint(x: 250, y: 375)) && !counts(ScreenPoint(x: 253, y: 375)))
    #expect(counts(ScreenPoint(x: 240, y: 340)) && counts(ScreenPoint(x: 270, y: 400)))
    #expect(!counts(ScreenPoint(x: 178.5, y: 425)) && counts(ScreenPoint(x: 177, y: 425)))
    #expect(!counts(ScreenPoint(x: 100, y: 700)))
    let coarse = try layout(["sun-line": (200, 325, 100, 100)]).countsOnMap()
    #expect(!coarse(ScreenPoint(x: 270, y: 400)))
  }

  @MainActor @Test("whole pixels alone, and a rectangle without its corners")
  func pixelAreas() throws {
    let a = try #require(World.wholePixels(of: rect((10.2, 20, 5, 1)), scale: 3))
    #expect(abs(a.x - 31.0 / 3) < 1e-9 && abs(a.width - 14.0 / 3) < 1e-9 && a.y == 20 && abs(a.height - 1) < 1e-9)
    #expect(World.wholePixels(of: rect((10.1, 0, 0.3, 1)), scale: 3) == nil)
    let box = rect((0, 0, 40, 20))
    #expect(!World.isInRounded(ScreenPoint(x: 1, y: 1), box, radius: 12))
    #expect(World.isInRounded(ScreenPoint(x: 20, y: 0.5), box, radius: 12))
  }
}
