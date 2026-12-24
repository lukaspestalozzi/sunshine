// The settings and what else persists in the two key-value stores (CFG-1, STATE-4).
import Foundation
import SunshineCore
import SunshinePlatform

/// The entries of `Settings` that open a choice dialog (CFG-1).
public enum SettingName: String, Sendable, Codable, CaseIterable {
  case coordinates
  case startAt
  case shadeResolution
  case browsedLimit
  case reuseSearches
}

public enum StartAt: String, Sendable, Codable, CaseIterable {
  case lastView
  case myLocation
  case alpsOverview
}

public enum ShadeResolution: String, Sendable, Codable, CaseIterable {
  case fast
  case normal
  case detailed
  case custom
}

/// A size of the overlay's cells with a time step (OVL-9).
public struct Resolution: Sendable, Hashable, Codable {
  public var cellPt: Double
  public var stepMinutes: Int

  public init(cellPt: Double, stepMinutes: Int) {
    self.cellPt = cellPt
    self.stepMinutes = stepMinutes
  }

  public static let fast = Resolution(cellPt: 4, stepMinutes: 10)
  public static let normal = Resolution(cellPt: 2, stepMinutes: 5)
  public static let detailed = Resolution(cellPt: 1, stepMinutes: 5)
}

/// A centre and a zoom of the map, as they are stored (VIEW-9).
public struct StoredView: Sendable, Hashable, Codable {
  public var centre: LatLon
  public var zoom: Double

  public init(centre: LatLon, zoom: Double) {
    self.centre = centre
    self.zoom = zoom
  }
}

/// Every stored value, with its default.
public struct SettingsValues: Sendable, Hashable {
  // CFG-1: these follow the device's backup.
  public var coordinates = CoordinateFormat.decimal
  public var keepScreenOn = false
  public var startAt = StartAt.lastView
  /// 20 to 90, in steps of 10.
  public var overlayOpacityPercent = 60
  public var shadeResolution = ShadeResolution.normal
  public var custom = Resolution.normal
  public var browsedLimitMiB = 512
  /// 1 hour, or 1, 7, 30 or 365 days.
  public var reuseSearchesHours = 30 * 24
  public var debugTimings = false
  public var debugTiles = false
  public var debugDayState = false
  public var debugAgreement = false
  // These stay on the device (overview A21).
  public var lastView: StoredView?
  public var detailsExpanded = false
  public var hintDismissed = false

  public init() {}

  /// The cells and the step that the setting `Shade resolution` means.
  public var resolution: Resolution {
    switch shadeResolution {
    case .fast: .fast
    case .normal: .normal
    case .detailed: .detailed
    case .custom: custom
    }
  }
}

/// The two stores of the seam.
public enum StoreName: String, Sendable, Codable, CaseIterable {
  case settings
  case local
}

/// A value of `SettingsValues` with its place in the stores and the form in which it is kept there.
public struct SettingKey<V: Sendable & Equatable>: Sendable {
  public let name: String
  public let store: StoreName
  public let path: any WritableKeyPath<SettingsValues, V> & Sendable
  /// The value that a store holds; nil when it is of another type or not allowed.
  fileprivate let read: @Sendable (StoredValue) -> V?
  /// What a store holds for a value; nil: nothing.
  fileprivate let write: @Sendable (V) -> StoredValue?

  fileprivate init(
    _ name: String, _ store: StoreName, _ path: any WritableKeyPath<SettingsValues, V> & Sendable,
    read: @escaping @Sendable (StoredValue) -> V?, write: @escaping @Sendable (V) -> StoredValue?
  ) {
    self.name = name
    self.store = store
    self.path = path
    self.read = read
    self.write = write
  }

  /// The value as its store holds it.
  func stored(_ value: V) -> StoredValue? { write(value) }
}

extension SettingKey where V: RawRepresentable, V.RawValue == String {
  fileprivate init(choice name: String, _ path: any WritableKeyPath<SettingsValues, V> & Sendable) {
    self.init(name, .settings, path) {
      guard case .string(let text) = $0 else { return nil }
      return V(rawValue: text)
    } write: {
      .string($0.rawValue)
    }
  }
}
extension SettingKey where V == CoordinateFormat {
  public static var coordinates: Self { .init(choice: "coordinates", \.coordinates) }
}
extension SettingKey where V == StartAt {
  public static var startAt: Self { .init(choice: "start-at", \.startAt) }
}
extension SettingKey where V == ShadeResolution {
  public static var shadeResolution: Self { .init(choice: "shade-resolution", \.shadeResolution) }
}

