// Where the floating elements stand (VIEW-10, VIEW-11, decision 2): arithmetic over measured sizes, so
// that the order in which they give way is tested without a screen. The views measure what each
// element would take at `chromeWidths` and stand where `chromeLayout` says.

/// The floating elements of the map screen.
public enum FloatingElement: String, Sendable, Codable, CaseIterable {
  case searchPill
  case settingsButton
  case overlayToggle
  case statusCard
  case offlineNotice
  case topCard
  case debugBox
  case attributionButton
  case locationButton
  case locationNotice
  case panel
}

public struct ChromeInput: Sendable, Hashable {
  public var window: LayoutSize
  public var insets: LayoutInsets
  /// The size that each shown element would take at a width; an element that is absent is not shown.
  public var sizes: [FloatingElement: LayoutSize]
  /// The card that the attribution button opened scrolls and never hides (VIEW-13).
  public var topCardStays: Bool
  /// How many lines the debug box has; its size is the one with all of them.
  public var debugLines: Int
  /// What the panel needs to show its chips and a line below them; 0: not measured.
  public var panelHead: Double

  public init(
    window: LayoutSize, insets: LayoutInsets, sizes: [FloatingElement: LayoutSize], topCardStays: Bool = false,
    debugLines: Int = 0, panelHead: Double = 0
  ) {
    self.window = window
    self.insets = insets
    self.sizes = sizes
    self.topCardStays = topCardStays
    self.debugLines = debugLines
    self.panelHead = panelHead
  }
}

public struct ChromeLayout: Sendable, Hashable {
  public enum Kind: String, Sendable, Codable {
    /// One column at the top and the panel docked to the bottom.
    case compact
    /// Two columns, one on each side of the crosshair.
    case wide
  }

  public var kind: Kind
  /// Each element's place in the window. One that is lower than its measured size scrolls.
  public var frames: [FloatingElement: LayoutRect]
  /// What hides for lack of room.
  public var hidden: Set<FloatingElement>
  /// How many of the debug box's lines still fit; nil: all.
  public var debugLines: Int?
  /// The elements whose content is higher than their place.
  public var scrolling: Set<FloatingElement> = []
  /// The most height that the panel may take; it scrolls inside by itself (INFO-3).
  public var panelRoom = 0.0
  /// Whether the panel's chips scroll with the rest, because its room is too low for them and a line.
  public var panelScrollsWhole = false

  public init(
    kind: Kind, frames: [FloatingElement: LayoutRect], hidden: Set<FloatingElement> = [], debugLines: Int? = nil
  ) {
    self.kind = kind
    self.frames = frames
    self.hidden = hidden
    self.debugLines = debugLines
  }
}

/// The distances of decision 2, in pt.
enum ChromeMetrics {
  /// Narrower than this, and higher than wide, a window is compact.
  static let narrow = 600.0
  /// The most that a column of the wide layout takes.
  static let column = 344.0
  /// What is kept clear around the crosshair's box.
  static let clear = 24.0
  /// The least height in which a card or the panel scrolls; with less room a card hides.
  static let leastCard = 2 * Metrics.touchTarget
  /// The least height in which a notice scrolls: a line of the largest text and the beginning of the next.
  static let leastNotice = 1.5 * Metrics.touchTarget
  /// What stays takes at least this where nothing else can give way: the card that the attribution button
  /// opened, and the panel.
  static let least = Metrics.touchTarget
  /// What the debug box takes beside its lines.
  static let debugPadding = 2 * Metrics.debugPadding
  /// Measured sizes are rounded to the display's pixels.
  static let tolerance = 0.5
}

/// The parts of a window that the floating elements may fill.
struct ChromeAreas {
  let kind: ChromeLayout.Kind
  /// Of the column with the controls.
  let left, width: Double
  /// Of the information panel, which fills the window's width where it is docked.
  let panelLeft, panelWidth: Double
  /// Where the row of buttons over the panel begins; it ends at `right`.
  let rowLeft: Double
  /// Between the margins of the safe area.
  let top, bottom, right: Double
  /// The edges of what is kept clear around the crosshair.
  let clearTop, clearBottom: Double
  /// The lower edge of the panel: the window's where it is docked (VIEW-11).
  let panelBottom: Double

