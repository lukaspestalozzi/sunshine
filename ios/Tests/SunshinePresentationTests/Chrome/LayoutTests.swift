import Testing

@testable import SunshinePresentation

/// The windows of the scenarios (steps 44, 45 and 251), with the insets of an iPhone or iPad of that
/// size, and what stands in them at a text size.
struct TestWindow: Sendable, CustomTestStringConvertible {
  var width, height: Double
  var insets = LayoutInsets()
  /// The text size: 1 is 100 %.
  var text = 1.0

  var size: LayoutSize { LayoutSize(width: width, height: height) }
  var testDescription: String { "\(Int(width)) × \(Int(height)) pt at \(Int((text * 100).rounded())) %" }

  func at(_ text: Double) -> TestWindow {
    var window = self
    window.text = text
    return window
  }

  static let phones = [
    TestWindow(width: 400, height: 850, insets: LayoutInsets(top: 59, bottom: 34)),
    TestWindow(width: 402, height: 874, insets: LayoutInsets(top: 62, bottom: 34)),
    TestWindow(width: 440, height: 956, insets: LayoutInsets(top: 62, bottom: 34)),
    TestWindow(width: 375, height: 667, insets: LayoutInsets(top: 20)),
  ]
  static let phonesTurned = [
    TestWindow(width: 850, height: 400, insets: LayoutInsets(left: 59, bottom: 21, right: 59)),
    TestWindow(width: 874, height: 402, insets: LayoutInsets(left: 62, bottom: 21, right: 62)),
    TestWindow(width: 956, height: 440, insets: LayoutInsets(left: 62, bottom: 21, right: 62)),
    TestWindow(width: 667, height: 375),
  ]
  static let tablets = [
    TestWindow(width: 820, height: 1180, insets: LayoutInsets(top: 32, bottom: 20)),
    TestWindow(width: 1180, height: 820, insets: LayoutInsets(top: 32, bottom: 20)),
    TestWindow(width: 410, height: 1180, insets: LayoutInsets(top: 32, bottom: 20)),
    TestWindow(width: 590, height: 820, insets: LayoutInsets(top: 32, bottom: 20)),
  ]
  static let all = phones + phonesTurned + tablets
  /// From the smallest to the largest Dynamic Type size (APPLE-3).
  static let texts = [0.8, 1.0, 1.35, 2.0, 2.35, 3.1]
  static let allAtEveryText = all.flatMap { window in texts.map { window.at($0) } }
  /// Where the largest text leaves the least room: the smallest iPhone upright and turned, with its display
  /// zoomed, a 6.1-inch iPhone turned, and a narrow window of an iPad.
  static let tight = [
    TestWindow(width: 375, height: 667, insets: LayoutInsets(top: 20)),
    TestWindow(width: 667, height: 375),
    TestWindow(width: 852, height: 393, insets: LayoutInsets(left: 59, bottom: 21, right: 59)),
    TestWindow(width: 320, height: 568, insets: LayoutInsets(top: 20)),
    TestWindow(width: 410, height: 1180, insets: LayoutInsets(top: 32, bottom: 20)),
  ]

  // MARK: Sizes

  /// About the size that a text takes in the bundled typeface: its widths are shares of the size.
  private func text(_ text: String, _ size: Double, in width: Double) -> LayoutSize {
    let em = size * self.text
    func wide(_ s: Substring) -> Double {
      s.reduce(0) { sum, c in
        sum + em * (c.isNumber ? 0.57 : c.isUppercase ? 0.64 : c.isLowercase ? 0.5 : c == "°" || c == "′" ? 0.4 : 0.28)
      }
    }
    var lines = 1.0
    var (line, longest) = (0.0, 0.0)
    for word in text.split(separator: " ") {
      let next = wide(word)
      if line > 0, line + 0.28 * em + next > width {
        lines += 1
        line = 0
      }
      line += (line > 0 ? 0.28 * em : 0) + next
      // A word that is longer than a line breaks.
      while line > width, width > em {
        lines += 1
        line -= width
      }
      longest = max(longest, min(line, width))
    }
    return LayoutSize(width: lines > 1 ? width : longest, height: lines * size * 1.3 * self.text)
  }

  private func padded(_ s: LayoutSize, _ x: Double, _ y: Double) -> LayoutSize {
    LayoutSize(width: max(48, s.width + 2 * x), height: max(48, s.height + 2 * y))
  }

