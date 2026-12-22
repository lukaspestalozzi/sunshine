// The device's time, timers and display frames (design D5.7).
import Foundation
import SunshineCore
import SunshinePlatform
import Synchronization
import UIKit

final class DeviceClock: Clock {
  private let device = Mutex<DeviceZone>(DeviceZone(zone: TimeZone.current))

  var now: Instant { Instant(ms: Int64((Date().timeIntervalSince1970 * 1000).rounded(.down))) }
  var zone: any ZoneRules { device.withLock { $0 } }

  func refreshZone() {
    NSTimeZone.resetSystemTimeZone()
    let zone = DeviceZone(zone: TimeZone.current)
    device.withLock { $0 = zone }
  }

  func after(_ ms: Int64, _ label: String, _ fire: @escaping @MainActor () -> Void) -> Cancel {
    let isCancelled = Guarded(false)
    DispatchQueue.main.asyncAfter(deadline: .now() + .milliseconds(Int(max(0, ms)))) {
      MainActor.assumeIsolated { if !isCancelled.with({ $0 }) { fire() } }
    }
    return Cancel { isCancelled.with { $0 = true } }
  }

  func animate(_ ms: Int64, _ label: String, _ frame: @escaping @MainActor (_ progress: Double) -> Void) -> Cancel {
    let isCancelled = Guarded(false)
    onMain { DisplayFrames(ms: Double(ms), isCancelled: isCancelled, frame).start() }
    return Cancel { isCancelled.with { $0 = true } }
  }

  func onFrame(_ f: @escaping @MainActor () -> Void) -> Cancel {
    animate(0, "a display frame") { _ in f() }
  }

  func stopwatch() -> @Sendable () -> Double { monotonicStopwatch() }
}

/// Calls a motion's frames from the display's refresh, the last one with the progress 1. The display
/// link keeps it until then.
@MainActor private final class DisplayFrames: NSObject {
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

/// The rules of the device's zone.
struct DeviceZone: ZoneRules {
  let zone: TimeZone

  var id: String { zone.identifier }

  func offsetSeconds(at t: Instant) -> Int { zone.secondsFromGMT(for: date(t)) }

  func transitions(from: Instant, to: Instant) -> [Instant] {
    var found: [Instant] = []
    // The next transition after an instant: one at `from` itself comes after the millisecond before.
    var at = date(from - 1)
    while let next = zone.nextDaylightSavingTimeTransition(after: at), next < date(to) {
      if offsetSeconds(at: instant(next)) != offsetSeconds(at: instant(next) - 1) { found.append(instant(next)) }
      at = next
    }
    return found
  }

  private func date(_ t: Instant) -> Date { Date(timeIntervalSince1970: Double(t.ms) / 1000) }
  private func instant(_ d: Date) -> Instant { Instant(ms: Int64((d.timeIntervalSince1970 * 1000).rounded())) }
}
