import SunshineApp
import SunshinePlatform
import SunshinePresentation
import SunshineState
import Testing

/// The page host and the sheet host over a whole app (VIEW-2, LOOK-4, decision I2): what is drawn while
/// a page or a dialog comes and goes, and the swipes.
@MainActor
struct PageHostTests {
  private let fake = FakePlatform().withStatedHorizon()
  private let graph: AppGraph
  private var pages: PagesModel { graph.screen.pages }
  private var sheet: SheetModel { graph.screen.sheet }

  init() {
    graph = AppGraph(platform: fake.platform)
    graph.start(.launch)
    graph.screen.windowChanged(LayoutSize(width: 393, height: 852), insets: LayoutInsets(top: 59, bottom: 34))
    fake.settle()
  }

  /// A finger's way in pt, 10 ms between two places.
  private func swipe(_ places: [(x: Double, y: Double)], letGo: Bool = true, finger: Int = 1) -> [Bool] {
    places.enumerated().map { i, place in
      let phase: TouchPhase = i == 0 ? .began : letGo && i == places.count - 1 ? .ended : .moved
      return pages.touches(
        [pages.sample(id: finger, phase: phase, x: place.x, y: place.y, realMs: Double(i) * 10)], widthPt: 393)
    }
  }

  /// Part of a transition: 6 frames are 100 ms of its 250.
  private func draw(frames: Int) { for _ in 0..<frames { fake.clock.drawFrame() } }

  @Test func slidesAPageInAndOut() {
    let start = fake.clock.now
    #expect(pages.layers == [PageLayer(page: .map, offset: 0, isCurrent: true)])
    graph.router.open(.settings)
    #expect(pages.layers.map(\.page) == [.map, .settings])
    #expect(pages.layers.map(\.isCurrent) == [false, true])
    #expect(pages.layers.map(\.offset) == [0, 1])
    draw(frames: 6)
    #expect(pages.layers[1].offset > 0 && pages.layers[1].offset < 1)
    fake.settle()
    #expect(pages.layers == [PageLayer(page: .settings, offset: 0, isCurrent: true)])
    graph.router.back()
    #expect(pages.layers.map(\.page) == [.map, .settings])
    #expect(pages.layers.map(\.isCurrent) == [true, false])
    fake.settle()
    #expect(pages.layers == [PageLayer(page: .map, offset: 0, isCurrent: true)])
    // A page takes none of the clock's time (design D5.2).
    #expect(fake.clock.now == start)
    fake.cleanUp()
  }

  @Test func changesAtOnceWithReducedMotionAndAtAReturn() {
    fake.system.change(reduceMotion: true)
    graph.router.open(.search)
    #expect(pages.layers == [PageLayer(page: .search, offset: 0, isCurrent: true)])
    fake.system.change(reduceMotion: false)
    graph.router.restore(page: .settings, dialog: .choice(.coordinates))
    #expect(pages.layers == [PageLayer(page: .settings, offset: 0, isCurrent: true)])
    #expect(sheet.dialog == .choice(.coordinates) && sheet.share == 1)
    fake.cleanUp()
  }

  @Test func goesOnFromWhereAPageIsWhenTheUserTurnsBack() {
    graph.router.open(.settings)
    draw(frames: 4)
    let entered = pages.layers[1].offset
    graph.router.back()
    #expect(pages.layers.map(\.offset) == [0, entered])
    draw(frames: 4)
    let left = pages.layers[1].offset
    #expect(left > entered)
    graph.router.open(.settings)
    #expect(pages.layers.map(\.offset) == [0, left])
    fake.settle()
    #expect(pages.layers == [PageLayer(page: .settings, offset: 0, isCurrent: true)])
    fake.cleanUp()
  }

  @Test func followsASwipeFromTheLeftEdgeAndGoesBack() {
    graph.router.open(.settings)
    fake.settle()
    let held = swipe([(4, 400), (10, 401), (100, 402), (393 * 0.4 + 4, 402)], letGo: false)
    #expect(held == [false, false, true, true])
    #expect(pages.layers.map(\.page) == [.map, .settings])
    #expect(abs(pages.layers[1].offset - 0.4) < 1e-9)
    #expect(graph.screen.page == .settings)
    _ = pages.touches([pages.sample(id: 1, phase: .ended, x: 300, y: 402, realMs: 40)], widthPt: 393)
    #expect(graph.screen.page == .map)
    // The page goes on from where the finger left it.
    #expect(pages.layers[1].offset >= 0.4)
    fake.settle()
    #expect(pages.layers == [PageLayer(page: .map, offset: 0, isCurrent: true)])
    fake.cleanUp()
  }

  @Test func staysAfterAShortSlowSwipe() {
    graph.router.open(.search)
    fake.settle()
    let way = stride(from: 0.0, through: 60, by: 1).map { (x: 4 + $0, y: 300.0) }
    #expect(swipe(way).last == false)
    #expect(graph.screen.page == .search)
    fake.settle()
    #expect(pages.layers == [PageLayer(page: .search, offset: 0, isCurrent: true)])
    fake.cleanUp()
  }

