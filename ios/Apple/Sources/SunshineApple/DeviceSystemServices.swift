// The device's settings that the app follows, and what it asks of the system (design D5.7).
import SunshinePlatform
import UIKit

final class DeviceSystemServices: SystemServices {
  private let changed = Guarded<(@MainActor @Sendable () -> Void)?>(nil)

  @MainActor init() {
    let changed = changed
    for name in [
      UIAccessibility.reduceMotionStatusDidChangeNotification, UIAccessibility.voiceOverStatusDidChangeNotification,
    ] {
      _ = NotificationCenter.default.addObserver(forName: name, object: nil, queue: .main) { _ in
        if let tell = changed.with({ $0 }) { onMain(tell) }
      }
    }
  }

  var reduceMotion: Bool { MainActor.assumeIsolated { UIAccessibility.isReduceMotionEnabled } }
  var screenReaderOn: Bool { MainActor.assumeIsolated { UIAccessibility.isVoiceOverRunning } }
  func onSettingsChange(_ f: @escaping @MainActor () -> Void) { changed.with { $0 = f } }
  func keepScreenOn(_ on: Bool) { MainActor.assumeIsolated { UIApplication.shared.isIdleTimerDisabled = on } }
  func open(_ address: String) {
    guard let url = URL(string: address) else { return }
    MainActor.assumeIsolated { UIApplication.shared.open(url, options: [:], completionHandler: nil) }
  }
  func openAppSettings() { open(MainActor.assumeIsolated { UIApplication.openSettingsURLString }) }
}

/// APPLE-3's continued-processing task. Not built yet (package 19): the platform refuses, and a
/// download runs while the app is in front.
struct DeviceBackgroundWork: BackgroundWork {
  func begin(title: String, onStop: @escaping @MainActor () -> Void) -> (any BackgroundTask)? { nil }
}
