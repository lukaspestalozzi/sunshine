// The device's settings that the app follows, and what it asks of the system (design D5.7).
import Foundation
import SunshinePlatform
import UIKit

public final class DeviceSystemServices: SystemServices {
  private struct Listener {
    var tell: (@MainActor @Sendable () -> Void)?
  }
  private let changed = Guarded(Listener())

  @MainActor public init() {
    let changed = changed
    for name in [
      UIAccessibility.reduceMotionStatusDidChangeNotification, UIAccessibility.voiceOverStatusDidChangeNotification,
    ] {
      _ = NotificationCenter.default.addObserver(forName: name, object: nil, queue: nil) { _ in
        if let tell = changed.with({ $0.tell }) { onMain(tell) }
      }
    }
  }

  public var reduceMotion: Bool { MainActor.assumeIsolated { UIAccessibility.isReduceMotionEnabled } }
  public var screenReaderOn: Bool { MainActor.assumeIsolated { UIAccessibility.isVoiceOverRunning } }
  public func onSettingsChange(_ f: @escaping @MainActor () -> Void) { changed.with { $0.tell = f } }
  public func keepScreenOn(_ on: Bool) { MainActor.assumeIsolated { UIApplication.shared.isIdleTimerDisabled = on } }
  public func open(_ address: String) {
    guard let url = URL(string: address) else { return }
    MainActor.assumeIsolated { UIApplication.shared.open(url, options: [:], completionHandler: nil) }
  }
  public func openAppSettings() { open(UIApplication.openSettingsURLString) }
}
