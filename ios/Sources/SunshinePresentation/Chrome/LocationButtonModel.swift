// The location button (POS-1). Stub: package 29 writes the body.
import Observation

@MainActor @Observable public final class LocationButtonModel {
  /// Its states: `symbol` and `icon`.
  public let button = Element(.locationButton, .button, name: "My location", symbol: "location_searching")
  /// The pulse of the waiting button, 0 to 1; drawn as the icon's opacity.
  public internal(set) var iconOpacity = 1.0

  public init(_ app: AppState) {
    button.onActivate = { [app] in app.location.tapButton() }
  }
}
