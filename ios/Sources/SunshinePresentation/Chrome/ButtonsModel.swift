// The search pill, the Settings button and the attribution button (VIEW-2, VIEW-10, VIEW-13).
import Observation
import SunshineCore
import SunshineState

@MainActor @Observable public final class ButtonsModel {
  public let pill = Element(.coordinatesLabel, .button, name: "Search places", symbol: "search")
  /// The crosshair's coordinates in the pill, in the format of the setting `Coordinates` (EARTH-5).
  public let coordinates = Element(.coordinatesText, .text)
  public let settings = Element(.settingsButton, .button, name: "Settings", symbol: "settings")
  public let attribution = Element(.attributionButton, .button, name: "Map information", symbol: "info")

  @ObservationIgnored private let app: AppState

  public init(_ app: AppState, attribution card: AttributionModel) {
    self.app = app
    pill.children = [coordinates]
    pill.onActivate = { [app] in app.router.open(.search) }
    settings.onActivate = { [app] in app.router.open(.settings) }
    attribution.onActivate = { [card] in card.toggle() }
    app.camera.onMove { [weak self] _ in self?.write() }
    app.settings.observe { [weak self] in self?.write() }
    write()
  }

  /// In every frame in which the camera moves.
  private func write() {
    let text = coordinatesText(app.camera.camera.centre, format: app.settings.values.coordinates)
    if coordinates.text != text { coordinates.text = text }
  }
}