  /// What the views would measure. `lines`: of the debug box.
  func sizes(_ shown: Set<FloatingElement>, coordinates: String, isHint: Bool, details: Bool, lines: Int)
    -> [FloatingElement: LayoutSize]
  {
    let widths = chromeWidths(window: size, insets: insets)
    var sizes: [FloatingElement: LayoutSize] = [:]
    for element in shown {
      let width = widths[element]!
      switch element {
      case .searchPill:
        // The symbol gives way to the text.
        let whole = text(coordinates, 16, in: .infinity)
        let besideSymbol = whole.width + 32 <= width - 32
        sizes[element] = padded(besideSymbol ? whole : text(coordinates, 16, in: width - 32), 16, 8)
      case .settingsButton, .locationButton, .attributionButton: sizes[element] = LayoutSize(width: 48, height: 48)
      case .overlayToggle:
        // The two options stand below each other where one line has no room for both.
        let off = padded(text("Off", 16, in: .infinity), 16, 8)
        let sun = padded(text("Sun & shade", 16, in: .infinity), 16, 8)
        if off.width + sun.width <= width {
          sizes[element] = LayoutSize(width: off.width + sun.width, height: max(off.height, sun.height))
        } else {
          let sun = padded(text("Sun & shade", 16, in: width - 32), 16, 8)
          sizes[element] = LayoutSize(width: max(off.width, sun.width), height: off.height + sun.height)
        }
      case .statusCard: sizes[element] = padded(text("Zoom in to see sun and shade", 16, in: width - 32), 16, 16)
      case .offlineNotice:
        sizes[element] = padded(text("You are offline. Map tiles may be missing.", 14, in: width - 32), 16, 8)
      case .topCard:
        let map = "Map data: © OpenStreetMap contributors, SRTM | Map style: © OpenTopoMap (CC-BY-SA)"
        let hint =
          "Drag the map or tap a point to place the crosshair. Drag the timeline to change the time."
        let link =
          text(map, 14, in: width - 32).height
          + text("Elevation: © Mapterhorn and its sources", 14, in: width - 32).height
        let rest = isHint ? text(hint, 16, in: width - 32).height + 48 + 8 : 24 * text
        sizes[element] = LayoutSize(width: width, height: link + rest + 48)
      case .debugBox: sizes[element] = LayoutSize(width: width, height: 6 + Double(lines) * 15.6 * text)
      case .locationNotice:
        let words = text(
          "Approximate location only. Allow precise location for your exact position.", 16, in: width - 32)
        sizes[element] = LayoutSize(width: width, height: words.height + 48 + 32)
      case .panel:
        sizes[element] = LayoutSize(
          width: width, height: 48 + 30 * text + 80 + (details ? 230 * text : 0) + insets.bottom)
      }
    }
    return sizes
  }

  /// What the panel takes for its chips, as `ChipsView` sets them, and a line of the headline.
  var panelHead: Double {
    let width = chromeWidths(window: size, insets: insets)[.panel]! - 24
    let chips = ["Tue, 22 Dec 2026", "12:00", "Now"].map { padded(text($0, 16, in: .infinity), 16, 8) }
    let row = chips[1].width + 8 + chips[2].width
    let rows = chips[0].width + 8 + row <= width ? 1.0 : row <= width ? 2 : 3
    let date = padded(text("Tue, 22 Dec 2026", 16, in: width - 32), 16, 8)
    return date.height + (rows - 1) * (chips[1].height + 8) + 8 + 18 * 1.3 * text + 24 + insets.bottom
  }
}

extension LayoutRect {
  fileprivate var maxX: Double { x + width }
  fileprivate var maxY: Double { y + height }
  fileprivate func meets(_ o: LayoutRect) -> Bool {
    x < o.maxX - 0.5 && o.x < maxX - 0.5 && y < o.maxY - 0.5 && o.y < maxY - 0.5
  }
}

/// VIEW-10 and VIEW-11 as arithmetic: what steps 128 to 131 check, in every window of the scenarios.
struct LayoutTests {
  private static let lines = 11
  private static let always: Set<FloatingElement> = [
    .searchPill, .settingsButton, .overlayToggle, .topCard, .attributionButton, .locationButton, .panel,
  ]
  private static let decimal = "46.6863° N, 7.8632° E"
  private static let dms = "46°49′05.5″ N, 8°13′39.0″ E"

