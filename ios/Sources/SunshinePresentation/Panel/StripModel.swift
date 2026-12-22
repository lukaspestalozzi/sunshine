// The strip of the time tape and the progress in the footer (INFO-6). Stub: package 27 writes the
// body.
import Observation
import SunshineCore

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
  /// Its state: `steps`.
  public let strip = Element(.timeTapeStrip, .image)
  public let progress = Element(.tapeProgress, .text)
  public internal(set) var pieces: [StripPiece] = []

  public init(_ app: AppState) {}
}
