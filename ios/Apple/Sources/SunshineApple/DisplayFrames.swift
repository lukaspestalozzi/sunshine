// A motion's frames, from the display's refresh (design D5.7).
import SunshinePlatform
import UIKit

/// Calls `frame` at every refresh, the last time with the progress 1. The display link keeps it until
/// then. While the app is not in front the display asks for no frame, and the motion ends at the
/// first one after the return.
@MainActor final class DisplayFrames: NSObject {
  private let ms: Double
  private let isCancelled: Guarded<Bool>
  private let frame: @MainActor (Double) -> Void
  private let elapsed = monotonicStopwatch()

  init(ms: Double, isCancelled: Guarded<Bool>, _ frame: @escaping @MainActor (Double) -> Void) {
    self.ms = ms
    self.isCancelled = isCancelled
    self.frame = frame
  }

  func start() {
    CADisplayLink(target: self, selector: #selector(refresh(_:))).add(to: .main, forMode: .common)
  }

  @objc private func refresh(_ link: CADisplayLink) {
    if isCancelled.with({ $0 }) { return link.invalidate() }
    let progress = ms > 0 ? min(1, elapsed() / ms) : 1
    if progress == 1 { link.invalidate() }
    frame(progress)
  }
}