  private func input(
    _ window: TestWindow, _ more: Set<FloatingElement> = [], coordinates: String = decimal, isHint: Bool = false,
    details: Bool = false, stays: Bool = false
  ) -> ChromeInput {
    ChromeInput(
      window: window.size, insets: window.insets,
      sizes: window.sizes(
        Self.always.union(more), coordinates: coordinates, isHint: isHint, details: details, lines: Self.lines),
      topCardStays: stays, debugLines: Self.lines)
  }

  /// What the rule asks of every layout. `isClear`: also that the crosshair and the margin around it are
  /// clear on a narrow window; otherwise only the position that it marks. The distance to the safe area's
  /// edge may shrink at the largest text.
  private func check(
    _ input: ChromeInput, isClear: Bool = true, _ window: TestWindow, _ place: SourceLocation = #_sourceLocation
  ) {
    let layout = chromeLayout(input)
    let (size, insets) = (input.window, input.insets)
    let safe = LayoutRect(
      x: insets.left + 8, y: insets.top + 8, width: size.width - insets.left - insets.right - 16,
      height: size.height - insets.top - insets.bottom - 16)
    let margin = isClear ? 36.0 : 6
    let clear = LayoutRect(
      x: size.width / 2 - margin, y: size.height / 2 - margin, width: 2 * margin, height: 2 * margin)
    let top = isClear ? safe.y : insets.top
    let comment = Comment(rawValue: "\(window) \(layout)")
    #expect(Set(layout.frames.keys).union(layout.hidden) == Set(input.sizes.keys), comment, sourceLocation: place)
    for (element, frame) in layout.frames {
      if element == .panel, layout.kind == .compact {
        #expect(frame.x == 0 && frame.width == size.width && frame.maxY == size.height, comment, sourceLocation: place)
      } else {
        #expect(frame.x >= safe.x - 0.01 && frame.maxX <= safe.maxX + 0.01, comment, sourceLocation: place)
        #expect(frame.y >= top - 0.01 && frame.maxY <= safe.maxY + 0.01, comment, sourceLocation: place)
      }
      if layout.kind == .wide {
        let isBeside = frame.maxX <= size.width / 2 - 44 + 0.01 || frame.x >= size.width / 2 + 44 - 0.01
        #expect(isBeside, comment, sourceLocation: place)
      } else {
        #expect(!frame.meets(clear), "\(element) \(comment)", sourceLocation: place)
      }
      for (other, its) in layout.frames where other != element {
        #expect(!frame.meets(its), "\(element) and \(other): \(comment)", sourceLocation: place)
      }
    }
    // The order of giving way.
    let least = ChromeMetrics.leastCard
    let topGaveWay = layout.hidden.contains(.topCard) || layout.scrolling.contains(.topCard)
    if topGaveWay, input.sizes[.debugBox] != nil, !layout.hidden.contains(.topCard) {
      #expect(layout.debugLines == 0, comment, sourceLocation: place)
    }
    if layout.scrolling.contains(.statusCard), let top = layout.frames[.topCard] {
      #expect(top.height <= least, comment, sourceLocation: place)
    }
    if layout.hidden.contains(.statusCard), !input.topCardStays, input.sizes[.topCard] != nil {
      #expect(layout.hidden.contains(.topCard), comment, sourceLocation: place)
    }
    if input.topCardStays { #expect(layout.frames[.topCard] != nil, comment, sourceLocation: place) }
  }

  /// Everything that a user sees without a notice, with the details open and closed.
  @Test(arguments: TestWindow.allAtEveryText)
  func keepTheElementsApartAndTheCrosshairClear(_ window: TestWindow) {
    // At the largest text the pill and the toggle alone are higher than the room over the crosshair on the
    // smallest iPhone, which is then a very low window: they may come close to it.
    let isSmallest = window.text > 3 && window.width == 375
    for details in [false, true] {
      for isHint in [false, true] {
        check(input(window, isHint: isHint, details: details), isClear: !isSmallest, window)
      }
      check(input(window, [.statusCard, .debugBox], details: details), isClear: !isSmallest, window)
    }
  }

  /// Offline with every debug switch on, as VIEW-11's scenarios state it, and in the longest format.
  @Test(arguments: TestWindow.all.flatMap { window in [0.8, 1, 1.35].map { window.at($0) } })
  func keepTheElementsApartWithEverythingShown(_ window: TestWindow) {
    let all: Set<FloatingElement> = [.statusCard, .offlineNotice, .debugBox]
    for details in [false, true] {
      check(input(window, all, coordinates: Self.dms, details: details), window)
      check(input(window, all.union([.locationNotice]), coordinates: Self.dms, details: details), window)
      check(input(window, all, coordinates: Self.dms, details: details, stays: true), window)
    }
  }

  @Test func chooseTheLayoutByTheWindow() {
    func kind(_ width: Double, _ height: Double) -> ChromeLayout.Kind {
      chromeLayout(ChromeInput(window: LayoutSize(width: width, height: height), insets: LayoutInsets(), sizes: [:]))
        .kind
    }
    #expect(TestWindow.phones.allSatisfy { kind($0.width, $0.height) == .compact })
    #expect(TestWindow.phonesTurned.allSatisfy { kind($0.width, $0.height) == .wide })
    #expect(TestWindow.tablets.map { kind($0.width, $0.height) } == [.wide, .wide, .compact, .compact])
    #expect(kind(599, 600) == .compact && kind(600, 900) == .wide && kind(500, 500) == .wide)
  }

  // MARK: The order of giving way

  /// A window of 400 × 900 pt without insets, whose column has 414 − 8 pt for these elements.
  private func column(
    _ heights: [FloatingElement: Double], stays: Bool = false, debugLines: Int = 0
  ) -> ChromeLayout {
    chromeLayout(
      ChromeInput(
        window: LayoutSize(width: 400, height: 900), insets: LayoutInsets(),
        sizes: heights.mapValues { LayoutSize(width: 384, height: $0) }, topCardStays: stays, debugLines: debugLines))
  }

  @Test func cutTheDebugBoxByWholeLinesFirst() {
    let sizes: [FloatingElement: Double] = [.overlayToggle: 100, .statusCard: 60, .topCard: 100, .debugBox: 106]
    let all = column(sizes, debugLines: 5)
    #expect(all.debugLines == nil && all.frames[.debugBox]?.height == 106 && all.scrolling.isEmpty)
    // 4 pt are missing: one line of 20 pt goes.
    let cut = column(sizes.merging([.topCard: 120]) { $1 }, debugLines: 5)
    #expect(cut.debugLines == 4 && cut.frames[.debugBox]?.height == 86 && cut.scrolling.isEmpty)
    // Without a line the box is not there, and the card has its room.
    let none = column(sizes.merging([.topCard: 220]) { $1 }, debugLines: 5)
    #expect(none.debugLines == 0 && none.hidden == [.debugBox] && none.frames[.topCard]?.height == 220)
  }

  @Test func scrollTheTopCardThenTheStatusCardAndHideThemInThatOrder() {
    let top = column([.overlayToggle: 48, .statusCard: 150, .topCard: 250])
    #expect(top.scrolling == [.topCard] && top.frames[.topCard]?.height == 192)
    let both = column([.overlayToggle: 148, .statusCard: 200, .topCard: 250])
    #expect(both.scrolling == [.topCard, .statusCard])
    #expect(both.frames[.topCard]?.height == 96 && both.frames[.statusCard]?.height == 146)
    let one = column([.overlayToggle: 248, .statusCard: 100, .topCard: 250])
    #expect(one.hidden == [.topCard] && one.scrolling.isEmpty && one.frames[.statusCard]?.height == 100)
    let none = column([.overlayToggle: 348, .statusCard: 100, .topCard: 250])
    #expect(none.hidden == [.topCard, .statusCard] && none.frames[.overlayToggle]?.height == 348)
  }

  @Test func keepTheCardThatTheButtonOpened() {
    let layout = column([.overlayToggle: 248, .statusCard: 100, .topCard: 250], stays: true)
    #expect(layout.hidden == [.statusCard] && layout.scrolling == [.topCard])
    #expect(layout.frames[.topCard]?.height == 150)
    #expect(column([.overlayToggle: 398, .topCard: 250], stays: true).frames[.topCard]?.height == 48)
  }

  /// A short notice makes a high panel scroll and pushes the buttons beside the crosshair, never over it.
  @Test func makeRoomForANoticeOverThePanel() throws {
    let window = LayoutSize(width: 400, height: 800)
    let sizes: [FloatingElement: LayoutSize] = [
      .panel: LayoutSize(width: 400, height: 500), .locationButton: LayoutSize(width: 48, height: 48),
      .attributionButton: LayoutSize(width: 48, height: 48),
    ]
    let before = chromeLayout(ChromeInput(window: window, insets: LayoutInsets(), sizes: sizes))
    #expect(before.frames[.panel] == LayoutRect(x: 0, y: 436, width: 400, height: 364))
    #expect(before.scrolling == [.panel])
    #expect(before.frames[.attributionButton] == LayoutRect(x: 8, y: 380, width: 48, height: 48))
    #expect(before.frames[.locationButton] == LayoutRect(x: 344, y: 380, width: 48, height: 48))
    let notice = [FloatingElement.locationNotice: LayoutSize(width: 384, height: 100)]
    let after = chromeLayout(
      ChromeInput(window: window, insets: LayoutInsets(), sizes: sizes.merging(notice) { $1 }))
    #expect(after.frames[.locationNotice] == LayoutRect(x: 8, y: 436, width: 384, height: 100))
    #expect(after.frames[.panel]?.y == 544 && after.frames[.locationButton]?.y == 380)
    // With room the buttons stay where they are, and the notice stands over them.
    let low = sizes.merging(notice) { $1 }.merging([.panel: LayoutSize(width: 400, height: 150)]) { $1 }
    let roomy = chromeLayout(ChromeInput(window: window, insets: LayoutInsets(), sizes: low))
    #expect(roomy.frames[.locationButton]?.y == 594 && roomy.frames[.locationNotice]?.y == 486)
  }

  @Test func standInTwoColumnsOnAWideWindow() {
    let layout = chromeLayout(input(TestWindow.phonesTurned[0]))
    #expect(layout.frames[.searchPill]?.x == 67 && layout.frames[.searchPill]?.width == 258)
    #expect(layout.frames[.settingsButton]?.x == 333)
    #expect(layout.frames[.panel]?.x == 469 && layout.frames[.panel]?.width == 314)
    #expect(layout.frames[.attributionButton] == LayoutRect(x: 67, y: 323, width: 48, height: 48))
    #expect(layout.frames[.locationButton] == LayoutRect(x: 333, y: 323, width: 48, height: 48))
  }

  /// The largest text on the smallest iPhone: nothing that never gives way is cut, covers another or
  /// reaches the crosshair.
  @Test func makeRoomForTheLargestText() throws {
    let turned = chromeLayout(input(TestWindow(width: 667, height: 375, text: 3.1), isHint: true, details: true))
    let toggle = try #require(turned.frames[.overlayToggle])
    let panel = try #require(turned.frames[.panel])
    #expect(toggle.y == 8 && toggle.x == panel.x && toggle.maxY + 8 <= panel.y)
    #expect(turned.scrolling.contains(.panel) && panel.maxY == 367)
    // At a usual size the toggle stands under the pill.
    let usual = chromeLayout(input(TestWindow(width: 667, height: 375)))
    #expect(usual.frames[.overlayToggle]?.x == usual.frames[.searchPill]?.x)

    // On a narrow window the distances shrink as far as it takes, and no further.
    func narrow(_ toggle: Double) -> ChromeLayout {
      chromeLayout(
        ChromeInput(
          window: LayoutSize(width: 400, height: 800), insets: LayoutInsets(top: 20),
          sizes: [
            .searchPill: LayoutSize(width: 300, height: 100), .overlayToggle: LayoutSize(width: 300, height: toggle),
          ]
        ))
    }
    #expect(narrow(228).frames[.overlayToggle] == LayoutRect(x: 8, y: 136, width: 300, height: 228))
    #expect(narrow(234).frames[.overlayToggle] == LayoutRect(x: 8, y: 130, width: 300, height: 234))
    #expect(narrow(234).frames[.searchPill]?.y == 25)
    #expect(narrow(260).frames[.overlayToggle] == LayoutRect(x: 8, y: 120, width: 300, height: 260))
  }

  // MARK: The largest text in small and low windows

  /// The heights are computed from the typeface's metrics (a line is 1.3 of its size, which is 3.1 times
  /// the usual one), not measured. `higher`: with a line more in the toggle and in the offline notice.
  private func tight(
    _ window: TestWindow, _ more: Set<FloatingElement>, coordinates: String = decimal, stays: Bool = false,
    higher: Bool = false
  ) -> ChromeInput {
    var tight = input(window.at(3.1), more, coordinates: coordinates, details: true, stays: stays)
    // What the attribution card hides without the button that opened it.
    if !stays { tight.sizes[.topCard] = nil }
    if higher {
      tight.sizes[.overlayToggle]?.height += 16 * 1.3 * 3.1
      tight.sizes[.offlineNotice]?.height += 14 * 1.3 * 3.1
    }
    tight.panelHead = window.at(3.1).panelHead
    return tight
  }

  /// Nothing leaves the window or covers another element, what is lower than its content scrolls, and what
  /// never gives way is there. What lies over the crosshair's box.
  private func standsApart(_ input: ChromeInput, _ window: TestWindow, _ place: SourceLocation = #_sourceLocation)
    -> Set<FloatingElement>
  {
    let layout = chromeLayout(input)
    let comment = Comment(rawValue: "\(window) \(input.sizes.keys.map(\.rawValue).sorted()) \(layout)")
    let crosshair = LayoutRect(x: input.window.width / 2 - 12, y: input.window.height / 2 - 12, width: 24, height: 24)
    var over: Set<FloatingElement> = []
    for (element, frame) in layout.frames {
      let isDocked = element == .panel && layout.kind == .compact
      #expect(frame.y >= input.insets.top - 0.01, "\(element): \(comment)", sourceLocation: place)
      let bottom = input.window.height - (isDocked ? 0 : input.insets.bottom + 8)
      #expect(frame.maxY <= bottom + 0.01, "\(element): \(comment)", sourceLocation: place)
      for (other, its) in layout.frames where other != element {
        #expect(!frame.meets(its), "\(element) and \(other): \(comment)", sourceLocation: place)
      }
      // The debug box loses whole lines instead.
      if element != .debugBox, frame.height < input.sizes[element]!.height - 0.5 {
        #expect(layout.scrolling.contains(element), "\(element): \(comment)", sourceLocation: place)
      }
      if frame.meets(crosshair) { over.insert(element) }
    }
    let mayHide: Set<FloatingElement> =
      input.topCardStays ? [.statusCard, .debugBox] : [.statusCard, .debugBox, .topCard]
    #expect(layout.hidden.isSubset(of: mayHide), comment, sourceLocation: place)
    for (element, least) in [
      (FloatingElement.searchPill, 96.0), (.overlayToggle, 72), (.offlineNotice, 72), (.locationNotice, 72),
      (.topCard, 48),
    ] {
      guard let size = input.sizes[element], let frame = layout.frames[element] else { continue }
      #expect(frame.height >= min(size.height, least) - 0.01, comment, sourceLocation: place)
    }
    #expect(layout.frames[.panel]!.height >= 48 + (layout.kind == .compact ? input.insets.bottom : 0), comment)
    return over
  }

  @Test(arguments: TestWindow.tight)
  func standApartAtTheLargestText(_ window: TestWindow) {
    // The smallest iPhone has no room for the pill and the toggle over the crosshair, and with its display
    // zoomed none under it for the rest.
    let mayCover: Set<FloatingElement> =
      switch window.width {
      case 375: [.searchPill, .overlayToggle]
      case 320: Set(FloatingElement.allCases)
      default: []
      }
    for coordinates in [Self.decimal, Self.dms] {
      for more in [[], [.offlineNotice], [.locationNotice], [.offlineNotice, .locationNotice]] as [Set<FloatingElement>]
      {
        for stays in [false, true] {
          for higher in [false, true] {
            let input = tight(
              window, more.union([.statusCard, .debugBox]), coordinates: coordinates, stays: stays, higher: higher)
            let over = standsApart(input, window)
            #expect(over.isSubset(of: mayCover), "\(more) \(coordinates) \(stays) \(higher): \(over)")
          }
        }
      }
    }
  }

  /// At 100 % and at 200 % everything that never gives way stands whole, and the chips keep their place.
  @Test(arguments: (TestWindow.all + TestWindow.tight).flatMap { [$0, $0.at(2)] })
  func keepWhatStaysWholeAtUsualTextSizes(_ window: TestWindow) {
    for more in [[], [.offlineNotice], [.offlineNotice, .statusCard, .debugBox]] as [Set<FloatingElement>] {
      for details in [false, true] {
        var input = input(window, more, details: details)
        input.panelHead = window.panelHead
        let layout = chromeLayout(input)
        #expect(layout.scrolling.isSubset(of: [.topCard, .statusCard, .panel]), "\(window) \(layout)")
        #expect(!layout.panelScrollsWhole && layout.panelRoom >= 96, "\(window) \(layout)")
        #expect(standsApart(input, window).isEmpty)
      }
    }
  }

  /// The smallest iPhone at 310 %, where the pill and the toggle end at 302 pt, 5 pt inside the crosshair's
  /// margin: the offline notice stands under the crosshair and scrolls, the row beside it.
  @Test func putTheNoticeUnderTheCrosshair() {
    var sizes: [FloatingElement: LayoutSize] = [
      .searchPill: LayoutSize(width: 303, height: 145), .settingsButton: LayoutSize(width: 48, height: 48),
      .overlayToggle: LayoutSize(width: 280, height: 137), .offlineNotice: LayoutSize(width: 359, height: 243),
      .attributionButton: LayoutSize(width: 48, height: 48), .locationButton: LayoutSize(width: 48, height: 48),
      .panel: LayoutSize(width: 375, height: 600),
    ]
    func layout() -> ChromeLayout {
      let window = LayoutSize(width: 375, height: 667)
      return chromeLayout(
        ChromeInput(window: window, insets: LayoutInsets(top: 20), sizes: sizes, panelHead: 295))
    }
    let offline = layout()
    #expect(offline.frames[.overlayToggle] == LayoutRect(x: 8, y: 165, width: 280, height: 137))
    #expect(offline.frames[.attributionButton] == LayoutRect(x: 8, y: 313.5, width: 48, height: 48))
    #expect(offline.frames[.offlineNotice] == LayoutRect(x: 8, y: 369.5, width: 359, height: 72))
    #expect(offline.frames[.panel] == LayoutRect(x: 0, y: 449.5, width: 375, height: 217.5))
    #expect(offline.scrolling == [.offlineNotice, .panel] && offline.panelScrollsWhole)
    // A panel that needs less leaves the notice more.
    sizes[.panel]?.height = 150
    #expect(layout().frames[.offlineNotice] == LayoutRect(x: 8, y: 369.5, width: 359, height: 139.5))
    sizes[.offlineNotice] = nil
    #expect(layout().panelRoom == 297.5 && !layout().panelScrollsWhole)
  }

  /// Over the crosshair the notice scrolls, with the usual distances, before it leaves its place; and it
  /// stands whole as long as smaller distances and the crosshair's margin give it the room.
  @Test func scrollTheNoticeOverTheCrosshair() {
    func layout(_ notice: Double) -> ChromeLayout {
      let sizes: [FloatingElement: LayoutSize] = [
        .searchPill: LayoutSize(width: 300, height: 145), .overlayToggle: LayoutSize(width: 390, height: 145),
        .offlineNotice: LayoutSize(width: 380, height: notice),
      ]
      return chromeLayout(
        ChromeInput(window: LayoutSize(width: 410, height: 1180), insets: LayoutInsets(top: 32), sizes: sizes))
    }
    // The room is 554 − 32 − 290 = 232 pt without distances, and 24 pt more up to the crosshair.
    #expect(layout(208).frames[.offlineNotice] == LayoutRect(x: 8, y: 346, width: 380, height: 208))
    #expect(layout(220).frames[.offlineNotice] == LayoutRect(x: 8, y: 334, width: 380, height: 220))
    #expect(layout(250).frames[.offlineNotice] == LayoutRect(x: 8, y: 322, width: 380, height: 250))
    let scrolled = layout(260)
    #expect(scrolled.frames[.offlineNotice] == LayoutRect(x: 8, y: 346, width: 394, height: 208))
    #expect(scrolled.scrolling == [.offlineNotice])
  }

  /// A phone on its side at 310 %: the toggle takes so much of the panel's column that the panel is lower
  /// than its chips and a line, and scrolls as a whole.
  @Test func scrollTheWholePanelWhereItsChipsHaveNoRoom() {
    for window in [TestWindow.tight[1], TestWindow.tight[2]] {
      let layout = chromeLayout(tight(window, []))
      #expect(layout.panelScrollsWhole && layout.panelRoom >= 96, "\(window) \(layout)")
    }
  }

  @Test func placeNothingThatIsNotMeasured() {
    let layout = chromeLayout(
      ChromeInput(window: LayoutSize(width: 400, height: 850), insets: LayoutInsets(), sizes: [:]))
    #expect(layout.frames.isEmpty && layout.hidden.isEmpty && layout.debugLines == nil)
  }
}