  init(window: LayoutSize, insets: LayoutInsets) {
    let clear = CrosshairModel.size / 2 + ChromeMetrics.clear
    (clearTop, clearBottom) = (window.height / 2 - clear, window.height / 2 + clear)
    top = insets.top + Metrics.gap
    bottom = window.height - insets.bottom - Metrics.gap
    left = insets.left + Metrics.gap
    right = window.width - insets.right - Metrics.gap
    if window.width < ChromeMetrics.narrow, window.height > window.width {
      kind = .compact
      width = max(0, right - left)
      (panelLeft, panelWidth, panelBottom) = (0, window.width, window.height)
      rowLeft = left
    } else {
      kind = .wide
      width = max(0, min(ChromeMetrics.column, window.width / 2 - clear - Metrics.gap - left))
      panelWidth = max(0, min(ChromeMetrics.column, right - (window.width / 2 + clear + Metrics.gap)))
      (panelLeft, panelBottom) = (right - panelWidth, bottom)
      rowLeft = panelLeft
    }
  }

  /// Whether the overlay toggle stands over the panel: on a wide window that is too low for it under the
  /// pill. `first`: the height of the pill's row.
  func toggleStandsBeside(first: Double?, _ sizes: [FloatingElement: LayoutSize]) -> Bool {
    guard kind == .wide, let toggle = sizes[.overlayToggle], toggle.width <= panelWidth else { return false }
    let heights = [first, toggle.height, sizes[.offlineNotice]?.height].compactMap { $0 }
    return top + heights.reduce(-Metrics.gap) { $0 + $1 + Metrics.gap } > bottom
  }

  /// How far down the elements of the column may reach that never give way: on a narrow window to what is
  /// kept clear around the crosshair, on a wide one to the safe area's edge.
  var columnEnd: Double { kind == .compact ? clearTop : bottom }

  /// The room of the panel and of what stands over it. `above`: how far down reaches what is over that.
  func foot(below above: Double) -> Double { panelBottom - max(kind == .compact ? clearBottom : top, above) }

  /// What the docked panel has under the safe area's edge.
  var panelInset: Double { kind == .compact ? panelBottom - bottom - Metrics.gap : 0 }
}

/// The heights of what never gives way (VIEW-11), and of the card that the attribution button opened
/// (VIEW-13), which stays too. They have what they need at every usual text size, in the smallest windows
/// with less distance between them. At the largest sizes in small and low windows, in this order: the
/// offline notice scrolls; on a narrow window it goes under the crosshair, over the panel; the panel gets
/// lower than a card; and last the search pill scrolls, then the toggle. So nothing covers another
/// control, and all of it can be reached.
private struct ChromeStays {
  /// Between the elements of the column, and from the first to the safe area's edge.
  private(set) var gap = Metrics.gap
  private(set) var pill, toggle, notice, card: Double?
  /// Whether they stand under the crosshair, over the panel.
  private(set) var noticeIsLow = false
  private(set) var cardIsLow = false
  /// How far down reaches what stays over the crosshair or in the column of a wide window.
  private(set) var end = 0.0
  /// Whether the row of the two buttons stands at the foot of the column of a wide window.
  private(set) var rowIsInColumn = false
  /// How far down the overlay toggle reaches over the panel, with its distance; 0: it stands in the column.
  private(set) var besideEnd = 0.0

  private let areas: ChromeAreas
  private let settings: Double?
  private let toggleIsBeside: Bool

