// The top card: the card that the attribution button opened, else the first-run hint, else the
// attribution card that a launch expands (VIEW-10, VIEW-12, VIEW-13).
import Observation
import SunshineState

@MainActor @Observable public final class TopCardModel {
  public let hint: Element
  public let hintText = Element(
    .firstRunHintText, .text,
    text: "Drag the map or tap a point to place the crosshair. Drag the timeline to change the time.")
  public let gotIt = Element(.firstRunHintGotIt, .button, text: "Got it")
  public let attribution: AttributionModel

  @ObservationIgnored private let app: AppState

  public init(_ app: AppState, attribution: AttributionModel) {
    self.app = app
    self.attribution = attribution
    hint = Element(
      .firstRunHint, .group, name: "Getting started",
      children: [hintText, attribution.mapLine, attribution.elevationLine, gotIt])
    gotIt.onActivate = { [weak self] in self?.dismissHint() }
    attribution.onChange = { [weak self] in self?.show() }
    app.selection.onChange { [weak self] in self?.show() }
    show()
  }

  /// It is not dismissed, and the overlay is `Off`.
  private var hintIsWanted: Bool { !app.settings.values.hintDismissed && app.selection.overlay == .off }

  private func show() {
    attribution.hint(takesPlace: hintIsWanted)
    let isShown = hintIsWanted && !attribution.card.isShown
    if hint.isShown != isShown { hint.isShown = isShown }
  }

  /// For good: the setting stays.
  private func dismissHint() {
    app.settings.set(.hintDismissed, true)
    attribution.collapse()
    show()
  }
}
