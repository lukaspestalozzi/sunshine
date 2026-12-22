import Foundation
import SunshineCore
import SunshinePlatform
import Testing

@testable import SunshineData

/// CFG-1 and STATE-4 on the two stores, and the format of step 33.
@MainActor
struct SettingsTests {
  private let fake = FakePlatform()

  private func settings() -> SettingsValues { Settings(platform: fake.platform).values }

  /// Stores rows of step 33 and gives what the app reads at its next start.
  private func stored(_ rows: (String, String)...) -> SettingsValues {
    for row in rows {
      for entry in SettingsFormat.entries(for: row) {
        (entry.store == .settings ? fake.storage.settings : fake.storage.local).set(entry.key, entry.value)
      }
    }
    return settings()
  }

  @Test func withoutAnythingStoredTheDefaultsHold() {
    #expect(settings() == SettingsValues())
    #expect(fake.storage.settings.keys.isEmpty && fake.storage.local.keys.isEmpty)
  }

  @Test func everyValueComesBackAfterARestart() {
    let settings = Settings(platform: fake.platform)
    settings.set(.coordinates, .lv95)
    settings.set(.keepScreenOn, true)
    settings.set(.startAt, .alpsOverview)
    settings.set(.overlayOpacityPercent, 90)
    settings.set(.shadeResolution, .custom)
    settings.set(.customCellPt, 3.5)
    settings.set(.customStepMinutes, 20)
    settings.set(.browsedLimitMiB, 2048)
    settings.set(.reuseSearchesHours, 1)
    settings.set(.debugTimings, true)
    settings.set(.debugTiles, true)
    settings.set(.debugDayState, true)
    settings.set(.debugAgreement, true)
    settings.set(.lastView, StoredView(centre: LatLon(lat: -46.68634712, lon: 7.86320009), zoom: 12.34567))
    settings.set(.detailsExpanded, true)
    settings.set(.hintDismissed, true)
    let next = self.settings()
    #expect(next == settings.values)
    #expect(next.resolution == Resolution(cellPt: 3.5, stepMinutes: 20))
    // Overview A21: only the settings of CFG-1 follow the device's backup.
    #expect(fake.storage.local.keys == ["details-expanded", "hint-dismissed", "last-view"])
    #expect(fake.storage.settings.keys.count == 13)
    settings.set(.lastView, nil)
    #expect(self.settings().lastView == nil && !fake.storage.local.keys.contains("last-view"))
  }

  @Test func aChangeIsToldOnceAndAtOnce() {
    let settings = Settings(platform: fake.platform)
    var told: [CoordinateFormat] = []
    settings.observe { told.append(settings.values.coordinates) }
    settings.set(.coordinates, .dms)
    settings.set(.coordinates, .dms)
    #expect(told == [.dms])
  }

  @Test func theRowsOfAStoredSettingsTableAreRead() {
    let values = stored(
      ("Coordinates", "Degrees, minutes, seconds"), ("Keep screen on", "on"), ("Start at", "My location"),
      ("Overlay opacity", "30 %"), ("Shade resolution", "Custom"), ("Sun & shade cell", "8 pt"),
      ("Sun & shade step", "30 min"), ("Browsed tiles limit", "128 MiB"), ("Reuse searches for", "7 days"),
      ("Timings", "on"), ("Tiles", "on"), ("Day state", "on"), ("Agreement check", "on"), ("Details", "expanded"),
      ("First-run hint", "dismissed"), ("Last view", "46.5935° N, 7.9091° W at map zoom 12.5"))
    var expected = SettingsValues()
    expected.coordinates = .dms
    expected.keepScreenOn = true
    expected.startAt = .myLocation
    expected.overlayOpacityPercent = 30
    expected.shadeResolution = .custom
    expected.custom = Resolution(cellPt: 8, stepMinutes: 30)
    expected.browsedLimitMiB = 128
    expected.reuseSearchesHours = 168
    expected.debugTimings = true
    expected.debugTiles = true
    expected.debugDayState = true
    expected.debugAgreement = true
    expected.detailsExpanded = true
    expected.hintDismissed = true
    expected.lastView = StoredView(centre: LatLon(lat: 46.5935, lon: -7.9091), zoom: 12.5)
    #expect(values == expected)
  }