extension SettingKey where V == Int {
  fileprivate init(
    number name: String, _ path: any WritableKeyPath<SettingsValues, V> & Sendable, _ allowed: [Int]
  ) {
    self.init(name, .settings, path) {
      guard case .int(let number) = $0 else { return nil }
      return allowed.first { $0 == number }
    } write: {
      .int(Int64($0))
    }
  }
  public static var overlayOpacityPercent: Self {
    .init(number: "overlay-opacity", \.overlayOpacityPercent, Array(stride(from: 20, through: 90, by: 10)))
  }
  public static var customStepMinutes: Self {
    .init(number: "custom-step", \.custom.stepMinutes, [5, 10, 15, 20, 30])
  }
  public static var browsedLimitMiB: Self {
    .init(number: "browsed-limit", \.browsedLimitMiB, [128, 256, 512, 1024, 2048])
  }
  public static var reuseSearchesHours: Self {
    .init(number: "reuse-searches", \.reuseSearchesHours, [1, 24, 7 * 24, 30 * 24, 365 * 24])
  }
}
extension SettingKey where V == Double {
  /// 1 to 8 pt (OVL-9).
  public static var customCellPt: Self {
    .init("custom-cell", .settings, \.custom.cellPt) {
      let size: Double? =
        switch $0 {
        case .double(let number): number
        case .int(let number): Double(number)
        default: nil
        }
      return size.flatMap { (1...8).contains($0) ? $0 : nil }
    } write: {
      .double($0)
    }
  }
}
extension SettingKey where V == Bool {
  fileprivate init(
    flag name: String, _ store: StoreName, _ path: any WritableKeyPath<SettingsValues, V> & Sendable
  ) {
    self.init(name, store, path) {
      guard case .bool(let isOn) = $0 else { return nil }
      return isOn
    } write: {
      .bool($0)
    }
  }
  public static var keepScreenOn: Self { .init(flag: "keep-screen-on", .settings, \.keepScreenOn) }
  public static var debugTimings: Self { .init(flag: "debug-timings", .settings, \.debugTimings) }
  public static var debugTiles: Self { .init(flag: "debug-tiles", .settings, \.debugTiles) }
  public static var debugDayState: Self { .init(flag: "debug-day-state", .settings, \.debugDayState) }
  public static var debugAgreement: Self { .init(flag: "debug-agreement", .settings, \.debugAgreement) }
  public static var detailsExpanded: Self { .init(flag: "details-expanded", .local, \.detailsExpanded) }
  public static var hintDismissed: Self { .init(flag: "hint-dismissed", .local, \.hintDismissed) }
}
extension SettingKey where V == StoredView? {
  /// `<latitude> <longitude> <zoom>`: one value, so that the three are always of one view. A centre beyond
  /// the map's limit is one: the camera moves it to the nearest latitude of the map (EARTH-2).
  public static var lastView: Self {
    .init("last-view", .local, \.lastView) {
      guard case .string(let text) = $0 else { return nil }
      let numbers = text.split(separator: " ", omittingEmptySubsequences: false).map { Double($0) }
      guard numbers.count == 3, let lat = numbers[0], let lon = numbers[1], let zoom = numbers[2],
        abs(lat) <= 90, abs(lon) <= 180, (5...17).contains(zoom)
      else { return nil }
      return StoredView(centre: LatLon(lat: lat, lon: lon), zoom: zoom)
    } write: {
      $0.map { .string("\($0.centre.lat) \($0.centre.lon) \($0.zoom)") }
    }
  }
}

@MainActor public final class Settings: Service {
  /// Read from the stores before anything draws; each value falls back to its default on its own.
  public private(set) var values = SettingsValues()

  private let platform: Platform
  private let changes = Observers<Void>()

  public init(platform: Platform) {
    self.platform = platform
    load(.coordinates)
    load(.keepScreenOn)
    load(.startAt)
    load(.overlayOpacityPercent)
    load(.shadeResolution)
    load(.customCellPt)
    load(.customStepMinutes)
    load(.browsedLimitMiB)
    load(.reuseSearchesHours)
    load(.debugTimings)
    load(.debugTiles)
    load(.debugDayState)
    load(.debugAgreement)
    load(.lastView)
    load(.detailsExpanded)
    load(.hintDismissed)
  }

  /// Changes and stores a value; tells the observers when it differs from the one before.
  public func set<V>(_ key: SettingKey<V>, _ value: V) {
    // Stored also when it does not differ: the store may hold one that could not be read.
    store(key.store).set(key.name, key.write(value))
    guard values[keyPath: key.path] != value else { return }
    values[keyPath: key.path] = value
    changes.tell()
  }

  /// Calls `f` after every change.
  public func observe(_ f: @escaping @MainActor () -> Void) { changes.add { f() } }

  public func shutDown() { changes.removeAll() }

  private func load<V>(_ key: SettingKey<V>) {
    guard let stored = store(key.store).value(key.name), let value = key.read(stored) else { return }
    values[keyPath: key.path] = value
  }

  private func store(_ name: StoreName) -> any KeyValueStore {
    switch name {
    case .settings: platform.storage.settings
    case .local: platform.storage.local
    }
  }
}
