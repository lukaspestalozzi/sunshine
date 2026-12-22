// The setting `Keep screen on`: only while the map screen is in front (CFG-2), so not under another page
// and not in the background. A dialog over the map changes nothing: the map screen is still in front.
import SunshineData
import SunshinePlatform

@MainActor public final class KeepScreenOn: Service {
  private let platform: Platform
  private let settings: Settings
  private let router: Router
  private var isInFront = true
  /// What the system was last told.
  private var isKept = false

  public init(platform: Platform, settings: Settings, router: Router) {
    self.platform = platform
    self.settings = settings
    self.router = router
    settings.observe { [weak self] in self?.update() }
    router.onPage { [weak self] _ in self?.update() }
    update()
  }

  public func enteredBackground() {
    isInFront = false
    update()
  }

  public func enteredForeground() {
    isInFront = true
    update()
  }

  public func shutDown() { keep(false) }

  private func update() { keep(settings.values.keepScreenOn && router.page == .map && isInFront) }

  private func keep(_ on: Bool) {
    guard on != isKept else { return }
    isKept = on
    platform.system.keepScreenOn(on)
  }
}
