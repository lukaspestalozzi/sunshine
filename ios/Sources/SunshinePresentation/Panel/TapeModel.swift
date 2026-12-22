// The time tape (INFO-5). Stub: package 24 writes the body.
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

  public init(_ app: AppState, strip: StripModel) {
    self.app = app
    self.strip = strip
    tape = Element(.timeTape, .adjustable, name: "Timeline", children: [strip.strip, needle])
    tape.actions = ["Earlier", "Later"]
    tape.onAction = { [app] in app.selection.move(steps: $0 == "Later" ? 1 : -1) }
  }

  /// Where an instant lies on the tape, in pt right of the needle.
  public func x(of t: Instant) -> Double { app.tape.geometry.x(of: t, needle: app.tape.needle) }

  public func viewChanged(widthPt: Double) { app.tape.viewChanged(widthPt: widthPt) }

  public func touches(_ samples: [TouchSample]) { app.tape.touches(samples) }

  /// Stamps a touch: the views have no clock.
  public func sample(id: Int, phase: TouchPhase, x: Double, y: Double, realMs: Double) -> TouchSample {
    TouchSample(id: id, phase: phase, x: x, y: y, at: app.platform.clock.now, realMs: realMs)
  }
}
