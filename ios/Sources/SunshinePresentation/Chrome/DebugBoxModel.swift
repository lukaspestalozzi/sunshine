// The debug box (CFG-4). Stub: package 30 writes the body.
import Observation

@MainActor @Observable public final class DebugBoxModel {
  /// One row for each line of the groups whose switch is on.
  public let box = ListElement<Element>(.debugBox)

  public init(_ app: AppState) {
    box.isShown = false
  }
}
