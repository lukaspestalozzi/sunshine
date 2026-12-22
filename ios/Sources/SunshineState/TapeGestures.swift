// The gestures of the time tape (INFO-5, design D5.5). Stub: package 24 writes the body.
import SunshineCore
import SunshineData
import SunshinePlatform

/// The scale of the tape: time to pt from the needle.
public struct TapeGeometry: Sendable, Hashable {
  public var ptPerHour: Double

  public init(ptPerHour: Double) {
    self.ptPerHour = ptPerHour
  }

  /// How far right of the needle an instant lies.
  public func x(of t: Instant, needle: Instant) -> Double { Double(t - needle) / 3_600_000 * ptPerHour }
}

@MainActor public final class TapeGestures: Service {
  public private(set) var geometry = TapeGeometry(ptPerHour: 60)
  /// The exact time under the needle: between two steps while a finger or a fling moves the tape.
  public private(set) var needle: Instant

  private let platform: Platform
  private let selection: Selection
  private let moves = Observers<Void>()

  public init(platform: Platform, selection: Selection) {
    self.platform = platform
    self.selection = selection
    needle = selection.selected
  }

  /// The tape's width in pt.
  public func viewChanged(widthPt: Double) {}

  public func touches(_ samples: [TouchSample]) {}

  /// Calls `f` when the needle's time or the scale has changed.
  public func onChange(_ f: @escaping @MainActor () -> Void) { moves.add { f() } }

  public func shutDown() { moves.removeAll() }
}
