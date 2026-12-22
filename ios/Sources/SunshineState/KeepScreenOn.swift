// The setting `Keep screen on`: only while the map screen is in front (CFG-2). Stub: package 23
// writes the body.
import SunshineData
import SunshinePlatform

@MainActor public final class KeepScreenOn: Service {
  private let platform: Platform
  private let settings: Settings
  private let router: Router

  public init(platform: Platform, settings: Settings, router: Router) {
    self.platform = platform
    self.settings = settings
    self.router = router
  }
}
