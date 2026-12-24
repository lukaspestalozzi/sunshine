// The motions of the pages, the sheets and the details (LOOK-4) on the app's own clock, as transitions
// (design D5.2): one at a time for each thing that moves, ended within 300 ms, and at once where the
// device asks for reduced motion. The camera moves on `Clock.animate`.
import Foundation
import SunshinePlatform

@MainActor public final class Motion {
  /// The length of every motion but the pulse; LOOK-4 allows 300 ms.
  public nonisolated static let ms: Int64 = 250

  private let platform: Platform
  private let label: String
  private var running: Cancel?

  /// `label` names the motion among the clock's entries.
  public init(_ platform: Platform, label: String) {
    self.platform = platform
    self.label = label
  }

  public var isRunning: Bool { running != nil }

  /// Moves a value: `frame` gets each place between the two, `to` last, then `done` is called. A motion
  /// that still runs ends where it is.
  public func move(
    from: Double, to: Double, _ frame: @escaping @MainActor (Double) -> Void,
    then done: @escaping @MainActor () -> Void = {}
  ) {
    stop()
    guard !platform.system.reduceMotion, from != to else {
      frame(to)
      return done()
    }
    running = platform.clock.transition(Self.ms, label) { [weak self] progress in
      guard let self else { return }
      if progress < 1 { return frame(from + (to - from) * Self.eased(progress)) }
      self.running = nil
      frame(to)
      done()
    }
  }

  /// Ends the motion where it is.
  public func stop() {
    running?.cancel()
    running = nil
  }

  /// Fast at first and slow at the end: the share of the way after a share of the time.
  public nonisolated static func eased(_ progress: Double) -> Double {
    let left = 1 - min(1, max(0, progress))
    return 1 - left * left * left
  }

  /// The pulse of the waiting location button: the opacity of its icon, `ms` after it began. It ends
  /// with the waiting; with reduced motion the icon stands at `Metrics.dimmed` instead.
  public nonisolated static func pulse(after ms: Double) -> Double {
    let swing = (1 + cos(2 * Double.pi * ms / pulseMs)) / 2
    return Metrics.dimmed + (1 - Metrics.dimmed) * swing
  }

  public nonisolated static let pulseMs = 1200.0
}
