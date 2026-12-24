// The location button (POS-1): its symbol, and the pulse while it waits for a position (LOOK-4).
import Observation
import SunshineCore
import SunshinePlatform
import SunshineState

@MainActor @Observable public final class LocationButtonModel {
  /// Its states: `symbol` and `icon`.
  public let button = Element(.locationButton, .button, name: "My location", symbol: "location_searching")
  /// The pulse of the waiting button, 0 to 1; drawn as the icon's opacity.
  public internal(set) var iconOpacity = 1.0

  @ObservationIgnored private let app: AppState
  @ObservationIgnored private var pulse: Cancel?

  public init(_ app: AppState) {
    self.app = app
    button.onActivate = { [app] in app.location.tapButton() }
    app.location.onChange { [weak self] in self?.show() }
    app.router.onPage { [weak self] _ in self?.show() }
    app.router.onShutDown { [weak self] in self?.endPulse() }
    show()
  }

  private func show() {
    let state = app.location.button
    write("symbol", state == .ready ? "my_location" : "location_searching")
    button.symbol = button.states["symbol"]
    guard state == .waiting else {
      endPulse()
      iconOpacity = 1
      return write("icon", "steady")
    }
    guard !app.platform.system.reduceMotion else { return dim() }
    write("icon", "pulsing")
    // Under another page nobody sees it, and each beat would cost a frame.
    guard app.router.page == .map else { return endPulse() }
    guard pulse == nil else { return }
    let start = app.platform.clock.now
    pulse = app.platform.clock.decorate { [weak self] in self?.beat(since: start) }
  }

  private func beat(since start: Instant) {
    guard !app.platform.system.reduceMotion else { return dim() }
    let next = Motion.pulse(after: Double(app.platform.clock.now - start))
    if next != iconOpacity { iconOpacity = next }
  }

  /// With reduced motion the waiting icon stands still, dimmed.
  private func dim() {
    endPulse()
    iconOpacity = Metrics.dimmed
    write("icon", "dimmed")
  }

  private func endPulse() {
    pulse?.cancel()
    pulse = nil
  }

  private func write(_ state: String, _ value: String) {
    if button.states[state] != value { button.states[state] = value }
  }
}