  @Test(arguments: [
    [(200.0, 400.0), (260, 400), (380, 400)],  // not from the edge
    [(4, 400), (10, 460), (200, 600)],  // down, not to the right
    [(4, 400), (5, 401)],  // a tap
  ])
  func leavesOtherTouchesToThePage(way: [(Double, Double)]) {
    graph.router.open(.settings)
    fake.settle()
    #expect(swipe(way.map { (x: $0.0, y: $0.1) }).allSatisfy { !$0 })
    #expect(!pages.isWatching)
    #expect(graph.screen.page == .settings)
    fake.cleanUp()
  }

  @Test func leavesTheMapAlone() {
    #expect(swipe([(2, 400), (100, 400), (300, 400)]).allSatisfy { !$0 })
    #expect(graph.screen.page == .map)
    #expect(pages.layers.count == 1)
    fake.cleanUp()
  }

  /// UIKit can give the finger to another recogniser without a last sample: the page goes back to its
  /// place, and the next swipe is a new one.
  @Test func givesUpWhenThePlatformTakesTheFinger() {
    graph.router.open(.settings)
    fake.settle()
    _ = swipe([(4, 400), (200, 400)], letGo: false)
    #expect(pages.isWatching && pages.layers.count == 2)
    pages.fingerLeft()
    fake.settle()
    #expect(!pages.isWatching && graph.screen.page == .settings)
    #expect(pages.layers == [PageLayer(page: .settings, offset: 0, isCurrent: true)])
    _ = swipe([(2, 437), (100, 437), (320, 437)])
    fake.settle()
    #expect(graph.screen.page == .map)
    // After a swipe that has gone back there is nothing to give up.
    pages.fingerLeft()
    #expect(pages.layers == [PageLayer(page: .map, offset: 0, isCurrent: true)])
    fake.cleanUp()
  }

  @Test func givesUpAtASecondFinger() {
    graph.router.open(.settings)
    fake.settle()
    _ = swipe([(4, 400), (200, 400)], letGo: false)
    #expect(!pages.touches([pages.sample(id: 2, phase: .began, x: 200, y: 200, realMs: 30)], widthPt: 393))
    fake.settle()
    #expect(pages.layers == [PageLayer(page: .settings, offset: 0, isCurrent: true)])
    #expect(graph.screen.page == .settings)
    fake.cleanUp()
  }

  @Test func bringsADialogUpAndDown() {
    graph.router.present(.date)
    #expect(sheet.dialog == .date && sheet.isOpen && sheet.share == 0)
    fake.settle()
    #expect(sheet.share == 1)
    graph.screen.dismissDialog()
    #expect(sheet.dialog == .date && !sheet.isOpen)
    fake.settle()
    #expect(sheet.dialog == nil && sheet.share == 0)
    fake.cleanUp()
  }

  private func pull(_ places: [Double], msApart: Double) {
    for (i, y) in places.enumerated() {
      let phase: TouchPhase = i == 0 ? .began : i == places.count - 1 ? .ended : .moved
      sheet.touches([sheet.sample(id: 1, phase: phase, x: 200, y: y, realMs: Double(i) * msApart)], height: 420)
    }
  }

  @Test func dismissesASheetByASwipeDown() {
    graph.router.present(.clock)
    fake.settle()
    pull([440, 470, 490, 490], msApart: 100)
    #expect(graph.router.dialog == .clock)
    fake.settle()
    #expect(sheet.pulled == 0)
    pull([440, 500, 600, 640], msApart: 100)
    #expect(graph.router.dialog == nil)
    fake.settle()
    #expect(sheet.dialog == nil && sheet.pulled == 0)
    graph.router.present(.clock)
    fake.settle()
    pull([440, 460, 480], msApart: 10)
    #expect(graph.router.dialog == nil)
    fake.cleanUp()
  }

  @Test func placesADialogByTheWindow() {
    let phone = SheetPlace(
      window: LayoutSize(width: 393, height: 852), insets: LayoutInsets(top: 59, bottom: 34))
    #expect(!phone.isCard && phone.maxWidth == 393 && phone.maxHeight == 785)
    let tablet = SheetPlace(window: LayoutSize(width: 820, height: 1180), insets: LayoutInsets(top: 24, bottom: 20))
    #expect(tablet.isCard && tablet.maxWidth == 480 && tablet.maxHeight == 1120)
  }

  @Test func namesOnlySymbolsThatAreBundled() {
    let names = Set(MaterialSymbol.allCases.map(\.rawValue))
    let screen = graph.screen
    let roots = Page.allCases.map(screen.root(of:)) + [screen.datePicker.root, screen.choice.root, screen.delete.root]
    var stack = roots
    while let element = stack.popLast() {
      if let symbol = element.symbol { #expect(names.contains(symbol)) }
      stack += element.children
    }
    fake.cleanUp()
  }
}
