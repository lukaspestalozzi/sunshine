// The state badge (INFO-7). Stub: package 27 writes the body.
import Observation
import SunshineCore

@MainActor @Observable public final class BadgeModel {
  /// Its state: `state`.
  public let badge = Element(.sunState, .text, text: "…")
  /// What it shows, for its colour.
  public internal(set) var state = StepState.notComputed

  public init(_ app: AppState) {}
}
