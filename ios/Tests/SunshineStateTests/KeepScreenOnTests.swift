import SunshineData
import SunshinePlatform
import SunshineState
import Testing

/// CFG-2: the screen stays on only while the setting is on and the map screen is in front.
@MainActor
struct KeepScreenOnTests {
  private let fake = FakePlatform()
  private let settings: Settings
  private let router = Router()
  private var isKept: Bool { fake.system.keepsScreenOn }

  init() { settings = Settings(platform: fake.platform) }

  private func service() -> KeepScreenOn { KeepScreenOn(platform: fake.platform, settings: settings, router: router) }

  @Test func followsTheSettingAndThePage() {
    let service = service()
    #expect(!isKept)
    router.open(.settings)
    settings.set(.keepScreenOn, true)
    #expect(!isKept)
    router.back()
    #expect(isKept)
    router.present(.date)
    #expect(isKept)
    router.open(.search)
    #expect(!isKept)
    router.back()
    settings.set(.keepScreenOn, false)
    #expect(!isKept)
    service.shutDown()
  }

  @Test func holdsFromTheLaunchAndNotInTheBackground() {
    settings.set(.keepScreenOn, true)
    let service = service()
    #expect(isKept)
    service.enteredBackground()
    #expect(!isKept)
    service.enteredForeground()
    #expect(isKept)
    service.shutDown()
    #expect(!isKept)
  }
}
