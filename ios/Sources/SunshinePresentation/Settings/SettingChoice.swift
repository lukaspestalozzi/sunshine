// The settings that a dialog chooses (CFG-1): the label of each, its options in the order of the spec,
// and which one holds. The page shows the chosen one, the dialog all of them.
import SunshineCore
import SunshineState

@MainActor struct SettingChoice {
  let label: String
  let options: [String]
  /// The option that holds: the store gives no other value (STATE-4).
  let chosen: Int
  /// Stores an option; it takes effect at once.
  let choose: @MainActor (Int) -> Void

  /// The option that holds, as the page shows it.
  var value: String { options[chosen] }

  init(_ name: SettingName, _ settings: Settings) {
    switch name {
    case .coordinates:
      self.init(
        "Coordinates", .coordinates, settings,
        [("Decimal", .decimal), ("Degrees, minutes, seconds", .dms), ("Swiss grid LV95", .lv95)])
    case .startAt:
      self.init(
        "Start at", .startAt, settings,
        [("Last view", .lastView), ("My location", .myLocation), ("Alps overview", .alpsOverview)])
    case .shadeResolution:
      self.init(
        "Shade resolution", .shadeResolution, settings,
        [("Fast", .fast), ("Normal", .normal), ("Detailed", .detailed), ("Custom", .custom)])
    case .browsedLimit:
      self.init(
        "Browsed tiles limit", .browsedLimitMiB, settings, [128, 256, 512, 1024, 2048].map { ("\($0) MiB", $0) })
    case .reuseSearches:
      self.init(
        "Reuse searches for", .reuseSearchesHours, settings,
        [("1 hour", 1), ("1 day", 24)] + [7, 30, 365].map { ("\($0) days", $0 * 24) })
    }
  }

  private init<V>(_ label: String, _ key: SettingKey<V>, _ settings: Settings, _ options: [(text: String, value: V)]) {
    self.label = label
    self.options = options.map(\.text)
    let value = settings.values[keyPath: key.path]
    chosen = options.firstIndex { $0.value == value } ?? 0
    choose = { settings.set(key, options[$0].value) }
  }
}
