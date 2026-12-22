import SunshineCore

/// The device's location, as thin as Core Location, so that the app's own rules are under test
/// (design D5.1). It has no heading, because the app never asks for one (POS-4).
public protocol LocationSystem: Sendable {
  /// The device's location switch.
  var servicesEnabled: Bool { get }
  var access: LocationAccess { get }
  /// Shows the system's question while access is not determined; does nothing otherwise.
  func requestWhenInUse()
  /// The switch or the access has changed, by the user's answer or in the Settings app.
  func onAccessChange(_ f: @escaping @MainActor () -> Void)
  /// Asks for positions until `stop()`: at the platform's highest accuracy when `bestAccuracy` is
  /// set (POS-5). A second call replaces the first one's receiver.
  func start(bestAccuracy: Bool, _ f: @escaping @MainActor (Position) -> Void)
  func stop()
}

public enum LocationAccess: Sendable, Hashable, Codable {
  case notDetermined
  /// Refused, or not allowed to the user by the device's restrictions.
  case denied
  /// Allowed while the app is in use; `precise` is iOS's Precise Location (APPLE-2).
  case whenInUse(precise: Bool)
}

/// A position that the device reports.
public struct Position: Hashable, Sendable, Codable {
  public var place: LatLon
  /// The radius of its accuracy in metres.
  public var accuracy: Double
  /// When the device took it: a last known position is older than its arrival.
  public var takenAt: Instant

  public init(place: LatLon, accuracy: Double, takenAt: Instant) {
    self.place = place
    self.accuracy = accuracy
    self.takenAt = takenAt
  }
}
