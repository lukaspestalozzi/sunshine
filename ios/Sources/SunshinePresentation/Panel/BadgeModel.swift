// The state badge (INFO-7): the crosshair's own sunshine state at the selected time, whatever the
// overlay shows (OVL-4).
import Observation
import SunshineCore

@MainActor @Observable public final class BadgeModel {
  /// Its state: `state`.
  public let badge = Element(.sunState, .text)
  /// What it shows, for its colour.
  public internal(set) var state = StepState.notComputed
  /// Every text that it may show: it is as wide as the widest of them.
  public nonisolated static let texts = [StepState.sun, .shade, .night, .unknown, .notComputed].map(text)

  /// What its text stands on; nil: the pattern of unknown (LOOK-1, LOOK-3).
  public var ground: Colour? {
    switch state {
    case .sun: Palette.sun
    case .shade: Palette.shade
    case .night: Palette.night
    case .unknown: nil
    case .notComputed: Palette.fog
    }
  }
  public var tone: Tone { state == .shade || state == .night ? .onDark : .plain }

  @ObservationIgnored private let app: AppState

  public init(_ app: AppState) {
    self.app = app
    show(app.stateAtCrosshair)
    app.selection.onChange { [weak self] in self?.update() }
    app.camera.onMove { [weak self] _ in self?.update() }
    app.point.observe { [weak self] in self?.update() }
  }

  private func update() {
    let state = app.stateAtCrosshair
    if state != self.state { show(state) }
  }

  private func show(_ state: StepState) {
    self.state = state
    badge.text = Self.text(state)
    badge.states["state"] = state.stated
  }

  nonisolated static func text(_ state: StepState) -> String {
    switch state {
    case .sun: "Sun"
    case .shade: "Shade"
    case .night: "Night"
    case .unknown: "Unknown"
    case .notComputed: "…"
    }
  }
}

extension AppState {
  /// The sunshine state at the crosshair at the selected time: the badge's, and the sun line's.
  var stateAtCrosshair: StepState { point.state(of: sun) }
}
