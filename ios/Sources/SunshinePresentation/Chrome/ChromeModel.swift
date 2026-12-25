// The floating elements of the map screen and their places (VIEW-10, VIEW-11, STATE-2). The views
// measure them, `chromeLayout` places them; what it hides for lack of room keeps its state.
import Observation
import SunshineState

@MainActor @Observable public final class ChromeModel {
  public let buttons: ButtonsModel
  public let toggle: OverlayToggleModel
  public let status: StatusCardModel
  public let offline = Element(
    .offlineNotice, .text, text: "You are offline. Map tiles may be missing.")
  public let topCard: TopCardModel
  public let debug: DebugBoxModel
  public let location: LocationButtonModel
  public let notice: NoticeModel

  public private(set) var window = LayoutSize.zero
  public private(set) var insets = LayoutInsets()

  /// What the views have measured, also of what is not shown now.
  private var sizes: [FloatingElement: LayoutSize] = [:]
  /// What the panel takes for its chips and a line below them, without the inset: that one changes with
  /// the keyboard, after the chips have been measured.
  private var panelHead = 0.0
  /// The height of a line of the debug box, and of how many lines it was taken.
  private var debugLine = 0.0
  @ObservationIgnored private var debugLinesDrawn = 0

  public init(_ app: AppState) {
    let attribution = AttributionModel(app)
    buttons = ButtonsModel(app, attribution: attribution)
    toggle = OverlayToggleModel(app)
    status = StatusCardModel(app)
    topCard = TopCardModel(app, attribution: attribution)
    debug = DebugBoxModel(app)
    location = LocationButtonModel(app)
    notice = NoticeModel(app)
    offline.isAnnounced = true
    offline.isShown = !app.connectivity.isOnline
    app.connectivity.onChange { [offline] in offline.isShown = !$0 }
    attribution.isWithoutRoom = { [weak self] in self?.layout.hidden.contains(.topCard) ?? false }
  }

  /// Where every element stands that is shown and has been measured.
  public var layout: ChromeLayout {
    var shown = sizes.filter { isShown($0.key) }
    let lines = debug.box.rows.count
    if shown[.debugBox] != nil {
      shown[.debugBox]?.height = ChromeMetrics.debugPadding + Double(lines) * debugLine
    }
    let inset = ChromeAreas(window: window, insets: insets).panelInset
    return chromeLayout(
      ChromeInput(
        window: window, insets: insets, sizes: shown, topCardStays: topCard.attribution.isOpenedByButton,
        debugLines: lines, panelHead: panelHead + inset))
  }

  /// How wide each element may get: what the views measure at.
  public var widths: [FloatingElement: Double] { chromeWidths(window: window, insets: insets) }

  /// The window has this size and these insets.
  public func windowChanged(_ window: LayoutSize, insets: LayoutInsets) {
    guard self.window != window || self.insets != insets else { return }
    self.window = window
    self.insets = insets
  }

  /// A view has measured the size that its element would take; nil: it is not shown. `lines`: how many
  /// lines of the debug box it has drawn.
  public func measured(_ element: FloatingElement, _ size: LayoutSize?, lines: Int = 0) {
    if element == .debugBox, let size, lines > 0 {
      let line = max(0, size.height - ChromeMetrics.debugPadding) / Double(lines)
      // Some lines wrap. A cut box whose lines are lower on average does not grow by that, or it would
      // be cut and grow in turns.
      if line > debugLine || lines == debugLinesDrawn || lines == debug.box.rows.count { debugLine = line }
      debugLinesDrawn = lines
    }
    guard sizes[element] != size else { return }
    sizes[element] = size
  }

  /// The panel's view has measured its row of chips at the panel's width. `line`: the height of a line of
  /// the headline.
  public func measuredChips(_ height: Double, line: Double) {
    let head = 2 * Metrics.panelPadding + height + Metrics.gap + line
    if panelHead != head { panelHead = head }
  }

  /// The elements in reading order; the panel follows them.
  public var elements: [Element] {
    [
      buttons.pill, buttons.settings, toggle.group, status.card, offline, topCard.hint, topCard.attribution.card,
      debug.box, buttons.attribution, location.button, notice.notice,
    ]
  }

  private func isShown(_ element: FloatingElement) -> Bool {
    switch element {
    case .searchPill: buttons.pill.isShown
    case .settingsButton: buttons.settings.isShown
    case .overlayToggle: toggle.group.isShown
    case .statusCard: status.card.isShown
    case .offlineNotice: offline.isShown
    case .topCard: topCard.hint.isShown || topCard.attribution.card.isShown
    case .debugBox: debug.box.isShown
    case .attributionButton: buttons.attribution.isShown
    case .locationButton: location.button.isShown
    case .locationNotice: notice.notice.isShown
    case .panel: true
    }
  }
}
