// Core Location behind the seam (APPLE-2, design D5.7): access while in use only, no heading, nothing
// in the background. One location manager; it and what it says live on the main thread.
import CoreLocation
import Foundation
import SunshineCore
import SunshinePlatform

public final class DeviceLocation: LocationSystem {
  private let centre: LocationCentre

  @MainActor public init() { centre = LocationCentre(CLLocationManager()) }

  public var servicesEnabled: Bool { centre.device.with { $0.servicesEnabled } }
  public var access: LocationAccess { centre.device.with { $0.access } }
  public func requestWhenInUse() {
    MainActor.assumeIsolated { centre.manager.requestWhenInUseAuthorization() }
  }
  public func onAccessChange(_ f: @escaping @MainActor () -> Void) {
    MainActor.assumeIsolated { centre.accessChanged = f }
  }
  public func start(bestAccuracy: Bool, _ f: @escaping @MainActor (Position) -> Void) {
    MainActor.assumeIsolated {
      centre.manager.desiredAccuracy = bestAccuracy ? kCLLocationAccuracyBest : kCLLocationAccuracyHundredMeters
      centre.positionCame = f
      centre.manager.startUpdatingLocation()
    }
  }
  public func stop() {
    MainActor.assumeIsolated {
      centre.manager.stopUpdatingLocation()
      centre.positionCame = nil
    }
  }
}

@MainActor private final class LocationCentre: NSObject, CLLocationManagerDelegate {
  struct Device: Sendable, Equatable {
    var servicesEnabled = true
    var access = LocationAccess.notDetermined
  }
  let manager: CLLocationManager
  nonisolated let device = Guarded(Device())
  var accessChanged: @MainActor () -> Void = {}
  var positionCame: (@MainActor (Position) -> Void)?

  init(_ manager: CLLocationManager) {
    self.manager = manager
    super.init()
    // A pause by the system would last until the next launch, and the dot would stay grey (POS-4).
    manager.pausesLocationUpdatesAutomatically = false
    let access = Self.access(of: manager)
    device.with { $0.access = access }
    manager.delegate = self
    read()
  }

  private static func access(of manager: CLLocationManager) -> LocationAccess {
    switch manager.authorizationStatus {
    case .notDetermined: .notDetermined
    case .authorizedWhenInUse, .authorizedAlways: .whenInUse(precise: manager.accuracyAuthorization == .fullAccuracy)
    default: .denied
    }
  }

  /// Reads the switch and the access. The switch is asked for off the main thread, which the call can
  /// block.
  private func read() {
    DispatchQueue.global(qos: .userInitiated).async {
      let isOn = CLLocationManager.locationServicesEnabled()
      onMain { self.found(servicesEnabled: isOn) }
    }
  }

  private func found(servicesEnabled: Bool) {
    let now = Device(servicesEnabled: servicesEnabled, access: Self.access(of: manager))
    let before = device.with { device -> Device in
      defer { device = now }
      return device
    }
    if before != now { accessChanged() }
  }

  /// Also comes once after the manager was made.
  nonisolated func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
    onMain { self.read() }
  }

  nonisolated func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
    // A negative accuracy says that the place is not known.
    let positions = locations.filter { $0.horizontalAccuracy >= 0 }.map { one in
      Position(
        place: LatLon(lat: one.coordinate.latitude, lon: one.coordinate.longitude), accuracy: one.horizontalAccuracy,
        takenAt: Instant(ms: Int64((one.timestamp.timeIntervalSince1970 * 1000).rounded())))
    }
    onMain { for position in positions { self.positionCame?(position) } }
  }

  /// A place that is not known yet: the manager goes on by itself.
  nonisolated func locationManager(_ manager: CLLocationManager, didFailWithError error: any Error) {}
}
