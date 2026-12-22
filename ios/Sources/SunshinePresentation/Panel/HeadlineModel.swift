// The headline with the day's sun periods (INFO-8). Stub: package 27 writes the body.
import Observation

@MainActor @Observable public final class HeadlineModel {
  public let headline = Element(.sunshineHeadline, .text, text: "Sunshine …")
  /// The parts that never break in themselves: `Sunshine`, then each period.
  public internal(set) var parts = ["Sunshine", "…"]

  public init(_ app: AppState) {}
}
