// The time tape (INFO-5): the selected day as a strip that moves under a needle in the middle. Every
// place is in pt right of the needle.
import Observation
import SunshineCore

/// An hour tick with its label, in pt right of the needle.
public struct TapeTick: Sendable, Hashable {
  public var x: Double
  public var label: String

  public init(x: Double, label: String) {
    self.x = x
    self.label = label
  }
}

/// The tape's parts from top to bottom, in pt: the strip, the ticks and their labels.
public enum TapeMetrics {
  public static let strip = 32.0
  public static let tick = 6.0
  public static let labelGap = 2.0
  public static let tickWidth = 1.0
  /// The needle of Ink with its edge of Paper on each side: it goes over the strip and the ticks.
  public static let needle = 3.0
  public static let needleEdge = 1.5

  /// The whole tape with labels of a height; never lower than a finger needs (LOOK-5).
  public static func height(label: Double) -> Double {
    max(Metrics.touchTarget, strip + tick + labelGap + label)
  }
}

@MainActor @Observable public final class TapeModel {
  /// One adjustable element with the actions `Earlier` and `Later`. Its states: `needle-time`,
  /// `hour-labels`.
  public let tape: Element
  public let needle = Element(.timeTapeNeedle, .image)
  public let strip: StripModel
  public internal(set) var ticks: [TapeTick] = []
  /// Where the day's strip begins and ends, in pt right of the needle.
  public internal(set) var dayStart = 0.0
  public internal(set) var dayEnd = 0.0

  @ObservationIgnored private let app: AppState
  /// The hours of the selected day, kept while only the time changes.
  @ObservationIgnored private var hours: (day: Day, zone: String, ticks: [(at: Instant, label: String)])?

  public init(_ app: AppState, strip: StripModel) {
    self.app = app
    self.strip = strip
    tape = Element(.timeTape, .adjustable, name: "Timeline", children: [strip.strip, needle])
    tape.actions = ["Earlier", "Later"]
    tape.onAction = { [app] in app.selection.move(steps: $0 == "Later" ? 1 : -1) }
    update()
    // The tape hears of every change of the selection before it tells its own observers.
    app.tape.onChange { [weak self] in self?.update() }
  }

  /// Where an instant lies on the tape, in pt right of the needle.
  public func x(of t: Instant) -> Double { app.tape.geometry.x(of: t, needle: app.tape.needle) }

  public func viewChanged(widthPt: Double) { app.tape.viewChanged(widthPt: widthPt) }

  public func touches(_ samples: [TouchSample]) { app.tape.touches(samples) }

  /// Whether a finger moves the strip: the panel under it does not scroll then.
  public var isDragging: Bool { app.tape.isDragging }

  /// Stamps a touch: the views have no clock.
  public func sample(id: Int, phase: TouchPhase, x: Double, y: Double, realMs: Double) -> TouchSample {
    TouchSample(id: id, phase: phase, x: x, y: y, at: app.platform.clock.now, realMs: realMs)
  }

  /// Whether a tick's label is drawn: one that the tape's edge would cut is not (LOOK-5, overview
  /// decision 19). `width`: the label's.
  public func showsLabel(of tick: TapeTick, width: Double) -> Bool {
    abs(tick.x) + width / 2 <= app.tape.widthPt / 2
  }

  private func update() {
    let selection = app.selection
    let day = selection.day
    if hours?.day != day || hours?.zone != selection.zone.id {
      let ticks = hourTicks(of: day, in: selection.zone).map { (at: $0.0, label: $0.label) }
      hours = (day, selection.zone.id, ticks)
      tape.states["hour-labels"] = ticks.map(\.label).joined(separator: " ")
    }
    tape.states["needle-time"] = "\(app.tape.needle.ms)"
    let value = timeText(selection.selected, in: selection.zone, offsetIfDiffersFrom: nil, alwaysOffset: false)
    if tape.value != value { tape.value = value }
    ticks = (hours?.ticks ?? []).map { TapeTick(x: x(of: $0.at), label: $0.label) }
    dayStart = x(of: day.start)
    dayEnd = x(of: day.end)
  }
}
