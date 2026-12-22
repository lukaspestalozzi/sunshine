// The settings and what else persists in the two key-value stores (CFG-1, STATE-4). Stub: package
// 16 writes the body; until then a change lives in memory.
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

/// A value of `SettingsValues` with its place in the stores.
public struct SettingKey<V: Sendable & Equatable>: Sendable {
  public let name: String
  public let store: StoreName
  public let path: any WritableKeyPath<SettingsValues, V> & Sendable

  fileprivate init(_ name: String, _ store: StoreName, _ path: any WritableKeyPath<SettingsValues, V> & Sendable) {
    self.name = name
    self.store = store
    self.path = path
  }
}

extension SettingKey where V == CoordinateFormat {
  public static var coordinates: Self { .init("coordinates", .settings, \.coordinates) }
}
extension SettingKey where V == StartAt {
  public static var startAt: Self { .init("start-at", .settings, \.startAt) }
}
extension SettingKey where V == ShadeResolution {
  public static var shadeResolution: Self { .init("shade-resolution", .settings, \.shadeResolution) }
}
extension SettingKey where V == Int {
  public static var overlayOpacityPercent: Self { .init("overlay-opacity", .settings, \.overlayOpacityPercent) }
  public static var customStepMinutes: Self { .init("custom-step", .settings, \.custom.stepMinutes) }
  public static var browsedLimitMiB: Self { .init("browsed-limit", .settings, \.browsedLimitMiB) }
  public static var reuseSearchesHours: Self { .init("reuse-searches", .settings, \.reuseSearchesHours) }
}
extension SettingKey where V == Double {
  public static var customCellPt: Self { .init("custom-cell", .settings, \.custom.cellPt) }
}
extension SettingKey where V == Bool {
  public static var keepScreenOn: Self { .init("keep-screen-on", .settings, \.keepScreenOn) }
  public static var debugTimings: Self { .init("debug-timings", .settings, \.debugTimings) }
  public static var debugTiles: Self { .init("debug-tiles", .settings, \.debugTiles) }
  public static var debugDayState: Self { .init("debug-day-state", .settings, \.debugDayState) }
  public static var debugAgreement: Self { .init("debug-agreement", .settings, \.debugAgreement) }
  public static var detailsExpanded: Self { .init("details-expanded", .local, \.detailsExpanded) }
  public static var hintDismissed: Self { .init("hint-dismissed", .local, \.hintDismissed) }
}
extension SettingKey where V == StoredView? {
  public static var lastView: Self { .init("last-view", .local, \.lastView) }
}

@MainActor public final class Settings: Service {
  /// Read from the stores before anything draws; each value falls back to its default on its own.
  public private(set) var values = SettingsValues()

  private let platform: Platform
  private let changes = Observers<Void>()

  public init(platform: Platform) {
    self.platform = platform
  }

  /// Changes and stores a value; tells the observers when it differs from the one before.
  public func set<V>(_ key: SettingKey<V>, _ value: V) {
    guard values[keyPath: key.path] != value else { return }
    values[keyPath: key.path] = value
    changes.tell()
  }

  /// Calls `f` after every change.
  public func observe(_ f: @escaping @MainActor () -> Void) { changes.add { f() } }

  public func shutDown() { changes.removeAll() }
}
