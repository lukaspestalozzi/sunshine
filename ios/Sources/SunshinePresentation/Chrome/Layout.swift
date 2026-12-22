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

  public init(
    window: LayoutSize, insets: LayoutInsets, sizes: [FloatingElement: LayoutSize], topCardStays: Bool = false,
    debugLines: Int = 0
  ) {
    self.window = window
    self.insets = insets
    self.sizes = sizes
    self.topCardStays = topCardStays
    self.debugLines = debugLines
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

  /// The distance to the safe area and between the controls of the column: 8 pt, and less where what
  /// never gives way (`fixed`, under the pill's row) would come near the crosshair on a narrow window.
  func gap(first: Double?, fixed: [Double]) -> Double {
    let heights = ([first] + fixed).compactMap { $0 }
    guard kind == .compact, !heights.isEmpty else { return Metrics.gap }
    let room = clearTop - (top - Metrics.gap) - heights.reduce(0, +)
    return min(Metrics.gap, max(0, room / Double(heights.count)))
  }

  /// The most that the panel takes, so that the crosshair, what never gives way and what stands over the
  /// panel keep their places. `fixedEnd`: how far down reaches what never gives way over it.
  func panelRoom(above: Double, fixedEnd: Double) -> Double {
    let edge = max(kind == .compact ? clearBottom : top, fixedEnd)
    // What is docked needs the least height above the safe area's edge.
    let below = kind == .compact ? panelBottom - bottom - Metrics.gap : 0
    return max(panelBottom - edge - above, ChromeMetrics.leastCard + below)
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
/// that is left over the crosshair or over the buttons.
public func chromeLayout(_ input: ChromeInput) -> ChromeLayout {
  let areas = ChromeAreas(window: input.window, insets: input.insets)
  let widths = chromeWidths(window: input.window, insets: input.insets)
  let sizes = input.sizes
  var layout = ChromeLayout(kind: areas.kind, frames: [:])

  let first = [sizes[.searchPill]?.height, sizes[.settingsButton]?.height].compactMap { $0 }.max()
  let buttons = [sizes[.locationButton]?.height, sizes[.attributionButton]?.height].compactMap { $0 }.max() ?? 0
  let rowRoom = buttons > 0 ? buttons + Metrics.gap : 0

  // What never gives way, at the largest text sizes in the smallest windows. On a wide window the overlay
  // toggle then stands over the panel, in the other column; on a narrow one the distances shrink before
  // anything comes near the crosshair.
  let toggleIsBeside = areas.toggleStandsBeside(first: first, sizes)
  let fixed = [toggleIsBeside ? nil : sizes[.overlayToggle]?.height, sizes[.offlineNotice]?.height]
    .compactMap { $0 }
  let gap = areas.gap(first: first, fixed: fixed)
  let top = areas.top - Metrics.gap + gap
  let columnTop = top + (first.map { $0 + gap } ?? 0)
  let fixedEnd = columnTop + fixed.reduce(-gap) { $0 + $1 + gap }
  // The row of the two buttons stands over the panel, on a wide window at the foot of the controls'
  // column. There it leaves the column where the text is so large that what never gives way needs it.
  let rowIsInColumn = areas.kind == .wide && fixedEnd + rowRoom <= areas.bottom
  let besideEnd = toggleIsBeside ? areas.top + (sizes[.overlayToggle]?.height ?? 0) + Metrics.gap : 0

  // The panel. Without one its place is the safe area's edge.
  let noticeRoom = sizes[.locationNotice].map { $0.height + Metrics.gap } ?? 0
  // On a narrow window the row may stand beside the crosshair, at the window's sides.
  layout.panelRoom = areas.panelRoom(
    above: noticeRoom + (areas.kind == .compact || rowIsInColumn ? 0 : rowRoom),
    fixedEnd: areas.kind == .compact ? fixedEnd + gap + rowRoom : besideEnd)
  var panelTop = areas.bottom + Metrics.gap
  if let panel = sizes[.panel] {
    let height = min(panel.height, layout.panelRoom)
    panelTop = areas.panelBottom - height
    layout.frames[.panel] = LayoutRect(x: areas.panelLeft, y: panelTop, width: areas.panelWidth, height: height)
    if height < panel.height - ChromeMetrics.tolerance { layout.scrolling.insert(.panel) }
  }

  var row = rowIsInColumn ? areas.bottom - buttons : panelTop - rowRoom
  if let size = sizes[.locationNotice] {
    var y = (rowIsInColumn ? panelTop : row) - noticeRoom
    if areas.kind == .compact, y < areas.clearBottom {
      // The notice needs the width, so it takes the place over the panel and the row goes above it.
      y = panelTop - noticeRoom
      row = y - rowRoom
    }
    let x = areas.kind == .compact ? areas.left : areas.panelLeft
    layout.frames[.locationNotice] = LayoutRect(x: x, y: y, width: size.width, height: size.height)
  }
  let (rowLeft, rowRight) = rowIsInColumn ? (areas.left, areas.left + areas.width) : (areas.rowLeft, areas.right)
  if let size = sizes[.attributionButton] {
    layout.frames[.attributionButton] = LayoutRect(x: rowLeft, y: row, width: size.width, height: size.height)
  }
  if let size = sizes[.locationButton] {
    layout.frames[.locationButton] = LayoutRect(
      x: rowRight - size.width, y: row, width: size.width, height: size.height)
  }

  // The column.
  if let pill = sizes[.searchPill] {
    layout.frames[.searchPill] = LayoutRect(
      x: areas.left, y: top, width: widths[.searchPill] ?? 0, height: pill.height)
  }
  if let settings = sizes[.settingsButton] {
    layout.frames[.settingsButton] = LayoutRect(
      x: areas.left + areas.width - settings.width, y: top, width: settings.width, height: settings.height)
  }
  if toggleIsBeside, let toggle = sizes[.overlayToggle] {
    layout.frames[.overlayToggle] = LayoutRect(
      x: areas.panelLeft, y: areas.top, width: toggle.width, height: toggle.height)
  }
  let end =
    switch areas.kind {
    case .compact: min(areas.clearTop, row - Metrics.gap)
    case .wide: rowIsInColumn ? areas.bottom - rowRoom : areas.bottom
    }
  let column = ChromeColumn(input, without: toggleIsBeside ? .overlayToggle : nil, room: end - columnTop, gap: gap)
  var y = columnTop
  layout.hidden = column.hidden
  if sizes[.debugBox] != nil, column.heights[.debugBox] == nil { layout.hidden.insert(.debugBox) }
  layout.debugLines = column.debugLines
  for element in ChromeColumn.order {
    guard let height = column.heights[element], let size = sizes[element] else { continue }
    // A card is as wide as the column; what is shorter than a line is as wide as its text.
    let width = ChromeColumn.cards.contains(element) ? areas.width : min(size.width, areas.width)
    layout.frames[element] = LayoutRect(x: areas.left, y: y, width: width, height: height)
    if element != .debugBox, height < size.height - ChromeMetrics.tolerance { layout.scrolling.insert(element) }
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
  private let room, gap: Double

  /// `without`: an element that stands elsewhere.
  init(_ input: ChromeInput, without: FloatingElement?, room: Double, gap: Double) {
    self.input = input
    self.room = room
    self.gap = gap
    elements = Self.order.filter { $0 != without }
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
