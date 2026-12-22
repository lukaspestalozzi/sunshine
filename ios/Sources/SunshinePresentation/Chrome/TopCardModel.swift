// The top card: the first-run hint, or else the attribution card (VIEW-10, VIEW-12). Stub: package
// 26 writes the body.
import Observation

@MainActor @Observable public final class TopCardModel {
  public let hint: Element
  public let hintText = Element(
    .firstRunHintText, .text,
    text: "Drag the map or tap a point to place the crosshair. Drag the timeline to change the time.")
  public let gotIt = Element(.firstRunHintGotIt, .button, text: "Got it")
  public let attribution: AttributionModel

  public init(_ app: AppState, attribution: AttributionModel) {
    self.attribution = attribution
    hint = Element(
      .firstRunHint, .group, children: [hintText, attribution.mapLine, attribution.elevationLine, gotIt])
    let dismissed = app.settings.values.hintDismissed
    hint.isShown = !dismissed
    attribution.card.isShown = dismissed
    gotIt.onActivate = { [app, weak hint] in
      app.settings.set(.hintDismissed, true)
      hint?.isShown = false
    }
  }
}