  /// `rowRoom`: what the two buttons and their distance take. `others`: the least of the short notice, with
  /// its distance.
  init(_ input: ChromeInput, _ areas: ChromeAreas, toggleIsBeside: Bool, rowRoom: Double, others: Double) {
    self.areas = areas
    self.toggleIsBeside = toggleIsBeside
    let isNarrow = areas.kind == .compact
    pill = input.sizes[.searchPill]?.height
    settings = input.sizes[.settingsButton]?.height
    toggle = input.sizes[.overlayToggle]?.height
    let whole = input.sizes[.offlineNotice]?.height
    let leastNotice = whole.map { min($0, ChromeMetrics.leastNotice) }
    let leastCard = input.topCardStays ? input.sizes[.topCard].map { min($0.height, ChromeMetrics.least) } : nil

    // Whole, the notice may come close to the crosshair on a narrow window, but not over it.
    let isWhole = room(over: [whole, leastCard].compactMap { $0 }, gap: 0) >= (isNarrow ? -ChromeMetrics.clear : 0)
    if isNarrow {
      if let leastNotice { noticeIsLow = !isWhole && room(over: [leastNotice, leastCard ?? 0], gap: 0) < 0 }
      if leastCard != nil { cardIsLow = room(over: [], gap: 0) < 0 }
    }
    let stays = [noticeIsLow ? nil : isWhole ? whole : leastNotice, cardIsLow ? nil : leastCard].compactMap { $0 }
    // On a narrow window the opened card alone may come close to the crosshair too: the distances hold.
    let counted = isNarrow && whole == nil ? [] : stays
    let count = Double([first, columnToggle].compactMap { $0 }.count + counted.count)
    if count > 0 { gap = min(Metrics.gap, max(0, room(over: counted, gap: 0) / count)) }

    (notice, card) = (isWhole ? whole : leastNotice, leastCard)
    if !isWhole, !noticeIsLow, let whole, let least = leastNotice {
      notice = min(whole, least + max(0, room(over: stays, gap: gap)))
    }
    setEnds(rowRoom)
    // What is still missing is the pill's, then the toggle's.
    let low = [noticeIsLow ? notice : nil, cardIsLow ? card : nil].compactMap { $0 }
    let foot = low.reduce(others + ChromeMetrics.least + areas.panelInset) { $0 + $1 + Metrics.gap }
    func missing() -> Double { isNarrow ? end + gap + rowRoom + foot - areas.panelBottom : end - areas.bottom }
    pill = pill.map { lower($0, by: missing(), to: ChromeMetrics.leastCard) }
    setEnds(rowRoom)
    if toggleIsBeside {
      let missing = besideEnd + (rowIsInColumn ? 0 : rowRoom) + foot - areas.bottom
      toggle = toggle.map { lower($0, by: missing, to: ChromeMetrics.leastNotice) }
    } else {
      toggle = toggle.map { lower($0, by: missing(), to: ChromeMetrics.leastNotice) }
    }
    setEnds(rowRoom)
  }

  /// The height of the pill's row.
  var first: Double? { [pill, settings].compactMap { $0 }.max() }
  /// Where the column begins under the pill's row.
  var columnTop: Double { areas.top - Metrics.gap + gap + (first.map { $0 + gap } ?? 0) }

  /// The toggle's height where it stands in the column.
  private var columnToggle: Double? { toggleIsBeside ? nil : toggle }

  private func lower(_ height: Double, by missing: Double, to least: Double) -> Double {
    missing > ChromeMetrics.tolerance ? max(min(height, least), height - missing) : height
  }

  /// What the column has left when these stand under the pill and the toggle.
  private func room(over heights: [Double], gap: Double) -> Double {
    let all = [first, columnToggle].compactMap { $0 } + heights
    return areas.columnEnd - (areas.top - Metrics.gap) - all.reduce(0) { $0 + $1 + gap }
  }

