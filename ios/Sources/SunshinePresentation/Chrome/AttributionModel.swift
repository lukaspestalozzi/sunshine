// The attribution card with the legend (VIEW-13, SRC-2, OVL-5): expanded at a launch until the first
// gesture or for 5 s, and from the first tap on its button only as the button says.
import Observation
import SunshinePlatform

@MainActor @Observable public final class AttributionModel {
  /// Shown while it is on the map screen: expanded or opened, and not behind the first-run hint.
  public let card: Element
  /// The two lines of SRC-2: in this card, or in the first-run hint while that one shows.
  public let mapLine: LinkLineElement
  public let elevationLine: LinkLineElement
  public let legend: Element
  public let shade: Element
  public let unknown: Element
  /// The swatches are drawn, not written: Shade's colour and the hatching.
  public let shadeSwatch = Element(.legendShadeSwatch, .image)
  public let unknownSwatch = Element(.legendUnknownSwatch, .image)
  public let shadeText = Element(.unnamed, .text, text: "Shade")
  public let unknownText = Element(.unnamed, .text, text: "Unknown")
  /// Whether the button opened the card: it then never hides for lack of room.
  public private(set) var isOpenedByButton = false

  /// How long the card stays that a launch has expanded.
  static let shownMs: Int64 = 5000

  /// Whether the launch's card has not collapsed yet.
  @ObservationIgnored private var isExpanded = true
  /// Whether the first-run hint stands in the place of the launch's card.
  @ObservationIgnored private var isBehindHint = false
  @ObservationIgnored private var timer: Cancel?
  @ObservationIgnored private let clock: any Clock
  /// Whether the layout has hidden the card for lack of room (VIEW-11).
  @ObservationIgnored var isWithoutRoom: @MainActor () -> Bool = { false }
  /// The card has come or gone.
  @ObservationIgnored var onChange: @MainActor () -> Void = {}

  public init(_ app: AppState) {
    clock = app.platform.clock
    mapLine = app.linkLine(.attributionMap, .map)
    elevationLine = app.linkLine(.attributionElevation, .elevation)
    shade = Element(.legendShade, .group, children: [shadeSwatch, shadeText])
    unknown = Element(.legendUnknown, .group, children: [unknownSwatch, unknownText])
    legend = Element(.overlayLegend, .group, name: "Legend", children: [shade, unknown])
    card = Element(.attribution, .group, children: [mapLine, elevationLine, legend])
    card.isShown = false
    app.gestures.onGesture { [weak self] in self?.collapseUnlessOpened() }
    app.router.onShutDown { [weak self] in self?.stop() }
  }

  /// A tap on the attribution button: closes the card where the user sees it, and opens it where not:
  /// collapsed, behind the hint or without room. No gesture and no time closes it from then on.
  func toggle() {
    isOpenedByButton = !card.isShown || isWithoutRoom()
    isExpanded = false
    show()
  }

  /// The launch's card is gone: after `Got it` (VIEW-12), and for a return, which is no launch.
  public func collapse() {
    isExpanded = false
    isOpenedByButton = false
    show()
  }

  /// The first-run hint takes or leaves the place of the launch's card.
  func hint(takesPlace: Bool) {
    isBehindHint = takesPlace
    show()
  }

  private func collapseUnlessOpened() {
    if !isOpenedByButton { collapse() }
  }

  private func show() {
    let isShown = isOpenedByButton || (isExpanded && !isBehindHint)
    if !isShown || isOpenedByButton {
      stop()
    } else if timer == nil {
      // The 5 s count from its showing (overview A14).
      timer = clock.after(Self.shownMs, "attribution card") { [weak self] in self?.collapseUnlessOpened() }
    }
    guard card.isShown != isShown else { return }
    card.isShown = isShown
    onChange()
  }

  private func stop() {
    timer?.cancel()
    timer = nil
  }
}
