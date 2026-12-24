// The strip of the time tape and the progress in the footer (INFO-6): one state per step of the
// selected day at the place where the camera rests.
import Observation
import SunshineCore
import SunshineState

/// A stretch of the day in one state, for drawing.
public struct StripPiece: Sendable, Hashable {
  public var start, end: Instant
  public var state: StepState

  public init(start: Instant, end: Instant, state: StepState) {
    self.start = start
    self.end = end
    self.state = state
  }
}

@MainActor @Observable public final class StripModel {
  /// Its state: `steps`, each step's start in ms since 1970 and its state, separated by commas.
  public let strip = Element(.timeTapeStrip, .image)
  public let progress = Element(.tapeProgress, .text)
  public internal(set) var pieces: [StripPiece] = []

  /// What the states depend on beside the overlay's own.
  private struct Cause: Equatable {
    var day: Day
    var stepMinutes: Int
    var point: Int
    var isOverlay: Bool
  }

  @ObservationIgnored private let app: AppState
  @ObservationIgnored private var cause: Cause?
  /// The map zoom of the last rest: the strip keeps its states while the camera moves.
  @ObservationIgnored private var zoom: Double

  /// From here on the strip shows the overlay's cells (OVL-2).
  private nonisolated static let overlayZoom = 11.0

  public init(_ app: AppState) {
    self.app = app
    zoom = app.camera.camera.zoom
    update()
    app.selection.onChange { [weak self] in self?.update() }
    app.camera.onRest { [weak self] in
      self?.zoom = $0.zoom
      self?.update()
    }
    app.point.observe { [weak self] in self?.update() }
    app.overlay.observe { [weak self] in self?.update(ofOverlay: true) }
  }

  private func update(ofOverlay: Bool = false) {
    let selection = app.selection
    let isOverlay = selection.overlay == .sunShade && zoom >= Self.overlayZoom
    let cause = Cause(
      day: selection.day, stepMinutes: selection.stepMinutes, point: app.point.version, isOverlay: isOverlay)
    guard cause != self.cause || (ofOverlay && isOverlay) else { return }
    self.cause = cause
    let starts = steps(of: cause.day, stepMinutes: cause.stepMinutes)
    let states = starts.map { start in
      let own = app.point.stepState(at: start)
      return isOverlay && own != .night ? app.overlay.stepState(at: start) : own
    }
    let pieces = Self.pieces(starts, states, end: cause.day.end)
    if pieces != self.pieces { self.pieces = pieces }
    strip.states["steps"] = zip(starts, states).map { "\($0.ms) \($1.stated)" }.joined(separator: ",")
    let ready = isOverlay ? app.overlay.readySteps(of: cause.day) : states.count { $0 != .notComputed }
    progress.show("\(min(ready, starts.count) * 100 / max(starts.count, 1)) %")
  }

  /// Neighbours in one state are one piece; the last one ends with the day.
  static func pieces(_ starts: [Instant], _ states: [StepState], end: Instant) -> [StripPiece] {
    var pieces: [StripPiece] = []
    for (start, state) in zip(starts, states) where pieces.last?.state != state {
      if let last = pieces.indices.last { pieces[last].end = start }
      pieces.append(StripPiece(start: start, end: end, state: state))
    }
    return pieces
  }
}

extension StepState {
  /// Its name among the readable states of STEPS 10.3.
  var stated: String {
    switch self {
    case .night: "night"
    case .sun: "sun"
    case .shade: "shade"
    case .unknown: "unknown"
    case .notComputed: "not computed"
    }
  }
}