  private mutating func setEnds(_ rowRoom: Double) {
    let below = [columnToggle, noticeIsLow ? nil : notice, cardIsLow ? nil : card].compactMap { $0 }
    end = columnTop + below.reduce(-gap) { $0 + $1 + gap }
    rowIsInColumn = areas.kind == .wide && end + rowRoom <= areas.bottom
    besideEnd = toggleIsBeside ? areas.top + (toggle ?? 0) + Metrics.gap : 0
  }
}

/// How wide each element may get in a window: what the views measure their heights at.
public func chromeWidths(window: LayoutSize, insets: LayoutInsets) -> [FloatingElement: Double] {
  let areas = ChromeAreas(window: window, insets: insets)
  var widths: [FloatingElement: Double] = [:]
  for element in FloatingElement.allCases {
    switch element {
    case .searchPill: widths[element] = max(0, areas.width - Metrics.touchTarget - Metrics.gap)
    case .settingsButton, .attributionButton, .locationButton: widths[element] = Metrics.touchTarget
    case .overlayToggle, .statusCard, .offlineNotice, .topCard, .debugBox: widths[element] = areas.width
    case .locationNotice: widths[element] = areas.kind == .compact ? areas.width : areas.panelWidth
    case .panel: widths[element] = areas.panelWidth
    }
  }
  return widths
}

