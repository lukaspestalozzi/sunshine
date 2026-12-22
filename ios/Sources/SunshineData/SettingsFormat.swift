// How a setting of step 33 is stored: the harness writes the stored settings through the app's own
// format, so that the two cannot drift apart.
import Foundation
import SunshineCore
import SunshinePlatform

public enum SettingsFormat {
  public typealias Entry = (store: StoreName, key: String, value: StoredValue)

  /// The entries that hold a row of step 33: a setting by its label, and its value as the page shows
  /// it. A value that is not allowed is stored as written, `unreadable` as one of another type. The
  /// position of `Last view` is written in degrees: the app knows no named places. Empty for a label
  /// that no setting has.
  public static func entries(for row: (setting: String, value: String)) -> [Entry] {
    let text = row.value
    switch row.setting {
    case "Coordinates":
      return choice(
        .coordinates, text, ["Decimal": .decimal, "Degrees, minutes, seconds": .dms, "Swiss grid LV95": .lv95])
    case "Start at":
      return choice(
        .startAt, text, ["Last view": .lastView, "My location": .myLocation, "Alps overview": .alpsOverview])
    case "Shade resolution":
      return choice(
        .shadeResolution, text, ["Fast": .fast, "Normal": .normal, "Detailed": .detailed, "Custom": .custom])
    case "Keep screen on": return flag(.keepScreenOn, text)
    case "Timings": return flag(.debugTimings, text)
    case "Tiles": return flag(.debugTiles, text)
    case "Day state": return flag(.debugDayState, text)
    case "Agreement check": return flag(.debugAgreement, text)
    case "Details": return choice(.detailsExpanded, text, ["expanded": true, "collapsed": false])
    case "First-run hint": return choice(.hintDismissed, text, ["dismissed": true, "not dismissed": false])
    case "Overlay opacity": return entry(.overlayOpacityPercent, text, number(text, [" %": 1]))
    case "Sun & shade step": return entry(.customStepMinutes, text, number(text, [" min": 1]))
    case "Browsed tiles limit": return entry(.browsedLimitMiB, text, number(text, [" MiB": 1]))
    case "Reuse searches for":
      return entry(.reuseSearchesHours, text, number(text, [" hour": 1, " hours": 1, " day": 24, " days": 24]))
    case "Sun & shade cell":
      return entry(.customCellPt, text, text.hasSuffix(" pt") ? Double(text.dropLast(3)) : nil)
    case "Last view": return entry(.lastView, text, view(text))
    default: return []
    }
  }

  private static func entry<V>(_ key: SettingKey<V>, _ text: String, _ value: V?) -> [Entry] {
    // No setting is kept as data.
    let unreadable = text == "unreadable" ? StoredValue.data(Data(text.utf8)) : nil
    return [(key.store, key.name, unreadable ?? value.flatMap(key.stored) ?? .string(text))]
  }

  private static func choice<V>(_ key: SettingKey<V>, _ text: String, _ labels: [String: V]) -> [Entry] {
    entry(key, text, labels[text])
  }

  private static func flag(_ key: SettingKey<Bool>, _ text: String) -> [Entry] {
    choice(key, text, ["on": true, "off": false])
  }

  /// A whole number with one of these units.
  private static func number(_ text: String, _ units: [String: Int]) -> Int? {
    units.compactMap { unit, factor in
      text.hasSuffix(unit) ? Int(text.dropLast(unit.count)).map { $0 * factor } : nil
    }.first
  }

  /// `46.6863° N, 7.8632° E at map zoom 12`.
  private static func view(_ text: String) -> StoredView? {
    let parts = text.split(separator: " at map zoom ")
    guard parts.count == 2, let centre = position(String(parts[0])), let zoom = Double(parts[1]) else { return nil }
    return StoredView(centre: centre, zoom: zoom)
  }

  /// The search takes no latitude beyond the map's limit (FIND-6), but a stored view may have one: the
  /// map then opens at the nearest latitude that it has (EARTH-2).
  private static func position(_ text: String) -> LatLon? {
    if let typed = parseCoordinates(text) { return typed.position }
    guard let match = text.wholeMatch(of: /(\d+(?:\.\d+)?)° ([NS]), (\d+(?:\.\d+)?)° ([EW])/),
      let lat = Double(match.1), let lon = Double(match.3)
    else { return nil }
    return LatLon(lat: match.2 == "N" ? lat : -lat, lon: match.4 == "E" ? lon : -lon)
  }
}
