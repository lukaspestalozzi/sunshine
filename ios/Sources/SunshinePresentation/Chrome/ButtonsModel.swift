// The search pill, the Settings button and the attribution button (VIEW-2, VIEW-10, VIEW-13). Stub:
// package 26 writes the body.
import Observation

@MainActor @Observable public final class ButtonsModel {
  public let pill = Element(.coordinatesLabel, .button, name: "Search places", symbol: "search")
  /// The crosshair's coordinates in the pill.
  public let coordinates = Element(.coordinatesText, .text)
  public let settings = Element(.settingsButton, .button, name: "Settings", symbol: "settings")
  public let attribution = Element(.attributionButton, .button, name: "Map information", symbol: "info")

  public init(_ app: AppState, attribution card: AttributionModel) {
    pill.children = [coordinates]
    pill.onActivate = { [app] in app.router.open(.search) }
    settings.onActivate = { [app] in app.router.open(.settings) }
    attribution.onActivate = { [card] in card.toggle() }
  }
}