/// The place of every measured element. From the bottom up: the panel, the row of the two buttons (on a
/// wide window at the foot of the controls' column) and the short notice. From the top down: the search pill with the Settings button, the
/// overlay toggle, the status card, the offline notice, the top card and the debug box, in the room
/// that is left over the crosshair or over the buttons. What has no room there at the largest text and must
/// not hide stands over the panel, under the crosshair (`ChromeStays`).
public func chromeLayout(_ input: ChromeInput) -> ChromeLayout {
  let areas = ChromeAreas(window: input.window, insets: input.insets)
  let widths = chromeWidths(window: input.window, insets: input.insets)
  let sizes = input.sizes
  var layout = ChromeLayout(kind: areas.kind, frames: [:])
  func place(_ element: FloatingElement, x: Double, y: Double, width: Double, height: Double) {
    layout.frames[element] = LayoutRect(x: x, y: y, width: width, height: height)
    if element != .debugBox, height < (sizes[element]?.height ?? 0) - ChromeMetrics.tolerance {
      layout.scrolling.insert(element)
    }
  }

  let buttons = [sizes[.locationButton]?.height, sizes[.attributionButton]?.height].compactMap { $0 }.max() ?? 0
  let rowRoom = buttons > 0 ? buttons + Metrics.gap : 0
  let shortNotice = sizes[.locationNotice]?.height
  let leastShortNotice = shortNotice.map { min($0, ChromeMetrics.leastNotice) + Metrics.gap } ?? 0

  // What never gives way, at the largest text sizes in the smallest windows. On a wide window the overlay
  // toggle then stands over the panel, in the other column.
  let first = [sizes[.searchPill]?.height, sizes[.settingsButton]?.height].compactMap { $0 }.max()
  let toggleIsBeside = areas.toggleStandsBeside(first: first, sizes)
  let stays = ChromeStays(
    input, areas, toggleIsBeside: toggleIsBeside, rowRoom: rowRoom, others: leastShortNotice)
  let gap = stays.gap
  // The row of the two buttons stands over the panel, on a wide window at the foot of the controls'
  // column. There it leaves the column where the text is so large that what never gives way needs it.
  let rowIsInColumn = stays.rowIsInColumn

  // The room of the panel and of what stands over it. On a narrow window the row may stand beside the
  // crosshair, at the window's sides, but never over what is above it.
  let foot =
    areas.kind == .compact
    ? areas.foot(below: stays.end + gap + rowRoom)
    : areas.foot(below: stays.besideEnd) - (rowIsInColumn ? 0 : rowRoom)
  var low: [(element: FloatingElement, height: Double)] = []
  if stays.noticeIsLow, let height = stays.notice { low.append((.offlineNotice, height)) }
  let leastPanel = ChromeMetrics.leastCard + areas.panelInset
  if stays.cardIsLow, let height = stays.card {
    // Under the crosshair it is as high as another card that scrolls, where the panel stays as high too.
    let free = low.reduce(foot - leastShortNotice - leastPanel - Metrics.gap) { $0 - $1.height - Metrics.gap }
    low.append((.topCard, max(height, min(sizes[.topCard]?.height ?? 0, ChromeMetrics.leastCard, free))))
  }
  let lowRoom = low.reduce(0) { $0 + $1.height + Metrics.gap }
  // The short notice scrolls before the panel gets lower than a card.
  let shortHeight = shortNotice.map {
    min($0, max(ChromeMetrics.leastNotice, foot - lowRoom - leastPanel - Metrics.gap))
  }
  let shortRoom = shortHeight.map { $0 + Metrics.gap } ?? 0

  // The panel. Without one its place is the safe area's edge.
  layout.panelRoom = max(foot - lowRoom - shortRoom, ChromeMetrics.least + areas.panelInset)
  layout.panelScrollsWhole = layout.panelRoom < input.panelHead - ChromeMetrics.tolerance
  var panelTop = areas.bottom + Metrics.gap
  if let panel = sizes[.panel] {
    let height = min(panel.height, layout.panelRoom)
    panelTop = areas.panelBottom - height
    place(.panel, x: areas.panelLeft, y: panelTop, width: areas.panelWidth, height: height)
  }

  var row = rowIsInColumn ? areas.bottom - buttons : panelTop - rowRoom
  if let size = sizes[.locationNotice], let height = shortHeight {
    var y = (rowIsInColumn ? panelTop : row) - shortRoom
    if areas.kind == .compact, !low.isEmpty || y < areas.clearBottom {
      // The notice needs the width, so it takes the place over the panel and the row goes above it.
      y = panelTop - shortRoom
      row = y - rowRoom
    }
    let x = areas.kind == .compact ? areas.left : areas.panelLeft
    place(.locationNotice, x: x, y: y, width: size.width, height: height)
  }
  if !low.isEmpty {
    // What the panel leaves over is theirs, the first one's first.
    var free = max(0, foot - lowRoom - shortRoom - (areas.panelBottom - panelTop))
    for i in low.indices {
      let more = min(free, max(0, (sizes[low[i].element]?.height ?? 0) - low[i].height))
      low[i].height += more
      free -= more
    }
    var y = panelTop - shortRoom
    for (element, height) in low.reversed() {
      y -= height + Metrics.gap
      place(element, x: areas.left, y: y, width: areas.width, height: height)
    }
    row = y - rowRoom
  }
  let (rowLeft, rowRight) = rowIsInColumn ? (areas.left, areas.left + areas.width) : (areas.rowLeft, areas.right)
  if let size = sizes[.attributionButton] {
    place(.attributionButton, x: rowLeft, y: row, width: size.width, height: size.height)
  }
  if let size = sizes[.locationButton] {
    place(.locationButton, x: rowRight - size.width, y: row, width: size.width, height: size.height)
  }

  // The column.
  let top = areas.top - Metrics.gap + gap
  if let height = stays.pill {
    place(.searchPill, x: areas.left, y: top, width: widths[.searchPill] ?? 0, height: height)
  }
  if let size = sizes[.settingsButton] {
    place(
      .settingsButton, x: areas.left + areas.width - size.width, y: top, width: size.width, height: size.height)
  }
  if toggleIsBeside, let toggle = sizes[.overlayToggle] {
    place(.overlayToggle, x: areas.panelLeft, y: areas.top, width: toggle.width, height: stays.toggle ?? 0)
  }
  let end =
    switch areas.kind {
    case .compact: min(areas.clearTop, row - Metrics.gap)
    case .wide: rowIsInColumn ? areas.bottom - rowRoom : areas.bottom
    }
  var elsewhere = Set(low.map(\.element))
  if toggleIsBeside { elsewhere.insert(.overlayToggle) }
  let column = ChromeColumn(input, stays, without: elsewhere, room: end - stays.columnTop)
  var y = stays.columnTop
  layout.hidden = column.hidden
  if sizes[.debugBox] != nil, column.heights[.debugBox] == nil { layout.hidden.insert(.debugBox) }
  layout.debugLines = column.debugLines
  for element in ChromeColumn.order {
    guard let height = column.heights[element], let size = sizes[element] else { continue }
    // A card is as wide as the column, and so is what scrolls; what is shorter than a line is as wide as
    // its text.
    let isWide = ChromeColumn.cards.contains(element) || height < size.height - ChromeMetrics.tolerance
    place(element, x: areas.left, y: y, width: isWide ? areas.width : min(size.width, areas.width), height: height)
    y += height + gap
  }
  return layout
}

