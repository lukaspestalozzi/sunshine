// How a setting of step 33 is stored: the harness writes the stored settings through the app's own
// format, so that the two cannot drift apart. Stub: package 16 writes the body.
import SunshinePlatform

public enum SettingsFormat {
  /// The entries that hold a row of step 33: a setting by its label, and its value as the page shows
  /// it. A value that is not allowed is stored as written, `unreadable` as one of another type.
  public static func entries(
    for row: (setting: String, value: String)
  ) -> [(store: StoreName, key: String, value: StoredValue)] { [] }
}