  @Test(arguments: [("1 hour", 1), ("1 day", 24), ("7 days", 168), ("30 days", 720), ("365 days", 8760)])
  func theTimesToReuseSearches(_ text: String, _ hours: Int) {
    #expect(stored(("Reuse searches for", text)).reuseSearchesHours == hours)
  }

  /// STATE-4: each value falls back alone, whatever is wrong with it.
  @Test(arguments: [
    ("Coordinates", "UTM"), ("Keep screen on", "maybe"), ("Start at", "Berlin"), ("Overlay opacity", "95 %"),
    ("Overlay opacity", "25 %"), ("Overlay opacity", "10 %"), ("Shade resolution", "Ultra"),
    ("Sun & shade cell", "9 pt"), ("Sun & shade cell", "0.5 pt"), ("Sun & shade step", "7 min"),
    ("Browsed tiles limit", "300 MiB"), ("Reuse searches for", "2 days"), ("Timings", "1"), ("Details", "open"),
    ("First-run hint", "seen"), ("Last view", "Interlaken"), ("Last view", "91.0° N, 7.9° E at map zoom 12"),
    ("Last view", "86.0° N, 181.0° E at map zoom 12"), ("Last view", "46.0° N, 7.9° E at map zoom 18"),
    ("Last view", "46.0° N, 7.9° E at map zoom 4"),
  ])
  func aValueThatIsNotAllowedFallsBackAlone(_ setting: String, _ value: String) {
    var expected = SettingsValues()
    expected.debugTiles = true
    expected.custom.stepMinutes = setting == "Sun & shade step" ? 5 : 15
    #expect(stored(("Tiles", "on"), ("Sun & shade step", "15 min"), (setting, value)) == expected)
    // It is there, so that the fall-back is proved.
    #expect(fake.storage.settings.keys.count + fake.storage.local.keys.count >= 2)
    #expect(SettingsFormat.entries(for: (setting, value)).count == 1)
  }

  /// EARTH-2: a stored view beyond the map's limit is a view; the map moves it to its nearest latitude.
  @Test(arguments: [("86.0° N, 7.9° E", 86.0, 7.9), ("89° S, 10.25° W", -89.0, -10.25), ("90° N, 0° E", 90.0, 0.0)])
  func aLastViewBeyondTheLimitOfTheMapIsKept(_ text: String, _ lat: Double, _ lon: Double) {
    let view = stored(("Last view", "\(text) at map zoom 12")).lastView
    #expect(view == StoredView(centre: LatLon(lat: lat, lon: lon), zoom: 12))
  }

  @Test func everyUnreadableValueFallsBack() {
    let labels = [
      "Coordinates", "Keep screen on", "Start at", "Overlay opacity", "Shade resolution", "Sun & shade cell",
      "Sun & shade step", "Browsed tiles limit", "Reuse searches for", "Timings", "Tiles", "Day state",
      "Agreement check", "Details", "First-run hint", "Last view",
    ]
    for label in labels { #expect(stored((label, "unreadable")) == SettingsValues(), "\(label)") }
    #expect(fake.storage.settings.keys.count == 13 && fake.storage.local.keys.count == 3)
    #expect(SettingsFormat.entries(for: ("No such setting", "on")).isEmpty)
    // The user's next choice replaces what could not be read, also where it is the default.
    let settings = Settings(platform: fake.platform)
    settings.set(.coordinates, .decimal)
    #expect(fake.storage.settings.value("coordinates") == .string("decimal"))
  }

  @Test(arguments: ["nan 7.9 12", "46 7.9", "46 7.9 12 1", "46 181 12", "", "46  12", "inf 7.9 12"])
  func aLastViewThatIsNoneFallsBack(_ text: String) {
    fake.storage.local.set("last-view", .string(text))
    #expect(settings() == SettingsValues())
  }
}