/// The elements below the search pill in the room that they have, and what gives way (VIEW-11).
private struct ChromeColumn {
  static let order: [FloatingElement] = [.overlayToggle, .statusCard, .offlineNotice, .topCard, .debugBox]
  static let cards: Set<FloatingElement> = [.statusCard, .topCard, .debugBox]

  private(set) var heights: [FloatingElement: Double] = [:]
  private(set) var hidden: Set<FloatingElement> = []
  private(set) var debugLines: Int?

  private let input: ChromeInput
  private let elements: [FloatingElement]
  private let stays: ChromeStays
  private let room, gap: Double

  /// `without`: what stands elsewhere.
  init(_ input: ChromeInput, _ stays: ChromeStays, without: Set<FloatingElement>, room: Double) {
    self.input = input
    self.stays = stays
    self.room = room
    gap = stays.gap
    elements = Self.order.filter { !without.contains($0) }
    fit()
    if isTooHigh, heights[.topCard] != nil, !input.topCardStays { hide(.topCard) }
    if isTooHigh, heights[.statusCard] != nil { hide(.statusCard) }
    // The card that the button opened takes what is left, however little.
    if isTooHigh, input.topCardStays { shrink(.topCard, to: Metrics.touchTarget) }
  }

  /// How much higher the elements are than their room.
  private var excess: Double {
    heights.isEmpty ? 0 : heights.values.reduce(-gap) { $0 + $1 + gap } - room
  }
  private var isTooHigh: Bool { excess > ChromeMetrics.tolerance }

  /// Without a card, what gave way before it has its room again.
  private mutating func hide(_ element: FloatingElement) {
    hidden.insert(element)
    fit()
  }

  /// The debug lines give way first, then the top card scrolls, then the status card.
  private mutating func fit() {
    heights = [:]
    for element in elements where !hidden.contains(element) { heights[element] = input.sizes[element]?.height }
    if heights[.overlayToggle] != nil { heights[.overlayToggle] = stays.toggle }
    if heights[.offlineNotice] != nil { heights[.offlineNotice] = stays.notice }
    debugLines = nil
    cutDebugLines()
    shrink(.topCard, to: ChromeMetrics.leastCard)
    shrink(.statusCard, to: ChromeMetrics.leastCard)
  }

  /// The box shows whole lines, and without any it is not there.
  private mutating func cutDebugLines() {
    guard isTooHigh, let height = heights[.debugBox] else { return }
    let line = (height - ChromeMetrics.debugPadding) / Double(max(input.debugLines, 1))
    // As everywhere, half a point too much is no lack of room.
    let left = height - excess + ChromeMetrics.tolerance - ChromeMetrics.debugPadding
    let lines = line > 0 ? Int((left / line).rounded(.down)) : 0
    debugLines = max(lines, 0)
    heights[.debugBox] = lines > 0 ? ChromeMetrics.debugPadding + Double(lines) * line : nil
  }

  private mutating func shrink(_ element: FloatingElement, to least: Double) {
    guard isTooHigh, let height = heights[element], height > least else { return }
    heights[element] = max(least, height - excess)
  }
}
