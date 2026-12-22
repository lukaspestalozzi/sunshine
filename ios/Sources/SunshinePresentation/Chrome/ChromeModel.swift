// The floating elements of the map screen and their places (VIEW-10, VIEW-11, STATE-2). Stub:
// package 26 writes the body.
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
  public private(set) var layout = ChromeLayout(kind: .compact, frames: [:])

  @ObservationIgnored private var sizes: [FloatingElement: LayoutSize] = [:]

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
  }

  /// The window has this size and these insets.
  public func windowChanged(_ window: LayoutSize, insets: LayoutInsets) {
    guard self.window != window || self.insets != insets else { return }
    self.window = window
    self.insets = insets
    place()
  }

  /// A view has measured the size that its element would take; nil: it is not shown.
  public func measured(_ element: FloatingElement, _ size: LayoutSize?) {
    guard sizes[element] != size else { return }
    sizes[element] = size
    place()
  }

  /// The elements in reading order; the panel follows them.
  public var elements: [Element] {
    [
      buttons.pill, buttons.settings, toggle.group, status.card, offline, topCard.hint, topCard.attribution.card,
      debug.box, buttons.attribution, location.button, notice.notice,
    ]
  }

  private func place() {
    layout = chromeLayout(
      ChromeInput(
        window: window, insets: insets, sizes: sizes, topCardStays: topCard.attribution.isOpenedByButton))
  }
}
